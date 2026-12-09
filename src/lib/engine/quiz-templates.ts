/*
 * Location: menu-standards-app/src/lib/engine/quiz-templates.ts
 *
 * Builds the quiz questions for one menu (decision 74), from the facts the
 * reader stored (decision 70). No AI is used and nothing is spent: code
 * compares and counts, so every answer can be traced to a line of the menu.
 *
 * The questions are the ones managers and directors ask:
 * - Wine: the most expensive red, white, and sparkling; the grape in a
 *   wine; who makes our Pinot Noirs; where a wine is from; and how two
 *   wines from the same grape differ.
 * - Cocktails: which drinks have gin; what bourbon is in a named drink;
 *   the most expensive cocktail; and how a drink is served.
 * - Food: what the menu prints under a dish; what costs the most; and
 *   which dishes the menu marks as raw or undercooked.
 *
 * How it works:
 * - Each rule below looks at one section of the menu, or the whole menu,
 *   and returns the questions it can ask. A rule returns none when the
 *   menu does not give it enough to work with.
 * - Every question has one right answer and at least two wrong ones (one
 *   when the question compares two wines). A wrong answer is always a real
 *   item, grape, place, brand, or price from the same menu.
 * - A choice never gives the answer away, and neither does the question.
 * - A fact the menu does not print ("known") is used only when the reader
 *   was sure of it (see menu-facts.ts). The question is then marked
 *   "known" so a reviewer can look at it first.
 * - The same menu always builds the same questions, with the same
 *   identifiers. Choices that look random are seeded by the menu.
 * - Every question is checked against QuestionSchema before it is
 *   returned. One that fails is left out and reported, never stored.
 *
 * pickQuiz, at the end, draws one quiz from the questions. It always
 * includes a price question when the menu has one.
 *
 * Menu text is untrusted input. Nothing here runs or obeys it: text is
 * only compared, counted, and copied into questions as text.
 *
 * Like the rest of the engine, this file never touches storage.
 */

import {
  article,
  basisOf,
  categoriesOf,
  choices,
  countryPhrase,
  dealt,
  firstBy,
  groupBy,
  hash32,
  hasSpirit,
  isDrink,
  isWine,
  type ItemView,
  largestFirst,
  listed,
  menuViews,
  mostExpensive,
  ofTrack,
  type PricedItem,
  seededRandom,
  SERVE_LABELS,
  shownPrice,
  shows,
  shuffled,
  spiritFacts,
  spiritsPhrase,
  spread,
  type WineItem,
  withSpirits,
  WORDS,
} from "@/lib/engine/menu-facts";
import type { Track } from "@/lib/schemas/common";
import type { DetailSource, Menu, ServeStyle, WineColor } from "@/lib/schemas/menu";
import { folded } from "@/lib/schemas/practice";
import {
  type Question,
  QUESTION_EXPLANATION_MAX,
  QUESTION_OPTION_MAX,
  QUESTION_PROMPT_MAX,
  QUESTION_SOURCES_MAX,
  QuestionSchema,
  QUESTIONS_MAX,
  type QuestionTopic,
} from "@/lib/schemas/quiz";

/* Settings */

/** Most questions offer the right choice with two or three wrong ones. */
const USUAL_CHOICES = { fewestWrong: 2, mostWrong: 3, maxLength: QUESTION_OPTION_MAX } as const;

/** The most questions one rule asks about one section. */
const MAX_PER_RULE = 3;

/** The most grapes or spirits one rule asks about in one section. */
const MAX_GROUPS = 2;

/** A track needs at least this many priced items before "the most expensive on this menu" is asked. */
const MIN_ITEMS_FOR_MENU_TOP = 4;

/** How each wine color reads in a question. */
const COLOR_WORDS: Readonly<Record<WineColor, string>> = {
  sparkling: "sparkling wine",
  white: "white wine",
  rose: "rosé",
  orange: "orange wine",
  red: "red wine",
  dessert: "dessert wine",
  fortified: "fortified wine",
};

/** How each serve style reads at the end of "It is served ...". */
const SERVE_PHRASES: Readonly<Record<Exclude<ServeStyle, "other">, string>> = {
  neat: "neat, with no ice",
  up: "up, chilled with no ice",
  rocks: "on the rocks, over ice",
  one_rock: "over one big ice cube",
  collins: "in a tall glass with ice",
  frozen: "frozen",
  hot: "hot",
};

/** The serve styles offered as choices (decision 74). */
const SERVE_CHOICES: readonly Exclude<ServeStyle, "other">[] = ["neat", "up", "rocks", "one_rock", "collins"];

/* Results */

/** A question a rule produced that did not pass QuestionSchema. */
export type RejectedQuestion = {
  readonly rule: string;
  readonly topic: QuestionTopic;
  readonly sectionId: string | null;
  readonly problems: readonly string[];
};

export type QuestionBuild = {
  /** Section questions first, in menu order, then the questions about the whole menu. */
  readonly questions: Question[];
  /** Questions left out because they broke a rule. Normally empty. */
  readonly rejected: RejectedQuestion[];
};

/* What a rule returns */

type Draft = {
  readonly topic: QuestionTopic;
  readonly prompt: string;
  readonly options: readonly string[];
  readonly answer: number;
  readonly explanation: string;
  readonly basis: DetailSource;
  /** The items the question was built from, the one asked about first. */
  readonly from: readonly ItemView[];
};

type RuleContext = {
  readonly menu: Menu;
  /** Every item on the menu, for wrong answers when a section is too small to supply them. */
  readonly everyView: readonly ItemView[];
  /** A repeatable stream of numbers, different for each rule and section. */
  readonly random: () => number;
};

type Rule = {
  readonly name: string;
  readonly run: (views: readonly ItemView[], context: RuleContext) => Draft[];
};

/** Wrong answers from the same section when it has enough, otherwise from the whole menu too. */
function nearFirst(answer: string, near: readonly string[], far: readonly string[]): string[] {
  const close = firstBy(near, folded).filter((other) => folded(other) !== folded(answer));
  return close.length >= USUAL_CHOICES.mostWrong ? close : [...close, ...far];
}

/** One question with shuffled choices, or nothing when there are too few wrong answers. */
function ask(
  question: Omit<Draft, "options" | "answer"> & { readonly right: string; readonly wrong: readonly string[] },
  random: () => number,
  limits: { readonly fewestWrong: number; readonly mostWrong: number; readonly maxLength: number } = USUAL_CHOICES,
): Draft[] {
  const picked = choices(question.right, question.wrong, random, limits);
  if (picked === null) {
    return [];
  }
  return [
    {
      topic: question.topic,
      prompt: question.prompt,
      options: picked.options,
      answer: picked.answer,
      explanation: question.explanation,
      basis: question.basis,
      from: question.from,
    },
  ];
}

/** " by the glass" when every wine is poured that way, for the end of a question. */
function byTheGlass(wines: readonly ItemView[]): string {
  return wines.length > 0 && wines.every((view) => view.wine?.byTheGlass === true) ? " by the glass" : "";
}

/** "$48 a glass" or "$48": a price as it reads in an explanation. */
function priceSaid(view: PricedItem): string {
  return `${shownPrice(view.price.amount, view.price.currency)}${view.wine?.byTheGlass === true ? " a glass" : ""}`;
}

function isPriced<T extends ItemView>(view: T): view is T & PricedItem {
  return view.price !== null;
}

/** The grapes of a wine as text: "Chardonnay and Pinot Noir". */
function grapesOf(view: WineItem): string {
  return listed(view.wine.grapes.map((grape) => grape.value));
}

function pours(view: WineItem, grape: string): boolean {
  return view.wine.grapes.some((other) => folded(other.value) === folded(grape));
}

/** Wines whose grapes may be taught and whose name can be shown without them. */
function namedWithoutGrape(views: readonly ItemView[]): (WineItem & { readonly wine: { readonly plainLabel: string } })[] {
  return firstBy(
    views
      .filter(isWine)
      .filter(
        (view): view is WineItem & { readonly wine: { readonly plainLabel: string } } =>
          view.wine.plainLabel !== null && view.wine.grapes.length > 0,
      ),
    (view) => folded(view.wine.plainLabel),
  );
}

/* Wine rules */

/** "Which grape is this wine made from?" */
const grapeOfWine: Rule = {
  name: "grape-of-wine",
  run(views, context) {
    const wines = namedWithoutGrape(views).filter((view) => view.wine.grapes.length === 1);
    const everyGrape = namedWithoutGrape(context.everyView).flatMap((view) => view.wine.grapes.map((grape) => grape.value));
    return spread(wines, MAX_PER_RULE).flatMap((view) => {
      const grape = view.wine.grapes[0]?.value ?? "";
      return ask(
        {
          topic: "grape",
          prompt: `Which grape is ${view.wine.plainLabel} made from?`,
          right: grape,
          wrong: nearFirst(
            grape,
            wines.flatMap((other) => other.wine.grapes.map((entry) => entry.value)),
            everyGrape,
          ),
          explanation: `${view.wine.plainLabel} is made from ${grape}.`,
          basis: basisOf(view.wine.grapes),
          from: [view],
        },
        context.random,
      );
    });
  },
};

/** "Which of these wines is made from Chardonnay?" */
const wineOfGrape: Rule = {
  name: "wine-of-grape",
  run(views, context) {
    const wines = namedWithoutGrape(views);
    const byGrape = largestFirst(
      groupBy(
        wines.flatMap((view) => firstBy(view.wine.grapes, (grape) => folded(grape.value)).map((grape) => ({ view, grape: grape.value }))),
        (entry) => folded(entry.grape),
      ),
    );
    return byGrape.slice(0, MAX_GROUPS).flatMap((group) => {
      const grape = group[0]?.grape;
      const right = shuffled(group, context.random)[0]?.view;
      if (grape === undefined || right === undefined) {
        return [];
      }
      const others = wines.filter((view) => !pours(view, grape));
      return ask(
        {
          topic: "grape",
          prompt: `Which of these wines is made from ${grape}?`,
          right: right.wine.plainLabel,
          wrong: others.map((view) => view.wine.plainLabel),
          explanation: `${right.wine.plainLabel} is made from ${grapesOf(right)}.`,
          basis: basisOf([...right.wine.grapes, ...others.flatMap((view) => view.wine.grapes)]),
          from: [right, ...others],
        },
        context.random,
      );
    });
  },
};

/** "Which winery makes one of our Pinot Noir wines?" */
const wineryOfGrape: Rule = {
  name: "winery-of-grape",
  run(views, context) {
    const withWinery = (list: readonly ItemView[]) =>
      list.filter(isWine).filter((view) => view.wine.producer !== null && view.wine.grapes.length > 0);
    const wines = withWinery(views);
    const everyWine = withWinery(context.everyView);
    // Only a wine made from one grape is "our Pinot Noir". A blend that includes it is not.
    const byGrape = largestFirst(
      groupBy(
        wines.filter((view) => view.wine.grapes.length === 1).map((view) => ({ view, grape: view.wine.grapes[0]?.value ?? "" })),
        (entry) => folded(entry.grape),
      ),
    );
    return byGrape.slice(0, MAX_GROUPS).flatMap((group) => {
      const grape = group[0]?.grape;
      const right = shuffled(group, context.random)[0]?.view;
      const winery = right?.wine.producer ?? null;
      if (grape === undefined || right === undefined || winery === null || shows(winery, grape)) {
        return [];
      }
      // A winery that makes this grape anywhere on the menu would be a second right answer.
      const makers = new Set(everyWine.filter((view) => pours(view, grape)).map((view) => folded(view.wine.producer ?? "")));
      const wrongFrom = (list: readonly WineItem[]) =>
        list.flatMap((view) => {
          const other = view.wine.producer ?? "";
          return other.length > 0 && !makers.has(folded(other)) && !shows(other, grape) ? [other] : [];
        });
      const total = everyWine.filter((view) => view.wine.grapes.length === 1 && pours(view, grape)).length;
      const place = right.wine.place?.value ?? null;
      return ask(
        {
          topic: "winery",
          prompt: total > 1 ? `Which winery makes one of our ${grape} wines?` : `Which winery makes our ${grape}?`,
          right: winery,
          wrong: nearFirst(winery, wrongFrom(wines), wrongFrom(everyWine)),
          explanation:
            place === null ? `${winery} makes ${article(grape)} ${grape} on our list.` : `${winery} makes our ${grape} from ${place}.`,
          basis: basisOf(everyWine.flatMap((view) => view.wine.grapes)),
          from: [right],
        },
        context.random,
      );
    });
  },
};

/** "Which country is this wine from?" */
const countryOfWine: Rule = {
  name: "country-of-wine",
  run(views, context) {
    const placed = (list: readonly ItemView[]) =>
      list.filter(isWine).filter((view) => view.wine.country !== null && !shows(view.label, view.wine.country.value));
    const wines = firstBy(
      firstBy(placed(views), (view) => folded(view.label)),
      (view) => folded(view.wine.country?.value ?? ""),
    );
    const everyCountry = placed(context.everyView).map((view) => view.wine.country?.value ?? "");
    return spread(wines, MAX_GROUPS).flatMap((view) => {
      const country = view.wine.country?.value ?? "";
      return ask(
        {
          topic: "country",
          prompt: `Which country is ${view.label} from?`,
          right: country,
          wrong: everyCountry,
          explanation: `${view.label} is from ${countryPhrase(country)}.`,
          basis: basisOf(placed(context.everyView).map((other) => other.wine.country)),
          from: [view],
        },
        context.random,
      );
    });
  },
};

/** How wines from the same grape differ: which costs the most, and which is from another country. */
const sameGrape: Rule = {
  name: "same-grape",
  run(views, context) {
    const groups = largestFirst(
      groupBy(
        firstBy(
          views.filter(isWine).filter((view) => view.wine.grapes.length === 1),
          (view) => folded(view.label),
        ),
        (view) => folded(view.wine.grapes[0]?.value ?? ""),
      ),
    ).filter((group) => group.length >= 2);

    return groups.slice(0, MAX_GROUPS).flatMap((whole) => {
      const group = spread(whole, 4);
      const grape = group[0]?.wine.grapes[0]?.value ?? "";
      const drafts: Draft[] = [];
      const two = { fewestWrong: 1, mostWrong: 3, maxLength: QUESTION_OPTION_MAX } as const;

      const top = mostExpensive(group);
      if (top !== null && group.every(isPriced) && isPriced(top)) {
        drafts.push(
          ...ask(
            {
              topic: "price",
              prompt: `Which ${grape} costs the most${byTheGlass(group)}?`,
              right: top.label,
              wrong: group.filter((view) => view !== top).map((view) => view.label),
              explanation: `${top.label} is ${priceSaid(top)}.`,
              basis: basisOf(group.flatMap((view) => view.wine.grapes)),
              from: [top, ...group.filter((view) => view !== top)],
            },
            context.random,
            two,
          ),
        );
      }

      // The one wine in the group from a country none of the others share.
      const apart = group.find(
        (view) =>
          view.wine.country !== null &&
          group.every((other) => other.wine.country !== null && !shows(other.label, view.wine.country?.value ?? "")) &&
          group.filter((other) => folded(other.wine.country?.value ?? "") === folded(view.wine.country?.value ?? "")).length === 1,
      );
      const country = apart?.wine.country?.value;
      if (apart !== undefined && country !== undefined) {
        drafts.push(
          ...ask(
            {
              topic: "country",
              prompt: `Which ${grape} is from ${countryPhrase(country)}?`,
              right: apart.label,
              wrong: group.filter((view) => view !== apart).map((view) => view.label),
              explanation: `${apart.label} is from ${countryPhrase(country)}.`,
              basis: basisOf(group.flatMap((view) => [...view.wine.grapes, view.wine.country])),
              from: [apart, ...group.filter((view) => view !== apart)],
            },
            context.random,
            two,
          ),
        );
      }
      return drafts;
    });
  },
};

/* Cocktail rules */

/** "Which of these drinks is made with gin?" */
const drinkWithSpirit: Rule = {
  name: "drink-with-spirit",
  run(views, context) {
    const drinks = withSpirits(views);
    const byCategory = largestFirst(
      groupBy(
        drinks.flatMap((view) => categoriesOf(view.drink.spirits).map((category) => ({ view, category }))),
        (entry) => folded(entry.category),
      ),
    );
    return byCategory.slice(0, MAX_PER_RULE).flatMap((group) => {
      const category = group[0]?.category;
      if (category === undefined) {
        return [];
      }
      // A drink whose own name says the spirit would give the answer away.
      const fair = drinks.filter((view) => !shows(view.label, category));
      const right = shuffled(
        fair.filter((view) => hasSpirit(view, category)),
        context.random,
      )[0];
      const others = fair.filter((view) => !hasSpirit(view, category));
      if (right === undefined) {
        return [];
      }
      return ask(
        {
          topic: "spirit",
          prompt: `Which of these drinks is made with ${category}?`,
          right: right.label,
          wrong: others.map((view) => view.label),
          explanation: `${right.label} is made with ${spiritsPhrase(right.drink.spirits)}.`,
          basis: basisOf(spiritFacts([right, ...others])),
          from: [right, ...others],
        },
        context.random,
      );
    });
  },
};

/** "What bourbon is in this drink?" */
const brandInDrink: Rule = {
  name: "brand-in-drink",
  run(views, context) {
    const everyBrand = withSpirits(context.everyView).flatMap((view) =>
      view.drink.spirits.flatMap((spirit) => (spirit.brand === null ? [] : [{ brand: spirit.brand, category: spirit.category.value }])),
    );
    const drafts = withSpirits(views).flatMap((view) => {
      // The first spirit with a brand, when the drink has only one spirit of that kind.
      const spirit = view.drink.spirits.find(
        (entry) =>
          entry.brand !== null &&
          !shows(view.label, entry.brand) &&
          view.drink.spirits.filter((other) => folded(other.category.value) === folded(entry.category.value)).length === 1,
      );
      const brand = spirit?.brand ?? null;
      if (spirit === undefined || brand === null) {
        return [];
      }
      const inDrink = new Set(view.drink.spirits.map((entry) => folded(entry.brand ?? "")));
      const others = everyBrand.filter((entry) => !inDrink.has(folded(entry.brand)));
      const sameKind = others.filter((entry) => folded(entry.category) === folded(spirit.category.value)).map((entry) => entry.brand);
      return ask(
        {
          topic: "brand",
          prompt: `What ${spirit.category.value} is in ${view.label}?`,
          right: brand,
          wrong: nearFirst(
            brand,
            sameKind,
            others.map((entry) => entry.brand),
          ),
          explanation: `${view.label} is made with ${spiritsPhrase(view.drink.spirits)}.`,
          basis: basisOf([spirit.category]),
          from: [view],
        },
        context.random,
      );
    });
    return spread(drafts, MAX_PER_RULE);
  },
};

/** "How is this drink served?" */
const serveOfDrink: Rule = {
  name: "serve-of-drink",
  run(views, context) {
    const drinks = firstBy(
      views.filter(isDrink).filter((view) => view.drink.serve !== null),
      (view) => folded(view.label),
    );
    // One question for each serve style first, so the quiz does not ask about "up" three times.
    const picked = spread(
      firstBy(drinks, (view) => view.drink.serve?.style ?? ""),
      MAX_PER_RULE,
    );
    return picked.flatMap((view) => {
      const serve = view.drink.serve;
      if (serve === null) {
        return [];
      }
      return ask(
        {
          topic: "serve",
          prompt: `How is ${view.label} served?`,
          right: SERVE_LABELS[serve.style],
          wrong: SERVE_CHOICES.filter((style) => style !== serve.style).map((style) => SERVE_LABELS[style]),
          explanation: `${view.label} is served ${SERVE_PHRASES[serve.style]}.`,
          basis: basisOf([serve]),
          from: [view],
        },
        context.random,
      );
    });
  },
};

/* Rules for any item, run on one track at a time */

/** Up to four items, no two at the same price, spread from the most to the least expensive. */
function spreadOfPrices(views: readonly ItemView[]): PricedItem[] {
  const priced = views.filter(isPriced);
  const currency = largestFirst(groupBy(priced, (view) => view.price.currency))[0] ?? [];
  const distinct = firstBy(
    firstBy(currency, (view) => String(view.price.amount)),
    (view) => folded(view.label),
  ).sort((a, b) => b.price.amount - a.price.amount);
  return spread(distinct, 4);
}

/** "Which of these costs the most?" Wines are left to the wine rules, which ask by color and by grape. */
function costsTheMost(track: Track): Rule {
  return {
    name: `${track}-costs-the-most`,
    run(views, context) {
      const picked = spreadOfPrices(ofTrack(views, track).filter((view) => view.wine === null));
      const top = picked[0];
      if (top === undefined || picked.length < 3) {
        return [];
      }
      return ask(
        {
          topic: "price",
          prompt: "Which of these costs the most?",
          right: top.label,
          wrong: picked.slice(1).map((view) => view.label),
          explanation: `${top.label} is ${priceSaid(top)}.`,
          basis: "printed",
          from: picked,
        },
        context.random,
      );
    },
  };
}

/**
 * "What is the price of this item?" Asked about the most expensive item in
 * the section. The wrong prices are the closest other prices on the menu,
 * above and below where the menu has them, so the right one is not simply
 * the biggest number.
 */
function priceOfTop(track: Track): Rule {
  return {
    name: `${track}-price-of-top`,
    run(views, context) {
      const top = mostExpensive(ofTrack(views, track));
      if (top === null || !isPriced(top)) {
        return [];
      }
      const amount = top.price.amount;
      const glass = top.wine?.byTheGlass === true;
      // Other prices of the same kind: glass prices for a glass, and the same currency.
      const others = ofTrack(context.everyView, track)
        .filter(isPriced)
        .filter((view) => view.price.currency === top.price.currency && (view.wine?.byTheGlass === true) === glass)
        .map((view) => view.price.amount)
        .filter((other) => other !== amount);
      const closest = [...new Set(others)]
        .sort((a, b) => Math.abs(a - amount) - Math.abs(b - amount) || a - b)
        .slice(0, USUAL_CHOICES.mostWrong);
      if (closest.length < USUAL_CHOICES.fewestWrong) {
        return [];
      }
      // Prices read best in order, lowest first, so these choices are sorted, not shuffled.
      const amounts = [amount, ...closest].sort((a, b) => a - b);
      return [
        {
          topic: "price",
          prompt: glass ? `What is the glass price of ${top.label}?` : `What is the price of ${top.label}?`,
          options: amounts.map((value) => shownPrice(value, top.price.currency)),
          answer: amounts.indexOf(amount),
          explanation: `${top.label} is ${priceSaid(top)}.`,
          basis: "printed",
          from: [top],
        },
      ];
    },
  };
}

/** "The menu says: ... Which dish is it?" */
function menuLine(track: Track): Rule {
  return {
    name: `${track}-menu-line`,
    run(views, context) {
      const named = (list: readonly ItemView[]) => ofTrack(list, track).filter((view) => view.wine === null);
      const described = firstBy(
        firstBy(
          named(views).filter(
            (view) =>
              view.item.description.length > 0 &&
              view.item.description.length <= QUESTION_OPTION_MAX &&
              !shows(view.item.description, view.label),
          ),
          (view) => folded(view.item.description),
        ),
        (view) => folded(view.label),
      );
      return spread(described, MAX_PER_RULE).flatMap((view) => {
        // An item printed with the same words would be a second right answer.
        const differs = (other: ItemView) => folded(other.item.description) !== folded(view.item.description);
        return ask(
          {
            topic: "menu_line",
            prompt: `The menu says: "${view.item.description}". Which ${WORDS[track].one} is it?`,
            right: view.label,
            wrong: nearFirst(
              view.label,
              named(views)
                .filter(differs)
                .map((other) => other.label),
              named(context.everyView)
                .filter(differs)
                .map((other) => other.label),
            ),
            explanation: `The menu prints that line under ${view.label}.`,
            basis: "printed",
            from: [view],
          },
          context.random,
        );
      });
    },
  };
}

/** "Which of these does the menu mark as raw or undercooked?" */
function markedRaw(track: Track, limit: number): Rule {
  return {
    name: `${track}-marked-raw`,
    run(views, context) {
      const items = firstBy(ofTrack(views, track), (view) => folded(view.label));
      // A name the menu marks anywhere in these items is never offered as a wrong answer.
      const marked = new Set(ofTrack(views, track).flatMap((view) => (view.item.consumerAdvisory ? [folded(view.label)] : [])));
      const misses = items.filter((view) => !marked.has(folded(view.label)));
      const hits = shuffled(
        items.filter((view) => view.item.consumerAdvisory),
        context.random,
      ).slice(0, limit);
      return hits.flatMap((hit) =>
        ask(
          {
            topic: "advisory",
            prompt: "Which of these does the menu mark as raw or undercooked?",
            right: hit.label,
            wrong: misses.map((view) => view.label),
            explanation: `The menu marks ${hit.label} as raw or undercooked.`,
            basis: "printed",
            from: [hit],
          },
          context.random,
        ),
      );
    },
  };
}

/* Rules for the whole menu */

/** "Which is our most expensive red wine by the glass?" One question for each color with a clear top wine. */
const topWineOfColor: Rule = {
  name: "top-wine-of-color",
  run(views, context) {
    const wines = firstBy(
      views.filter(isWine).filter((view) => view.wine.color !== null && isPriced(view)),
      (view) => folded(view.label),
    );
    return groupBy(wines, (view) => view.wine.color?.value ?? "").flatMap((group) => {
      const color = group[0]?.wine.color?.value;
      const top = mostExpensive(group);
      if (color === undefined || top === null || !isPriced(top)) {
        return [];
      }
      // The next most expensive wines make the hardest, most useful wrong answers.
      const next = group
        .filter(isPriced)
        .filter((view) => view !== top)
        .sort((a, b) => b.price.amount - a.price.amount || a.position - b.position)
        .slice(0, USUAL_CHOICES.mostWrong);
      return ask(
        {
          topic: "price",
          prompt: `Which is our most expensive ${COLOR_WORDS[color]}${byTheGlass(group)}?`,
          right: top.label,
          wrong: next.map((view) => view.label),
          explanation: `${top.label} is ${priceSaid(top)}.`,
          basis: basisOf(group.map((view) => view.wine.color)),
          from: [top, ...next],
        },
        context.random,
      );
    });
  },
};

/** "Which is the most expensive dish on this menu?" Wines are left to topWineOfColor. */
function topOfMenu(track: Track): Rule {
  return {
    name: `${track}-top-of-menu`,
    run(views, context) {
      const items = firstBy(
        ofTrack(views, track).filter((view) => view.wine === null && isPriced(view)),
        (view) => folded(view.label),
      );
      const top = mostExpensive(items);
      if (top === null || !isPriced(top) || items.length < MIN_ITEMS_FOR_MENU_TOP) {
        return [];
      }
      const next = items
        .filter(isPriced)
        .filter((view) => view !== top)
        .sort((a, b) => b.price.amount - a.price.amount || a.position - b.position)
        .slice(0, USUAL_CHOICES.mostWrong);
      const cocktails = track === "beverage" && items.every((view) => (view.drink?.spirits?.length ?? 0) > 0);
      return ask(
        {
          topic: "price",
          prompt: `Which is the most expensive ${cocktails ? "cocktail" : WORDS[track].one} on this menu?`,
          right: top.label,
          wrong: next.map((view) => view.label),
          explanation: `${top.label} is ${priceSaid(top)}.`,
          basis: "printed",
          from: [top, ...next],
        },
        context.random,
      );
    },
  };
}

/* Putting it together */

/** The rules for one section, in the order their questions are listed. */
const SECTION_RULES: readonly Rule[] = [
  grapeOfWine,
  wineOfGrape,
  wineryOfGrape,
  countryOfWine,
  sameGrape,
  drinkWithSpirit,
  brandInDrink,
  serveOfDrink,
  menuLine("food"),
  menuLine("beverage"),
  costsTheMost("food"),
  costsTheMost("beverage"),
  priceOfTop("food"),
  priceOfTop("beverage"),
  markedRaw("food", 1),
  markedRaw("beverage", 1),
];

/** The rules that look at the whole menu at once. */
const MENU_RULES: readonly Rule[] = [topWineOfColor, topOfMenu("food"), topOfMenu("beverage"), markedRaw("food", 2)];

/**
 * Builds every quiz question for one menu. Pure: the same menu always gives
 * the same answer, and nothing is read or saved.
 */
export function buildQuestions(menu: Menu): QuestionBuild {
  const questions: Question[] = [];
  const rejected: RejectedQuestion[] = [];
  const usedIds = new Set<string>();
  const asked = new Set<string>();

  const finish = (draft: Draft, rule: string, sectionId: string | null): void => {
    // The same question with the same answer is asked once.
    const key = `${folded(draft.prompt)}|${folded(draft.options[draft.answer] ?? "")}`;
    if (asked.has(key)) {
      return;
    }
    const seed = hash32(`${menu.menuId}|${sectionId ?? ""}|${rule}|${draft.prompt}`).toString(16).padStart(8, "0");
    const base = `${draft.topic.replace(/_/g, "-")}-${seed}`;
    let questionId = base;
    for (let count = 2; usedIds.has(questionId); count += 1) {
      questionId = `${base}-${count}`;
    }
    const parsed = QuestionSchema.safeParse({
      questionId,
      menuId: menu.menuId,
      sectionId,
      track: draft.from[0]?.item.track ?? "food",
      topic: draft.topic,
      prompt: draft.prompt,
      options: draft.options,
      answer: draft.answer,
      explanation: draft.explanation,
      basis: draft.basis,
      sources: firstBy(draft.from, (view) => view.item.itemId)
        .slice(0, QUESTION_SOURCES_MAX)
        .map((view) => ({ kind: "menu_item" as const, id: view.item.itemId, menuId: menu.menuId })),
    });
    if (parsed.success) {
      usedIds.add(questionId);
      asked.add(key);
      questions.push(parsed.data);
    } else {
      rejected.push({
        rule,
        topic: draft.topic,
        sectionId,
        problems: parsed.error.issues.map((issue) => `${issue.path.map(String).join(".") || "question"}: ${issue.message}`),
      });
    }
  };

  const sections = menuViews(menu);
  const everyView = sections.flatMap((entry) => entry.views);
  const run = (rules: readonly Rule[], views: readonly ItemView[], sectionId: string | null): void => {
    for (const rule of rules) {
      const random = seededRandom(`${menu.menuId}|${sectionId ?? ""}|${rule.name}`);
      for (const draft of rule.run(views, { menu, everyView, random })) {
        // A question or reason too long to show is left out here, before the shape check, because it is the menu's doing.
        if (draft.prompt.length <= QUESTION_PROMPT_MAX && draft.explanation.length <= QUESTION_EXPLANATION_MAX) {
          finish(draft, rule.name, sectionId);
        }
      }
    }
  };

  for (const { section, views } of sections) {
    run(SECTION_RULES, views, section.sectionId);
  }
  run(MENU_RULES, everyView, null);

  return { questions: questions.slice(0, QUESTIONS_MAX), rejected };
}

/**
 * Draws one quiz from a set of questions. Topics are mixed, a price
 * question is always included when there is one (decision 74), and the
 * same seed always draws the same quiz.
 */
export function pickQuiz(questions: readonly Question[], count: number, seed: string): Question[] {
  const random = seededRandom(seed);
  const byTopic = groupBy(shuffled(questions, random), (question) => question.topic);
  const priceFirst = [...byTopic].sort(
    (a, b) => Number(b[0]?.topic === "price") - Number(a[0]?.topic === "price"),
  );
  const picked = dealt(priceFirst, Math.max(0, Math.floor(count))).map((card) => card.item);
  return shuffled(picked, random);
}