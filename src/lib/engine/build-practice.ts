/*
 * Location: menu-standards-app/src/lib/engine/build-practice.ts
 *
 * Builds the practice tools for one menu (decision 81), from the facts the
 * reader stored (decision 70). No AI is used and nothing is spent: code
 * compares and counts, so every answer can be traced to a line of the menu
 * (decision 74).
 *
 * How it works:
 * - Each rule below looks at one section of the menu, or the whole menu,
 *   and either returns a tool or returns nothing. A rule returns nothing
 *   when the menu does not give it enough to work with, so a tool appears
 *   only where it earns its place.
 * - A section gets about one tool for every two items, six at most, taken
 *   in the order of SECTION_RULES: the questions managers ask first come
 *   first.
 * - A card never gives its own answer away. A wine is shown without its
 *   grape when the grape is the question.
 * - A fact the menu does not print ("known", decision 70) is used only
 *   when the reader was sure of it. The tool is then marked "known" so a
 *   reviewer can look at it first.
 * - The same menu always builds the same tools, in the same order, with
 *   the same identifiers. Choices that look random are seeded by the menu.
 * - Every tool is checked against PracticeToolSchema before it is
 *   returned. One that fails is left out and reported, never stored.
 *
 * Menu text is untrusted input. Nothing here runs or obeys it: text is
 * only compared, counted, and copied into cards as text.
 *
 * Like the rest of the engine, this file never touches storage.
 */

import type { Track } from "@/lib/schemas/common";
import {
  allItems,
  type DetailSource,
  type Menu,
  type MenuItem,
  type MenuSection,
  type ServeStyle,
  uniqueWineNames,
} from "@/lib/schemas/menu";
import {
  folded,
  PRACTICE_ANSWER_MAX,
  PRACTICE_LABEL_MAX,
  PRACTICE_SOURCES_MAX,
  PRACTICE_TOOLS_MAX,
  type PracticeKind,
  type PracticeTool,
  PracticeToolSchema,
} from "@/lib/schemas/practice";

/* Settings */

/**
 * A fact the menu does not print is used only when the reader was at least
 * this sure of it. Below this, the reader has already asked the manager
 * (see read-base.md), so the fact waits for that answer.
 */
const KNOWN_CONFIDENCE_FLOOR = 0.7;

/** The longest name shown on a card. Longer names are left out of tools. */
const CARD_LABEL_MAX = 90;

/** The longest heading a sort tool may use. */
const BUCKET_LABEL_MAX = 60;

/** The section name the reader gives to items printed under no heading (see read-base.md). */
const NO_HEADING_SECTION = "menu";

const TITLE_MAX = 60;
const MAX_CARDS = 8;
const MAX_PAIRS = 5;
const MAX_RANKED = 5;
const MAX_BUCKETS = 4;
const MAX_HITS = 4;
const MAX_TOOLS_PER_SECTION = 6;

/** A menu needs at least this many priced items before its top prices are worth a tool of their own. */
const MIN_ITEMS_FOR_TOP_PRICES = 10;

/** How each serve style reads on a card, with the trade word explained (decision 82). */
const SERVE_LABELS: Readonly<Record<Exclude<ServeStyle, "other">, string>> = {
  neat: "Neat (no ice, not chilled)",
  up: "Up (chilled, no ice)",
  rocks: "Rocks (over ice)",
  one_rock: "One rock (one big ice cube)",
  collins: "Collins (tall glass with ice)",
  frozen: "Frozen",
  hot: "Hot",
};

/* Results */

/** A tool a rule produced that did not pass PracticeToolSchema. */
export type RejectedTool = {
  readonly rule: string;
  readonly kind: PracticeKind;
  readonly sectionId: string | null;
  readonly problems: readonly string[];
};

export type PracticeBuild = {
  /** Section tools first, in menu order, then the tools for the whole menu. */
  readonly tools: PracticeTool[];
  /** Tools left out because they broke a rule. Normally empty. */
  readonly rejected: RejectedTool[];
};

/* Small helpers */

type Fact = { readonly value: string; readonly source: DetailSource };

/** A fact that may be taught: printed on the menu, or known with enough confidence. */
function usable(fact: Fact | null, confidence: number): Fact | null {
  return fact !== null && (fact.source === "printed" || confidence >= KNOWN_CONFIDENCE_FLOOR) ? fact : null;
}

/** "known" when any fact used was not printed on the menu. */
function basisOf(facts: readonly (Fact | null)[]): DetailSource {
  return facts.some((fact) => fact !== null && fact.source === "known") ? "known" : "printed";
}

/** True when the text shows the words as whole words, so a card showing "Render & Rye" gives away "rye". */
function shows(text: string, words: string): boolean {
  const needle = folded(words);
  return needle.length > 0 && ` ${folded(text)} `.includes(` ${needle} `);
}

/** The first item for each key, in the original order. */
function firstBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const value = key(item);
    if (seen.has(value)) {
      return false;
    }
    seen.add(value);
    return true;
  });
}

/** Groups in order of first appearance. */
function groupBy<T>(items: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const value = key(item);
    const group = groups.get(value);
    if (group === undefined) {
      groups.set(value, [item]);
    } else {
      group.push(item);
    }
  }
  return [...groups.values()];
}

/** The largest groups first. Groups of the same size keep their order. */
function largestFirst<T>(groups: readonly T[][]): T[][] {
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => b.group.length - a.group.length || a.index - b.index)
    .map((entry) => entry.group);
}

/** Up to count items spread evenly across the list, always keeping the first and the last. */
function spread<T>(items: readonly T[], count: number): T[] {
  if (count <= 0) {
    return [];
  }
  if (items.length <= count) {
    return [...items];
  }
  if (count === 1) {
    return items.slice(0, 1);
  }
  const picked: T[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = items[Math.round((index * (items.length - 1)) / (count - 1))];
    if (item !== undefined) {
      picked.push(item);
    }
  }
  return picked;
}

/** Takes one item from each group in turn until the limit is reached. */
function dealt<T>(groups: readonly T[][], limit: number): { item: T; group: number }[] {
  const cards: { item: T; group: number }[] = [];
  const longest = Math.max(0, ...groups.map((group) => group.length));
  for (let round = 0; round < longest && cards.length < limit; round += 1) {
    groups.forEach((group, index) => {
      const item = group[round];
      if (item !== undefined && cards.length < limit) {
        cards.push({ item, group: index });
      }
    });
  }
  return cards;
}

/** "A", "A and B", or "A, B, and C". */
function listed(parts: readonly string[]): string {
  if (parts.length <= 2) {
    return parts.join(" and ");
  }
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1] ?? ""}`;
}

/** "the United States", "France": a country as it reads after "from". */
function countryPhrase(country: string): string {
  return /^(united|netherlands|philippines|czech republic|dominican republic)\b/.test(folded(country)) ? `the ${country}` : country;
}

function article(word: string): "a" | "an" {
  return /^[aeiou]/.test(folded(word)) ? "an" : "a";
}

/** The preferred title when it fits, otherwise the plain one. */
function titled(preferred: string, plain: string): string {
  return preferred.length <= TITLE_MAX ? preferred : plain;
}

/** A price as a guest would read it: "$48" or "$12.50". */
function shownPrice(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    // The currency code came from the menu and is not one the formatter accepts.
    return `${amount} ${currency}`;
  }
}

/* Seeded choices, so the same menu always builds the same tools */

function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (const character of text) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A repeatable stream of numbers from 0 up to, not including, 1 (the mulberry32 generator). */
function seededRandom(seed: string): () => number {
  let state = hash32(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    const held = result[index];
    const swapped = result[other];
    if (held !== undefined && swapped !== undefined) {
      result[index] = swapped;
      result[other] = held;
    }
  }
  return result;
}

/* One view of each item, with only the facts that may be taught */

type Spirit = { readonly category: Fact; readonly brand: string | null };

type ItemView = {
  readonly item: MenuItem;
  /** Position on the menu, so cards can be put back in menu order. */
  readonly position: number;
  /** The name shown on a card: a wine's teaching name (decision 73), otherwise the printed name. */
  readonly label: string;
  readonly price: { readonly amount: number; readonly currency: string } | null;
  readonly wine: WineView | null;
  readonly drink: DrinkView | null;
};

type WineView = {
  /** The teaching name without its grape, or null when the grape cannot be taken out. */
  readonly plainLabel: string | null;
  /** Empty when the grapes are not known well enough to teach. */
  readonly grapes: readonly Fact[];
  readonly producer: string | null;
  /** The appellation when printed, otherwise the region. */
  readonly place: Fact | null;
  readonly country: Fact | null;
  readonly vintage: string | null;
  readonly byTheGlass: boolean;
};

type DrinkView = {
  /** Null when a spirit is not known well enough to teach. Empty for a drink with no spirit. */
  readonly spirits: readonly Spirit[] | null;
  readonly serve: (Fact & { readonly style: Exclude<ServeStyle, "other"> }) | null;
};

type WineItem = ItemView & { readonly wine: WineView };
type DrinkItem = ItemView & { readonly drink: DrinkView };

function isWine(view: ItemView): view is WineItem {
  return view.wine !== null;
}

function isDrink(view: ItemView): view is DrinkItem {
  return view.drink !== null;
}

/** A wine's teaching name with its grape taken off the end, when that hides every grape. */
function withoutGrape(name: string, grapes: readonly Fact[], vintage: string | null): string | null {
  let plain = name;
  const only = grapes.length === 1 ? (grapes[0]?.value ?? null) : null;
  if (only !== null) {
    if (plain.endsWith(` ${only}`)) {
      plain = plain.slice(0, plain.length - only.length - 1);
    } else if (vintage !== null && plain.endsWith(` ${only} ${vintage}`)) {
      plain = `${plain.slice(0, plain.length - only.length - vintage.length - 2)} ${vintage}`;
    }
  }
  plain = plain.trim();
  if (plain.length === 0 || grapes.length === 0 || grapes.some((grape) => shows(plain, grape.value))) {
    return null;
  }
  return plain;
}

function wineView(item: MenuItem, name: string): WineView | null {
  const wine = item.wine;
  if (wine === null) {
    return null;
  }
  const confidence = wine.knownConfidence;
  const grapes = wine.grapes.every((grape) => usable(grape, confidence) !== null) ? wine.grapes : [];
  const appellation: Fact | null = wine.appellation === null ? null : { value: wine.appellation, source: "printed" };
  return {
    plainLabel: withoutGrape(name, grapes, wine.vintage),
    grapes,
    producer: wine.producer,
    place: appellation ?? usable(wine.region, confidence),
    country: usable(wine.country, confidence),
    vintage: wine.vintage,
    byTheGlass: wine.glassPrice !== null,
  };
}

function drinkView(item: MenuItem): DrinkView | null {
  const cocktail = item.cocktail;
  if (cocktail === null) {
    return null;
  }
  const confidence = cocktail.knownConfidence;
  const spirits = cocktail.spirits.every((spirit) => usable(spirit.category, confidence) !== null) ? cocktail.spirits : null;
  const serve = usable(cocktail.serve, confidence) === null ? null : cocktail.serve;
  return {
    spirits,
    serve: serve === null || serve.value === "other" ? null : { value: serve.value, source: serve.source, style: serve.value },
  };
}

/** One view of every item that may appear on a card, in menu order. */
function viewsOf(items: readonly MenuItem[], wineNames: ReadonlyMap<string, string>, firstPosition: number): ItemView[] {
  return items.flatMap((item, index) => {
    const label = (wineNames.get(item.itemId) ?? item.name).trim();
    if (label.length === 0 || label.length > CARD_LABEL_MAX) {
      return [];
    }
    return [
      {
        item,
        position: firstPosition + index,
        label,
        price: item.price.amount === null ? null : { amount: item.price.amount, currency: item.price.currency },
        wine: wineView(item, label),
        drink: drinkView(item),
      },
    ];
  });
}

function inMenuOrder<T extends { readonly view: ItemView }>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => a.view.position - b.view.position);
}

/** "Buffalo Trace bourbon", or just the brand when it already says the spirit. */
function spiritPhrase(spirit: Spirit): string {
  if (spirit.brand === null) {
    return spirit.category.value;
  }
  return shows(spirit.brand, spirit.category.value) ? spirit.brand : `${spirit.brand} ${spirit.category.value}`;
}

function spiritsPhrase(spirits: readonly Spirit[]): string {
  return listed(firstBy(spirits.map(spiritPhrase), folded));
}

function categoriesOf(spirits: readonly Spirit[]): string[] {
  return firstBy(
    spirits.map((spirit) => spirit.category.value),
    folded,
  );
}

/* What a rule returns */

/** The parts of a tool a rule decides. The identifier, menu, section, track, and sources are added afterward. */
type ToolBody<T> = T extends PracticeTool ? Omit<T, "toolId" | "menuId" | "sectionId" | "track" | "sources"> : never;

type Draft = {
  readonly body: ToolBody<PracticeTool>;
  /** The items the tool was built from, in the order used. */
  readonly from: readonly ItemView[];
};

type RuleContext = {
  readonly menu: Menu;
  /** A repeatable stream of numbers, different for each rule and section. */
  readonly random: () => number;
};

type Rule = {
  readonly name: string;
  readonly run: (views: readonly ItemView[], context: RuleContext) => Draft | null;
};

const WORDS: Readonly<Record<Track, { readonly one: string; readonly many: string }>> = {
  food: { one: "dish", many: "dishes" },
  beverage: { one: "drink", many: "drinks" },
};

/** The right choice with up to two wrong ones, shuffled. Null when there is no wrong choice to offer. */
function choices(answer: string, others: readonly string[], random: () => number): { options: string[]; answer: number } | null {
  const wrong = shuffled(
    firstBy(others, folded).filter((other) => folded(other) !== folded(answer) && other.length <= PRACTICE_LABEL_MAX),
    random,
  ).slice(0, 2);
  if (wrong.length === 0 || answer.length > PRACTICE_LABEL_MAX) {
    return null;
  }
  const options = shuffled([answer, ...wrong], random);
  return { options, answer: options.indexOf(answer) };
}

/* Wine rules */

/** Match each wine to its grape. */
const wineGrapeMatch: Rule = {
  name: "wine-grape-match",
  run(views) {
    const wines = views.filter(isWine).filter((view) => view.wine.plainLabel !== null && view.wine.grapes.length === 1);
    const picked = spread(
      firstBy(
        firstBy(wines, (view) => folded(view.wine.grapes[0]?.value ?? "")),
        (view) => folded(view.wine.plainLabel ?? ""),
      ),
      MAX_PAIRS,
    );
    if (picked.length < 3) {
      return null;
    }
    return {
      body: {
        kind: "match",
        title: "Which grape?",
        setup: "Guests often ask for a wine by its grape. Learn the grape in each wine.",
        prompt: "Match each wine to its grape.",
        basis: basisOf(picked.flatMap((view) => view.wine.grapes)),
        pairs: picked.map((view) => ({ left: view.wine.plainLabel ?? view.label, right: view.wine.grapes[0]?.value ?? "" })),
      },
      from: picked,
    };
  },
};

/** Pick out every wine made from the most common grape. */
const wineGrapeSpot: Rule = {
  name: "wine-grape-spot",
  run(views) {
    const wines = firstBy(
      views.filter(isWine).filter((view) => view.wine.plainLabel !== null && view.wine.grapes.length > 0),
      (view) => folded(view.wine.plainLabel ?? ""),
    );
    const byGrape = largestFirst(
      groupBy(
        wines.flatMap((view) => firstBy(view.wine.grapes, (grape) => folded(grape.value)).map((grape) => ({ view, grape }))),
        (entry) => folded(entry.grape.value),
      ),
    );
    for (const group of byGrape) {
      const grape = group[0]?.grape.value;
      const hits = group.map((entry) => entry.view);
      const misses = wines.filter((view) => !hits.includes(view));
      if (grape === undefined || hits.length < 2 || misses.length < 2) {
        continue;
      }
      const shownHits = spread(hits, MAX_HITS);
      const cards = inMenuOrder([
        ...shownHits.map((view) => ({ view, hit: true })),
        ...spread(misses, MAX_CARDS - shownHits.length).map((view) => ({ view, hit: false })),
      ]);
      return {
        body: {
          kind: "spot",
          title: titled(`Find the ${grape}`, "Find the grape"),
          setup: "We pour more than one wine from this grape. Know each one by name.",
          prompt: `Tap every wine made from ${grape}.`,
          basis: basisOf(cards.flatMap((card) => card.view.wine?.grapes ?? [])),
          cards: cards.map((card) => ({ label: card.view.wine?.plainLabel ?? card.view.label, hit: card.hit })),
        },
        from: cards.map((card) => card.view),
      };
    }
    return null;
  },
};

/** Sort wines under their countries. */
const wineCountrySort: Rule = {
  name: "wine-country-sort",
  run(views) {
    const wines = firstBy(
      views.filter(isWine).filter((view) => view.wine.country !== null && !shows(view.label, view.wine.country.value)),
      (view) => folded(view.label),
    );
    const groups = largestFirst(groupBy(wines, (view) => folded(view.wine.country?.value ?? ""))).slice(0, MAX_BUCKETS);
    const cards = dealt(groups, MAX_CARDS);
    const buckets = groups.map((group) => group[0]?.wine.country?.value ?? "");
    if (groups.length < 2 || cards.length < 4 || buckets.some((bucket) => bucket.length > BUCKET_LABEL_MAX)) {
      return null;
    }
    return {
      body: {
        kind: "sort",
        title: "Which country?",
        setup: "Guests ask where a wine is from. Know the country for each wine.",
        prompt: "Put each wine under its country.",
        basis: basisOf(cards.map((card) => card.item.wine.country)),
        buckets,
        cards: cards.map((card) => ({ label: card.item.label, bucket: card.group })),
      },
      from: cards.map((card) => card.item),
    };
  },
};

/** The two wines to set side by side: the same grape first, otherwise the same winery. */
function winePair(wines: readonly WineItem[]): { left: WineItem; right: WineItem; shared: "grape" | "winery" } | null {
  const byPrice = (group: readonly WineItem[]) =>
    [...group].sort((a, b) => (b.price?.amount ?? 0) - (a.price?.amount ?? 0) || a.position - b.position);

  const sameGrape = largestFirst(
    groupBy(
      wines.filter((view) => view.wine.grapes.length === 1),
      (view) => folded(view.wine.grapes[0]?.value ?? ""),
    ),
  ).find((group) => group.length >= 2);
  if (sameGrape !== undefined) {
    const ordered = byPrice(sameGrape);
    const left = ordered[0];
    const elsewhere = [...ordered]
      .reverse()
      .find((view) => view !== left && folded(view.wine.country?.value ?? "") !== folded(left?.wine.country?.value ?? ""));
    const right = elsewhere ?? ordered[ordered.length - 1];
    if (left !== undefined && right !== undefined && left !== right) {
      return { left, right, shared: "grape" };
    }
  }

  const sameWinery = groupBy(
    wines.filter((view) => view.wine.producer !== null),
    (view) => folded(view.wine.producer ?? ""),
  ).find((group) => group.length >= 2);
  if (sameWinery !== undefined) {
    const ordered = byPrice(sameWinery);
    const left = ordered[0];
    const right = ordered[ordered.length - 1];
    if (left !== undefined && right !== undefined && left !== right) {
      return { left, right, shared: "winery" };
    }
  }
  return null;
}

/** Two wines side by side, with questions about what sets them apart. */
const wineCompare: Rule = {
  name: "wine-compare",
  run(views) {
    const pair = winePair(firstBy(views.filter(isWine), (view) => folded(view.label)));
    if (pair === null) {
      return null;
    }
    const { left, right, shared } = pair;
    const price = (view: WineItem) => (view.price === null ? null : shownPrice(view.price.amount, view.price.currency));
    const year = (view: WineItem) => (view.wine.vintage === "NV" ? "NV (no year)" : view.wine.vintage);
    const grapes = (view: WineItem) => (view.wine.grapes.length === 0 ? null : listed(view.wine.grapes.map((grape) => grape.value)));

    const rows = (
      [
        ["Winery", left.wine.producer, right.wine.producer],
        ["Grape", grapes(left), grapes(right)],
        ["Place", left.wine.place?.value ?? null, right.wine.place?.value ?? null],
        ["Country", left.wine.country?.value ?? null, right.wine.country?.value ?? null],
        ["Year", year(left), year(right)],
        [left.wine.byTheGlass && right.wine.byTheGlass ? "Glass price" : "Price", price(left), price(right)],
      ] as const
    ).flatMap(([label, a, b]) =>
      a !== null && b !== null && a.length <= PRACTICE_LABEL_MAX && b.length <= PRACTICE_LABEL_MAX ? [{ label, left: a, right: b }] : [],
    );

    const differ = (a: string | null | undefined, b: string | null | undefined): boolean =>
      a !== null && a !== undefined && b !== null && b !== undefined && folded(a) !== folded(b);
    const questions: { prompt: string; answer: "left" | "right" }[] = [];
    const facts: (Fact | null)[] = [...left.wine.grapes, ...right.wine.grapes, left.wine.place, right.wine.place];

    if (left.price !== null && right.price !== null && left.price.amount !== right.price.amount) {
      questions.push({ prompt: "Which one costs more?", answer: left.price.amount > right.price.amount ? "left" : "right" });
    }
    if (differ(left.wine.country?.value, right.wine.country?.value)) {
      questions.push({ prompt: `Which one is from ${countryPhrase(right.wine.country?.value ?? "")}?`, answer: "right" });
      facts.push(left.wine.country, right.wine.country);
    } else if (differ(left.wine.place?.value, right.wine.place?.value)) {
      questions.push({ prompt: `Which one is from ${right.wine.place?.value ?? ""}?`, answer: "right" });
    }
    if (shared === "grape" && differ(left.wine.producer, right.wine.producer)) {
      questions.push({ prompt: `Which one is made by ${left.wine.producer ?? ""}?`, answer: "left" });
    }
    if (shared === "winery" && left.wine.grapes.length === 1 && differ(grapes(left), grapes(right))) {
      questions.push({ prompt: `Which one is made from ${grapes(left) ?? ""}?`, answer: "left" });
    }
    const leftYear = Number(left.wine.vintage);
    const rightYear = Number(right.wine.vintage);
    if (Number.isInteger(leftYear) && Number.isInteger(rightYear) && leftYear !== rightYear) {
      questions.push({ prompt: "Which one is the older wine?", answer: leftYear < rightYear ? "left" : "right" });
    }

    const asked = questions.filter((question) => question.prompt.length <= 160).slice(0, 4);
    if (rows.length < 2 || asked.length < 2) {
      return null;
    }
    const grape = left.wine.grapes[0]?.value ?? "";
    return {
      body: {
        kind: "compare",
        title:
          shared === "grape"
            ? titled(`${grape}: side by side`, "Side by side")
            : titled(`${left.wine.producer ?? ""}: side by side`, "Side by side"),
        setup:
          shared === "grape"
            ? "More than one of our wines is made from this grape. Guests ask how they differ."
            : "More than one of our wines comes from this winery. Guests ask how they differ.",
        prompt: "Read each question. Tap the wine that fits.",
        basis: basisOf(facts),
        left: left.label,
        right: right.label,
        rows,
        questions: asked,
      },
      from: [left, right],
    };
  },
};

/** A guest asks for a grape by name, and one wine fits. */
const wineCall: Rule = {
  name: "wine-call",
  run(views, context) {
    const wines = firstBy(
      views.filter(isWine).filter((view) => view.wine.plainLabel !== null && view.wine.grapes.length > 0),
      (view) => folded(view.wine.plainLabel ?? ""),
    );
    const pours = (view: WineItem, grape: string) => view.wine.grapes.some((other) => folded(other.value) === folded(grape));
    for (const target of wines.filter((view) => view.wine.grapes.length === 1)) {
      const grape = target.wine.grapes[0]?.value;
      if (grape === undefined || wines.filter((view) => pours(view, grape)).length !== 1) {
        continue;
      }
      const others = spread(
        wines.filter((view) => view !== target),
        2,
      );
      if (others.length < 2) {
        return null;
      }
      const options = shuffled([target, ...others], context.random);
      const glass = context.menu.menuType === "by_the_glass" ? " by the glass" : "";
      return {
        body: {
          kind: "call",
          title: "Make the call",
          setup: "A guest asks for a grape by name. Offer the right wine.",
          prompt: "Pick the wine to offer.",
          basis: basisOf(options.flatMap((view) => view.wine.grapes)),
          guest: `Do you have ${article(grape)} ${grape}${glass}?`,
          options: options.map((view) => ({
            text: view.wine.plainLabel ?? view.label,
            right: view === target,
            why: `${view === target ? "Yes" : "No"}. This wine is made from ${listed(view.wine.grapes.map((other) => other.value))}.`,
          })),
        },
        from: options,
      };
    }
    return null;
  },
};

/** The one item with the highest price, or null when the top price is shared or missing. */
function mostExpensive<T extends ItemView>(views: readonly T[]): T | null {
  const priced = views.filter((view) => view.price !== null);
  const top = Math.max(...priced.map((view) => view.price?.amount ?? 0));
  const atTop = priced.filter((view) => view.price?.amount === top);
  return priced.length >= 2 && atTop.length === 1 ? (atTop[0] ?? null) : null;
}

/** Put the most expensive wine in the section together, one part at a time. */
const wineBuild: Rule = {
  name: "wine-build",
  run(views, context) {
    const wines = views.filter(isWine);
    const target = mostExpensive(wines);
    const producer = target?.wine.producer ?? null;
    if (target === null || producer === null || producer.length > CARD_LABEL_MAX) {
      return null;
    }
    if (wines.filter((view) => folded(view.wine.producer ?? "") === folded(producer)).length !== 1) {
      return null;
    }
    const others = wines.filter((view) => view !== target);
    const facts: (Fact | null)[] = [];
    const slots: { label: string; options: string[]; answer: number }[] = [];
    const add = (label: string, fact: Fact | null, pool: readonly (Fact | null)[]) => {
      if (fact === null || shows(producer, fact.value)) {
        return;
      }
      const usedPool = pool.filter((other): other is Fact => other !== null);
      const picked = choices(
        fact.value,
        usedPool.map((other) => other.value),
        context.random,
      );
      if (picked !== null) {
        slots.push({ label, ...picked });
        facts.push(fact, ...usedPool);
      }
    };

    add(
      "Grape",
      target.wine.grapes.length === 1 ? (target.wine.grapes[0] ?? null) : null,
      others.flatMap((view) => view.wine.grapes),
    );
    add(
      "Place",
      target.wine.place,
      others.map((view) => view.wine.place),
    );
    add(
      "Country",
      target.wine.country,
      others.map((view) => view.wine.country),
    );
    if (slots.length < 2) {
      return null;
    }
    const country = target.wine.country?.value ?? null;
    return {
      body: {
        kind: "build",
        title: "Build the wine",
        setup: "This is the most expensive wine in this part of the list. Know it well.",
        prompt: "Pick the right answer for each line.",
        basis: basisOf(facts),
        subject: producer,
        slots,
        result: country !== null && !shows(target.label, country) ? `${target.label}, ${country}.` : `${target.label}.`,
      },
      from: [target, ...others].slice(0, PRACTICE_SOURCES_MAX),
    };
  },
};

/** Flip cards: the wine on the front, its grape, place, and price on the back. */
const wineFlip: Rule = {
  name: "wine-flip",
  run(views) {
    const cards = firstBy(
      views.filter(isWine).filter((view) => view.wine.plainLabel !== null),
      (view) => folded(view.wine.plainLabel ?? ""),
    ).flatMap((view) => {
      const front = view.wine.plainLabel ?? view.label;
      const place = view.wine.place !== null && !shows(front, view.wine.place.value) ? view.wine.place.value : null;
      const country = view.wine.country?.value ?? null;
      const from = place !== null && country !== null && !shows(place, country) ? `${place}, ${country}` : (place ?? country);
      const parts = [
        listed(view.wine.grapes.map((grape) => grape.value)),
        from ?? "",
        view.price === null ? "" : shownPrice(view.price.amount, view.price.currency),
      ].filter((part) => part.length > 0);
      const back = `${parts.join(". ")}.`;
      return back.length <= PRACTICE_ANSWER_MAX ? [{ view, front, back }] : [];
    });
    const picked = spread(cards, MAX_CARDS);
    if (picked.length < 2) {
      return null;
    }
    return {
      body: {
        kind: "flip",
        title: "Flip cards",
        setup: "Read the name. Say the grape and the place. Then flip the card.",
        prompt: "Tap a card to turn it over.",
        basis: basisOf(picked.flatMap((card) => [...card.view.wine.grapes, card.view.wine.place, card.view.wine.country])),
        cards: picked.map((card) => ({ front: card.front, back: card.back })),
      },
      from: picked.map((card) => card.view),
    };
  },
};

/* Cocktail rules */

type SpiritDrink = DrinkItem & { readonly drink: DrinkView & { readonly spirits: readonly Spirit[] } };

/** Drinks whose spirits may be taught, and that have at least one. */
function withSpirits(views: readonly ItemView[]): SpiritDrink[] {
  return firstBy(
    views.filter(isDrink).filter((view): view is SpiritDrink => view.drink.spirits !== null && view.drink.spirits.length > 0),
    (view) => folded(view.label),
  );
}

function spiritFacts(drinks: readonly SpiritDrink[]): Fact[] {
  return drinks.flatMap((view) => view.drink.spirits.map((spirit) => spirit.category));
}

function has(view: SpiritDrink, category: string): boolean {
  return view.drink.spirits.some((spirit) => folded(spirit.category.value) === folded(category));
}

/** Match each drink to the spirit in it. */
const drinkSpiritMatch: Rule = {
  name: "drink-spirit-match",
  run(views) {
    const drinks = withSpirits(views)
      .map((view) => ({ view, right: spiritsPhrase(view.drink.spirits) }))
      .filter((entry) => entry.right.length <= PRACTICE_LABEL_MAX && !shows(entry.view.label, entry.right));
    const picked = spread(
      firstBy(drinks, (entry) => folded(entry.right)),
      MAX_PAIRS,
    );
    if (picked.length < 3) {
      return null;
    }
    return {
      body: {
        kind: "match",
        title: "What is in it?",
        setup: "Guests ask what is in a drink. Know the spirit in each one.",
        prompt: "Match each drink to its spirit.",
        basis: basisOf(spiritFacts(picked.map((entry) => entry.view))),
        pairs: picked.map((entry) => ({ left: entry.view.label, right: entry.right })),
      },
      from: picked.map((entry) => entry.view),
    };
  },
};

/** Pick out every drink made with the most common spirit. */
const drinkSpiritSpot: Rule = {
  name: "drink-spirit-spot",
  run(views) {
    const drinks = withSpirits(views);
    const byCategory = largestFirst(
      groupBy(
        drinks.flatMap((view) => categoriesOf(view.drink.spirits).map((category) => ({ view, category }))),
        (entry) => folded(entry.category),
      ),
    );
    for (const group of byCategory) {
      const category = group[0]?.category;
      if (category === undefined) {
        continue;
      }
      // A drink whose own name says the spirit would give the answer away.
      const fair = drinks.filter((view) => !shows(view.label, category));
      const hits = fair.filter((view) => has(view, category));
      const misses = fair.filter((view) => !has(view, category));
      if (hits.length < 2 || misses.length < 2) {
        continue;
      }
      const shownHits = spread(hits, MAX_HITS);
      const cards = inMenuOrder([
        ...shownHits.map((view) => ({ view, hit: true })),
        ...spread(misses, MAX_CARDS - shownHits.length).map((view) => ({ view, hit: false })),
      ]);
      return {
        body: {
          kind: "spot",
          title: titled(`Find the ${category}`, "Find the spirit"),
          setup: "Guests ask for a drink by its spirit. Know which drinks have it.",
          prompt: `Tap every drink made with ${category}.`,
          basis: basisOf(spiritFacts(cards.map((card) => card.view))),
          cards: cards.map((card) => ({ label: card.view.label, hit: card.hit })),
        },
        from: cards.map((card) => card.view),
      };
    }
    return null;
  },
};

/** Sort drinks under how they are served. */
const drinkServeSort: Rule = {
  name: "drink-serve-sort",
  run(views) {
    const drinks = firstBy(
      views.filter(isDrink).filter((view) => view.drink.serve !== null),
      (view) => folded(view.label),
    );
    const groups = largestFirst(groupBy(drinks, (view) => view.drink.serve?.style ?? "")).slice(0, MAX_BUCKETS);
    const cards = dealt(groups, MAX_CARDS);
    if (groups.length < 2 || cards.length < 4) {
      return null;
    }
    return {
      body: {
        kind: "sort",
        title: "How is it served?",
        setup: "Guests ask how a drink is served. Know it for each drink.",
        prompt: "Put each drink under how it is served.",
        basis: basisOf(cards.map((card) => card.item.drink.serve)),
        buckets: groups.map((group) => {
          const style = group[0]?.drink.serve?.style;
          return style === undefined ? "" : SERVE_LABELS[style];
        }),
        cards: cards.map((card) => ({ label: card.item.label, bucket: card.group })),
      },
      from: cards.map((card) => card.item),
    };
  },
};

/** A guest asks for a spirit by name, and one drink fits. */
const drinkCall: Rule = {
  name: "drink-call",
  run(views, context) {
    const drinks = withSpirits(views);
    for (const target of drinks) {
      const category = categoriesOf(target.drink.spirits).find(
        (candidate) => drinks.filter((view) => has(view, candidate)).length === 1 && !shows(target.label, candidate),
      );
      if (category === undefined) {
        continue;
      }
      const others = spread(
        drinks.filter((view) => view !== target),
        2,
      );
      if (others.length < 2) {
        return null;
      }
      const options = shuffled([target, ...others], context.random);
      const reasons = options.map((view) => `${view === target ? "Yes" : "No"}. It is made with ${spiritsPhrase(view.drink.spirits)}.`);
      if (reasons.some((reason) => reason.length > 200)) {
        continue;
      }
      return {
        body: {
          kind: "call",
          title: "Make the call",
          setup: "A guest asks for a spirit by name. Offer the right drink.",
          prompt: "Pick the drink to offer.",
          basis: basisOf(spiritFacts(options)),
          guest: `I would like a drink with ${category}. What do you have?`,
          options: options.map((view, index) => ({ text: view.label, right: view === target, why: reasons[index] ?? "" })),
        },
        from: options,
      };
    }
    return null;
  },
};

/** Put the most expensive drink in the section together, one part at a time. */
const drinkBuild: Rule = {
  name: "drink-build",
  run(views, context) {
    const drinks = withSpirits(views);
    const target = mostExpensive(views.filter(isDrink));
    const built = drinks.find((view) => view.item.itemId === target?.item.itemId);
    if (built === undefined) {
      return null;
    }
    const others = drinks.filter((view) => view !== built);
    const facts: (Fact | null)[] = [];
    const slots: { label: string; options: string[]; answer: number }[] = [];

    const spirit = listed(categoriesOf(built.drink.spirits));
    const spiritChoices = shows(built.label, spirit)
      ? null
      : choices(
          spirit,
          others.map((view) => listed(categoriesOf(view.drink.spirits))),
          context.random,
        );
    if (spiritChoices !== null) {
      slots.push({ label: "Spirit", ...spiritChoices });
      facts.push(...spiritFacts([built, ...others]));
    }

    const brands = (view: SpiritDrink): string | null => {
      const names = view.drink.spirits.flatMap((entry) => (entry.brand === null ? [] : [entry.brand]));
      return names.length === view.drink.spirits.length ? listed(firstBy(names, folded)) : null;
    };
    const brand = brands(built);
    const brandChoices =
      brand === null || shows(built.label, brand)
        ? null
        : choices(
            brand,
            others.flatMap((view) => brands(view) ?? []),
            context.random,
          );
    if (brandChoices !== null) {
      slots.push({ label: "Brand", ...brandChoices });
    }

    const serve = built.drink.serve;
    const serveChoices =
      serve === null
        ? null
        : choices(
            SERVE_LABELS[serve.style],
            views.filter(isDrink).flatMap((view) => (view.drink.serve === null ? [] : [SERVE_LABELS[view.drink.serve.style]])),
            context.random,
          );
    if (serveChoices !== null) {
      slots.push({ label: "Served", ...serveChoices });
      facts.push(...views.filter(isDrink).map((view) => view.drink.serve));
    }

    const result = `${built.label}: ${spiritsPhrase(built.drink.spirits)}.${serve !== null && serveChoices !== null ? ` ${SERVE_LABELS[serve.style]}.` : ""}`;
    if (slots.length < 2 || result.length > PRACTICE_ANSWER_MAX) {
      return null;
    }
    return {
      body: {
        kind: "build",
        title: "Build the drink",
        setup: "This is the most expensive drink in this part of the menu. Know it well.",
        prompt: "Pick the right answer for each line.",
        basis: basisOf(facts),
        subject: built.label,
        slots,
        result,
      },
      from: [built, ...others].slice(0, PRACTICE_SOURCES_MAX),
    };
  },
};

/** Flip cards: the drink on the front, what is in it and how it is served on the back. */
const drinkFlip: Rule = {
  name: "drink-flip",
  run(views) {
    const cards = firstBy(views.filter(isDrink), (view) => folded(view.label)).flatMap((view) => {
      const spirits = view.drink.spirits ?? [];
      const parts = [
        spirits.length > 0 ? `Made with ${spiritsPhrase(spirits)}` : view.item.description.replace(/[.\s]+$/, ""),
        view.drink.serve === null ? "" : `Served: ${SERVE_LABELS[view.drink.serve.style]}`,
      ].filter((part) => part.length > 0);
      const back = `${parts.join(". ")}.`;
      return parts.length > 0 && back.length <= PRACTICE_ANSWER_MAX ? [{ view, back }] : [];
    });
    const picked = spread(cards, MAX_CARDS);
    if (picked.length < 2) {
      return null;
    }
    return {
      body: {
        kind: "flip",
        title: "Flip cards",
        setup: "Read the name. Say what is in it. Then flip the card.",
        prompt: "Tap a card to turn it over.",
        basis: basisOf(picked.flatMap((card) => [...(card.view.drink.spirits ?? []).map((spirit) => spirit.category), card.view.drink.serve])),
        cards: picked.map((card) => ({ front: card.view.label, back: card.back })),
      },
      from: picked.map((card) => card.view),
    };
  },
};

/* Rules for any item, run on one track at a time */

function ofTrack(views: readonly ItemView[], track: Track): ItemView[] {
  return views.filter((view) => view.item.track === track);
}

/** Match each item to the words the menu prints under it. */
function descriptionMatch(track: Track): Rule {
  return {
    name: `${track}-description-match`,
    run(views) {
      const described = ofTrack(views, track).filter(
        (view) =>
          view.wine === null &&
          view.item.description.length > 0 &&
          view.item.description.length <= PRACTICE_LABEL_MAX &&
          !shows(view.item.description, view.label),
      );
      const picked = spread(
        firstBy(
          firstBy(described, (view) => folded(view.item.description)),
          (view) => folded(view.label),
        ),
        MAX_PAIRS,
      );
      if (picked.length < 3) {
        return null;
      }
      return {
        body: {
          kind: "match",
          title: track === "food" ? "What comes with it?" : "What is in the glass?",
          setup:
            track === "food"
              ? "Guests ask what comes with a dish. Know the words on the menu."
              : "Guests ask what is in a drink. Know the words on the menu.",
          prompt: `Match each ${WORDS[track].one} to its line on the menu.`,
          basis: "printed",
          pairs: picked.map((view) => ({ left: view.label, right: view.item.description })),
        },
        from: picked,
      };
    },
  };
}

/** Put items in order of price, most expensive first. */
function priceRank(track: Track): Rule {
  return {
    name: `${track}-price-rank`,
    run(views) {
      const ranked = rankedByPrice(ofTrack(views, track));
      if (ranked === null) {
        return null;
      }
      const glasses = ranked.every((view) => view.wine?.byTheGlass === true);
      const noun = glasses ? "glass" : ranked.every((view) => view.wine !== null) ? "wine" : WORDS[track].one;
      return {
        body: {
          kind: "rank",
          title: "Know the prices",
          setup: `Guests ask about price. Know which ${noun} costs the most.`,
          prompt: "Put these in order. Start with the most expensive.",
          basis: "printed",
          order: "highest_first",
          items: ranked.map((view) => ({
            label: view.label,
            value: view.price.amount,
            shown: shownPrice(view.price.amount, view.price.currency),
          })),
        },
        from: ranked,
      };
    },
  };
}

type PricedItem = ItemView & { readonly price: { readonly amount: number; readonly currency: string } };

/** Up to five items, no two at the same price, most expensive first. Null when fewer than three qualify. */
function rankedByPrice(views: readonly ItemView[]): PricedItem[] | null {
  const priced = views.filter((view): view is PricedItem => view.price !== null);
  const currency = largestFirst(groupBy(priced, (view) => view.price.currency))[0];
  const distinct = firstBy(
    firstBy(currency ?? [], (view) => String(view.price.amount)),
    (view) => folded(view.label),
  ).sort((a, b) => b.price.amount - a.price.amount);
  const picked = spread(distinct, MAX_RANKED);
  return picked.length < 3 ? null : picked;
}

/** Pick out every item the menu marks as raw or undercooked. */
function advisorySpot(track: Track, whole: boolean): Rule {
  return {
    name: `${track}-advisory-spot`,
    run(views) {
      const items = firstBy(ofTrack(views, track), (view) => folded(view.label));
      const hits = spread(
        items.filter((view) => view.item.consumerAdvisory),
        MAX_HITS,
      );
      const misses = spread(
        items.filter((view) => !view.item.consumerAdvisory),
        MAX_CARDS - hits.length,
      );
      const enough = whole ? hits.length >= 2 && misses.length >= 2 : hits.length >= 1 && misses.length >= 1;
      if (!enough || hits.length + misses.length < 4) {
        return null;
      }
      const cards = inMenuOrder([...hits.map((view) => ({ view, hit: true })), ...misses.map((view) => ({ view, hit: false }))]);
      return {
        body: {
          kind: "spot",
          title: "Raw or undercooked",
          setup: `The menu marks ${WORDS[track].many} that can be raw or undercooked. Know which ones carry the mark.`,
          prompt: `Tap every ${WORDS[track].one} the menu marks as raw or undercooked.`,
          basis: "printed",
          cards: cards.map((card) => ({ label: card.view.label, hit: card.hit })),
        },
        from: cards.map((card) => card.view),
      };
    },
  };
}

/** Flip cards for items with no wine or cocktail details: the name on the front, the menu's words on the back. */
function descriptionFlip(track: Track): Rule {
  return {
    name: `${track}-description-flip`,
    run(views) {
      const picked = spread(
        firstBy(
          ofTrack(views, track).filter(
            (view) =>
              view.wine === null &&
              view.drink === null &&
              view.item.description.length > 0 &&
              view.item.description.length <= PRACTICE_ANSWER_MAX,
          ),
          (view) => folded(view.label),
        ),
        MAX_CARDS,
      );
      if (picked.length < 2) {
        return null;
      }
      return {
        body: {
          kind: "flip",
          title: "Flip cards",
          setup:
            track === "food"
              ? "Read the name. Say what comes with it. Then flip the card."
              : "Read the name. Say what is in it. Then flip the card.",
          prompt: "Tap a card to turn it over.",
          basis: "printed",
          cards: picked.map((view) => ({ front: view.label, back: view.item.description })),
        },
        from: picked,
      };
    },
  };
}

/* Rules for the whole menu */

type SectionViews = { readonly section: MenuSection; readonly views: readonly ItemView[] };

/**
 * Sort items under the parts of the menu they are printed in. Sections are
 * taken a few neighbors at a time, because a menu prints alike things
 * together: the steaks side by side, then the sides and sauces.
 */
function sectionSorts(sections: readonly SectionViews[]): Draft[] {
  // Sections that can be a heading, with the items whose names do not give the heading away.
  const usableSections = firstBy(
    sections
      .map((entry) => ({
        name: entry.section.name,
        views: firstBy(
          entry.views.filter((view) => !shows(view.label, entry.section.name) && !shows(entry.section.name, view.label)),
          (view) => folded(view.label),
        ),
      }))
      .filter(
        (entry) =>
          entry.views.length > 0 &&
          entry.name.length <= BUCKET_LABEL_MAX &&
          folded(entry.name).length > 0 &&
          folded(entry.name) !== NO_HEADING_SECTION,
      ),
    (entry) => folded(entry.name),
  );

  // Split into runs of neighbors, as even as possible, four sections at most.
  const runTotal = Math.ceil(usableSections.length / MAX_BUCKETS);
  const drafts: Draft[] = [];
  let start = 0;
  for (let run = 0; run < runTotal; run += 1) {
    const size = Math.floor(usableSections.length / runTotal) + (run < usableSections.length % runTotal ? 1 : 0);
    const neighbors = usableSections.slice(start, start + size);
    start += size;

    // A name printed in two of these sections has two right answers, so it is left out.
    const timesSeen = new Map<string, number>();
    for (const entry of neighbors) {
      for (const view of entry.views) {
        timesSeen.set(folded(view.label), (timesSeen.get(folded(view.label)) ?? 0) + 1);
      }
    }
    const groups = neighbors
      .map((entry) => ({ name: entry.name, views: entry.views.filter((view) => timesSeen.get(folded(view.label)) === 1) }))
      .filter((entry) => entry.views.length > 0);
    const cards = dealt(
      groups.map((entry) => entry.views),
      MAX_CARDS,
    );
    if (groups.length < 2 || cards.length < 4) {
      continue;
    }
    drafts.push({
      body: {
        kind: "sort",
        title: "Where is it on the menu?",
        setup: "Guests ask where to find things. Know each part of the menu.",
        prompt: "Put each item under its part of the menu.",
        basis: "printed",
        buckets: groups.map((entry) => entry.name),
        cards: cards.map((card) => ({ label: card.item.label, bucket: card.group })),
      },
      from: cards.map((card) => card.item),
    });
  }
  return drafts;
}

/** Put the highest prices on the whole menu in order. */
function topPrices(sections: readonly SectionViews[], track: Track): Draft | null {
  const priced = sections
    .flatMap((entry) => ofTrack(entry.views, track).map((view) => ({ view, sectionId: entry.section.sectionId })))
    .filter((entry): entry is { view: PricedItem; sectionId: string } => entry.view.price !== null);
  const currency = largestFirst(groupBy(priced, (entry) => entry.view.price.currency))[0] ?? [];
  const top = firstBy(
    firstBy(
      [...currency].sort((a, b) => b.view.price.amount - a.view.price.amount || a.view.position - b.view.position),
      (entry) => String(entry.view.price.amount),
    ),
    (entry) => folded(entry.view.label),
  ).slice(0, MAX_RANKED);
  // On a short menu, or within one section, this would repeat a section's own price tool.
  if (currency.length < MIN_ITEMS_FOR_TOP_PRICES || top.length < 3 || new Set(top.map((entry) => entry.sectionId)).size < 2) {
    return null;
  }
  return {
    body: {
      kind: "rank",
      title: "The top of the menu",
      setup: "These are some of the most expensive items on this menu. Know them and their prices.",
      prompt: "Put these in order. Start with the most expensive.",
      basis: "printed",
      order: "highest_first",
      items: top.map((entry) => ({
        label: entry.view.label,
        value: entry.view.price.amount,
        shown: shownPrice(entry.view.price.amount, entry.view.price.currency),
      })),
    },
    from: top.map((entry) => entry.view),
  };
}

/* Putting it together */

/**
 * The rules for one section, in the order they are tried. The questions
 * managers ask first come first (decision 74): what is it made from, what
 * does it cost, which ones share a grape or a spirit, where is it from,
 * how is it served, and how two alike items differ.
 */
const SECTION_RULES: readonly Rule[] = [
  wineGrapeMatch,
  drinkSpiritMatch,
  descriptionMatch("food"),
  priceRank("beverage"),
  priceRank("food"),
  wineGrapeSpot,
  drinkSpiritSpot,
  advisorySpot("food", false),
  advisorySpot("beverage", false),
  wineCountrySort,
  drinkServeSort,
  wineCompare,
  wineCall,
  drinkCall,
  wineBuild,
  drinkBuild,
  descriptionMatch("beverage"),
];

/**
 * Flip cards repeat what the tools above already practice, so they are
 * tried only for a section where none of those tools could be built.
 */
const FALLBACK_RULES: readonly Rule[] = [wineFlip, drinkFlip, descriptionFlip("food"), descriptionFlip("beverage")];

/** About one tool for every two items, six at most. A section with one item gets none. */
function toolLimit(itemTotal: number): number {
  return itemTotal < 2 ? 0 : Math.min(MAX_TOOLS_PER_SECTION, Math.max(1, Math.round(itemTotal / 2)));
}

/**
 * Builds every practice tool for one menu. Pure: the same menu always gives
 * the same answer, and nothing is read or saved.
 */
export function buildPractice(menu: Menu): PracticeBuild {
  const wineNames = uniqueWineNames(allItems(menu));
  const tools: PracticeTool[] = [];
  const rejected: RejectedTool[] = [];
  const usedIds = new Set<string>();

  const finish = (draft: Draft, rule: string, sectionId: string | null): void => {
    const seed = hash32(`${menu.menuId}|${sectionId ?? ""}|${rule}`).toString(16).padStart(8, "0");
    let toolId = `${draft.body.kind}-${seed}`;
    for (let count = 2; usedIds.has(toolId); count += 1) {
      toolId = `${draft.body.kind}-${seed}-${count}`;
    }
    const sources = firstBy(draft.from, (view) => view.item.itemId)
      .slice(0, PRACTICE_SOURCES_MAX)
      .map((view) => ({ kind: "menu_item" as const, id: view.item.itemId, menuId: menu.menuId }));
    const parsed = PracticeToolSchema.safeParse({
      ...draft.body,
      toolId,
      menuId: menu.menuId,
      sectionId,
      track: draft.from[0]?.item.track ?? "food",
      sources,
    });
    if (parsed.success) {
      usedIds.add(toolId);
      tools.push(parsed.data);
    } else {
      rejected.push({
        rule,
        kind: draft.body.kind,
        sectionId,
        problems: parsed.error.issues.map((issue) => `${issue.path.map(String).join(".") || "tool"}: ${issue.message}`),
      });
    }
  };

  let position = 0;
  const sections: SectionViews[] = menu.sections.map((section) => {
    const views = viewsOf(section.items, wineNames, position);
    position += section.items.length;
    return { section, views };
  });

  for (const { section, views } of sections) {
    const limit = toolLimit(section.items.length);
    let built = 0;
    const tryRules = (rules: readonly Rule[]): void => {
      for (const rule of rules) {
        if (built >= limit) {
          return;
        }
        const draft = rule.run(views, { menu, random: seededRandom(`${menu.menuId}|${section.sectionId}|${rule.name}`) });
        if (draft !== null) {
          finish(draft, rule.name, section.sectionId);
          built += 1;
        }
      }
    };
    tryRules(SECTION_RULES);
    if (built === 0) {
      tryRules(FALLBACK_RULES);
    }
  }

  const everyView = sections.flatMap((entry) => entry.views);
  const wholeMenu: readonly { readonly name: string; readonly draft: Draft | null }[] = [
    ...sectionSorts(sections).map((draft, index) => ({ name: `menu-section-sort-${index + 1}`, draft })),
    { name: "menu-food-top-prices", draft: topPrices(sections, "food") },
    { name: "menu-beverage-top-prices", draft: topPrices(sections, "beverage") },
    { name: "menu-food-advisory-spot", draft: advisorySpot("food", true).run(everyView, { menu, random: seededRandom(menu.menuId) }) },
  ];
  for (const { name, draft } of wholeMenu) {
    if (draft !== null) {
      finish(draft, name, null);
    }
  }

  return { tools: tools.slice(0, PRACTICE_TOOLS_MAX), rejected };
}