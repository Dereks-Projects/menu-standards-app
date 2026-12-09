/*
 * Location: menu-standards-app/src/lib/engine/menu-facts.ts
 *
 * The facts a menu gives the program to teach, and the small helpers for
 * working with them. The practice tools (build-practice.ts) and the quiz
 * questions (quiz-templates.ts) both read a menu through this file, so a
 * wine has one name, one price, and one set of facts everywhere it is
 * taught.
 *
 * What this file decides:
 * - Which facts may be taught. A fact printed on the menu always may. A
 *   fact the reader filled from wine or spirits knowledge ("known",
 *   decision 70) may only when the reader was sure enough of it.
 * - How each item is named on a card: a wine by its teaching name
 *   (decision 73), anything else as the menu prints it.
 * - When a name would give an answer away, so a card can leave it out.
 *
 * Menu text is untrusted input. Nothing here runs or obeys it: text is
 * only compared, counted, and copied as text.
 *
 * Like the rest of the engine, this file never touches storage and uses
 * no AI.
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
  type WineColor,
} from "@/lib/schemas/menu";
import { folded } from "@/lib/schemas/practice";

/* Settings */

/**
 * A fact the menu does not print is used only when the reader was at least
 * this sure of it. Below this, the reader has already asked the manager
 * (see read-base.md), so the fact waits for that answer.
 */
export const KNOWN_CONFIDENCE_FLOOR = 0.7;

/** The longest name shown on a card. Longer names are left out of tools. */
export const CARD_LABEL_MAX = 90;

/** How each serve style reads on a card, with the trade word explained (decision 82). */
export const SERVE_LABELS: Readonly<Record<Exclude<ServeStyle, "other">, string>> = {
  neat: "Neat (no ice, not chilled)",
  up: "Up (chilled, no ice)",
  rocks: "Rocks (over ice)",
  one_rock: "One rock (one big ice cube)",
  collins: "Collins (tall glass with ice)",
  frozen: "Frozen",
  hot: "Hot",
};

/** The everyday word for one item, and for several, on each track. */
export const WORDS: Readonly<Record<Track, { readonly one: string; readonly many: string }>> = {
  food: { one: "dish", many: "dishes" },
  beverage: { one: "drink", many: "drinks" },
};

/* Facts */

export type Fact = { readonly value: string; readonly source: DetailSource };

/** A fact that may be taught: printed on the menu, or known with enough confidence. */
export function usable(fact: Fact | null, confidence: number): Fact | null {
  return fact !== null && (fact.source === "printed" || confidence >= KNOWN_CONFIDENCE_FLOOR) ? fact : null;
}

/** "known" when any fact used was not printed on the menu. */
export function basisOf(facts: readonly (Fact | null)[]): DetailSource {
  return facts.some((fact) => fact !== null && fact.source === "known") ? "known" : "printed";
}

/** True when the text shows the words as whole words, so a card showing "Render & Rye" gives away "rye". */
export function shows(text: string, words: string): boolean {
  const needle = folded(words);
  return needle.length > 0 && ` ${folded(text)} `.includes(` ${needle} `);
}

/* Lists */

/** The first item for each key, in the original order. */
export function firstBy<T>(items: readonly T[], key: (item: T) => string): T[] {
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
export function groupBy<T>(items: readonly T[], key: (item: T) => string): T[][] {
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
export function largestFirst<T>(groups: readonly T[][]): T[][] {
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => b.group.length - a.group.length || a.index - b.index)
    .map((entry) => entry.group);
}

/** Up to count items spread evenly across the list, always keeping the first and the last. */
export function spread<T>(items: readonly T[], count: number): T[] {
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
export function dealt<T>(groups: readonly T[][], limit: number): { item: T; group: number }[] {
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

/* Wording */

/** "A", "A and B", or "A, B, and C". */
export function listed(parts: readonly string[]): string {
  if (parts.length <= 2) {
    return parts.join(" and ");
  }
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1] ?? ""}`;
}

/** "the United States", "France": a country as it reads after "from". */
export function countryPhrase(country: string): string {
  return /^(united|netherlands|philippines|czech republic|dominican republic)\b/.test(folded(country)) ? `the ${country}` : country;
}

export function article(word: string): "a" | "an" {
  return /^[aeiou]/.test(folded(word)) ? "an" : "a";
}

/** A price as a guest would read it: "$48" or "$12.50". */
export function shownPrice(amount: number, currency: string): string {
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

/* Seeded choices, so the same menu always builds the same program */

export function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (const character of text) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A repeatable stream of numbers from 0 up to, not including, 1 (the mulberry32 generator). */
export function seededRandom(seed: string): () => number {
  let state = hash32(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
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

/**
 * The right choice with some wrong ones, shuffled. Null when there are too
 * few wrong choices to offer, or a choice is too long to show.
 */
export function choices(
  answer: string,
  others: readonly string[],
  random: () => number,
  limits: { readonly fewestWrong: number; readonly mostWrong: number; readonly maxLength: number },
): { options: string[]; answer: number } | null {
  const wrong = shuffled(
    firstBy(others, folded).filter((other) => folded(other) !== folded(answer) && other.length <= limits.maxLength),
    random,
  ).slice(0, limits.mostWrong);
  if (wrong.length < limits.fewestWrong || answer.length > limits.maxLength) {
    return null;
  }
  const options = shuffled([answer, ...wrong], random);
  return { options, answer: options.indexOf(answer) };
}

/* One view of each item, with only the facts that may be taught */

export type Spirit = { readonly category: Fact; readonly brand: string | null };

export type ItemView = {
  readonly item: MenuItem;
  /** Position on the menu, so cards can be put back in menu order. */
  readonly position: number;
  /** The name shown on a card: a wine's teaching name (decision 73), otherwise the printed name. */
  readonly label: string;
  readonly price: { readonly amount: number; readonly currency: string } | null;
  readonly wine: WineView | null;
  readonly drink: DrinkView | null;
};

export type WineView = {
  /** The teaching name without its grape, or null when the grape cannot be taken out. */
  readonly plainLabel: string | null;
  readonly color: { readonly value: WineColor; readonly source: DetailSource } | null;
  /** Empty when the grapes are not known well enough to teach. */
  readonly grapes: readonly Fact[];
  readonly producer: string | null;
  /** The appellation when printed, otherwise the region. */
  readonly place: Fact | null;
  readonly country: Fact | null;
  readonly vintage: string | null;
  readonly byTheGlass: boolean;
};

export type DrinkView = {
  /** Null when a spirit is not known well enough to teach. Empty for a drink with no spirit. */
  readonly spirits: readonly Spirit[] | null;
  readonly serve: (Fact & { readonly style: Exclude<ServeStyle, "other"> }) | null;
};

export type WineItem = ItemView & { readonly wine: WineView };

export type DrinkItem = ItemView & { readonly drink: DrinkView };

export type PricedItem = ItemView & { readonly price: { readonly amount: number; readonly currency: string } };

export type SpiritDrink = DrinkItem & { readonly drink: DrinkView & { readonly spirits: readonly Spirit[] } };

export function isWine(view: ItemView): view is WineItem {
  return view.wine !== null;
}

export function isDrink(view: ItemView): view is DrinkItem {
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
    color: wine.color !== null && usable(wine.color, confidence) !== null ? wine.color : null,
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

/** One section of a menu with the view of each of its items. */
export type SectionViews = { readonly section: MenuSection; readonly views: readonly ItemView[] };

/** Every section of a menu with its item views, in menu order. */
export function menuViews(menu: Menu): SectionViews[] {
  const wineNames = uniqueWineNames(allItems(menu));
  let position = 0;
  return menu.sections.map((section) => {
    const views = viewsOf(section.items, wineNames, position);
    position += section.items.length;
    return { section, views };
  });
}

export function ofTrack(views: readonly ItemView[], track: Track): ItemView[] {
  return views.filter((view) => view.item.track === track);
}

/** The one item with the highest price, or null when the top price is shared or missing. */
export function mostExpensive<T extends ItemView>(views: readonly T[]): T | null {
  const priced = views.filter((view) => view.price !== null);
  const top = Math.max(...priced.map((view) => view.price?.amount ?? 0));
  const atTop = priced.filter((view) => view.price?.amount === top);
  return priced.length >= 2 && atTop.length === 1 ? (atTop[0] ?? null) : null;
}

/* Spirits */

/** "Buffalo Trace bourbon", or just the brand when it already says the spirit. */
function spiritPhrase(spirit: Spirit): string {
  if (spirit.brand === null) {
    return spirit.category.value;
  }
  return shows(spirit.brand, spirit.category.value) ? spirit.brand : `${spirit.brand} ${spirit.category.value}`;
}

export function spiritsPhrase(spirits: readonly Spirit[]): string {
  return listed(firstBy(spirits.map(spiritPhrase), folded));
}

export function categoriesOf(spirits: readonly Spirit[]): string[] {
  return firstBy(
    spirits.map((spirit) => spirit.category.value),
    folded,
  );
}

/** Drinks whose spirits may be taught, and that have at least one. */
export function withSpirits(views: readonly ItemView[]): SpiritDrink[] {
  return firstBy(
    views.filter(isDrink).filter((view): view is SpiritDrink => view.drink.spirits !== null && view.drink.spirits.length > 0),
    (view) => folded(view.label),
  );
}

export function spiritFacts(drinks: readonly SpiritDrink[]): Fact[] {
  return drinks.flatMap((view) => view.drink.spirits.map((spirit) => spirit.category));
}

/** True when the drink is made with this kind of spirit. */
export function hasSpirit(view: SpiritDrink, category: string): boolean {
  return view.drink.spirits.some((spirit) => folded(spirit.category.value) === folded(category));
}