/*
 * Location: menu-standards-app/src/lib/engine/lessons.ts
 *
 * Everything about a lesson that code decides (decisions 81, 91, 92, and
 * 93). The AI writes sentences. This file does the rest:
 *
 * 1. Gathers what one menu gives a lesson: its sections, the practice tools
 *    (build-practice.ts), and the questions (quiz-templates.ts).
 * 2. Checks the lesson list. The AI groups a menu's sections into lessons.
 *    Code confirms every section is used once, each lesson stays on one
 *    track, and each lesson can fill its three-question check. A section
 *    too thin to fill a check joins a related one (decision 92).
 * 3. Lays out each lesson: the rows, the prices, the printed lines, the
 *    allergens and the star copied from the reader, the tools in their
 *    places, the check, and the quiz. No AI.
 * 4. Writes the brief each writer works from, and checks what comes back
 *    against the plain standard (plain.ts), the rules below, and the
 *    program's shape (program.ts) before a lesson exists.
 *
 * A lesson is written as two jobs (decision 102), because they need two
 * different kinds of writing:
 * - The item cards. Under each menu item: what it is, what the words
 *   printed with it mean, and one thing to say to a guest. Crisp, and the
 *   same shape every time.
 * - The story. "Start here" and the sentences of each part: how the items
 *   fit together and how to choose between them. It is written second,
 *   with the cards in front of it, so every fact has one home and the
 *   story never turns into a list of definitions.
 *
 * How a lesson is laid out:
 * - Each menu section in the lesson is one numbered part: its items as
 *   rows, then the first tool built for that section.
 * - Every other tool gets a part of its own, since a part holds one tool.
 * - A tool for the whole menu goes in the last lesson for that menu, the
 *   first point where everything in it has been taught (decision 91).
 * - A lesson holds 12 parts at most. Tools that do not fit are left out
 *   and counted, never squeezed in.
 *
 * What the writing should do beyond the plain standard (decision 94). The
 * rows already show each item's name and price, so the writing coaches and
 * does not recite. These are style rules: a miss is sent back once, and
 * after that the lesson is kept and the miss is listed (decision 95):
 * - A part does not read like a price list. It may give each item's price
 *   once, inside a sentence about the item, with room for the range
 *   (decision 101).
 * - An item's card does not open with the item's name and gives no price.
 *
 * What code does so the writer has less to get wrong (decision 94):
 * - Code counts, and the AI does not. The brief gives the writer every
 *   count it may use: the items in the lesson and in each part, the size
 *   of every list in a practice, and how many items share a kind, a grape,
 *   a country, a winery, a spirit, or the star (*).
 *
 * What code cannot check here: that a count written in a sentence is the
 * right one, and that each trade word is explained. The first is a question
 * for the checker step, and the second needs the glossary. Neither is built
 * yet.
 *
 * Menu text is untrusted input. Nothing here runs or obeys it: text is
 * only compared, counted, and copied as text. The brief hands it to the
 * writer as data, under instructions that say so (build-course.md).
 *
 * Like the rest of the engine, this file never touches storage and uses no
 * AI. The AI requests are made in write-lessons.ts.
 */

import { z } from "zod";

import { buildPractice } from "@/lib/engine/build-practice";
import { categoriesOf, hash32, type ItemView, listed, menuViews, SERVE_LABELS, shownPrice, spiritsPhrase } from "@/lib/engine/menu-facts";
import { countedSentences, nameFinder, numbersIn, plainProblems, pricesIn, tidy } from "@/lib/engine/plain";
import { buildQuestions, pickQuiz } from "@/lib/engine/quiz-templates";
import type { Allergen, SourceRef, Track } from "@/lib/schemas/common";
import { allItems, type Menu, type MenuItem, type MenuType, uniqueWineNames, type WineColor } from "@/lib/schemas/menu";
import { folded, PRACTICE_KIND_NAMES, type PracticeTool } from "@/lib/schemas/practice";
import {
  askedAbout,
  type Lesson,
  LESSON_CHECK_QUESTIONS,
  LESSON_PARAGRAPH_MAX,
  LESSON_PARTS_MAX,
  LESSON_TITLE_MAX,
  LessonSchema,
  PART_PARAGRAPHS_MAX,
  PART_ROWS_MAX,
  PART_SOURCES_MAX,
  type Quiz,
  QuizSchema,
  ROW_WORDS_TO_KNOW_MAX,
  ROW_PLAIN_LINE_MAX,
  ROW_SAY_IT_MAX,
  START_HERE_PARAGRAPHS,
} from "@/lib/schemas/program";
import type { Question } from "@/lib/schemas/quiz";

/* Settings */

/** The most questions in a lesson's quiz (decision 68). */
const QUIZ_LENGTH = 10;

/** The most menu sections one lesson may join, so every section keeps a part of its own with room left for tools. */
const LESSON_SECTIONS_MAX = 8;

/** The most problems sent back to the writer for one corrected attempt. */
const MAX_PROBLEMS = 12;

/**
 * How many sentences in one part may give a price, beyond one for each of
 * its items (decisions 94 and 101). Price is part of why a guest chooses,
 * so a part may give each item's price once, inside a sentence about the
 * item. Two more leave room for the range and a comparison. Past that, a
 * part reads like a price list. Sentences are counted, not prices, so "Most
 * sit between $19 and $30" is one.
 */
const PART_PRICE_SENTENCES_SPARE = 2;

/*
 * What the writer aims for in length (decision 95). Each is a style rule:
 * a miss is sent back once, then the lesson is kept and the miss is listed.
 * program.ts holds far higher limits, and only those can stop a lesson.
 */

/** A title or a heading fits one line on a phone. */
const TITLE_CHARACTERS_TARGET = 80;

/** What an item is: one to three short sentences on its card (decision 102). */
const WHAT_IT_IS_TARGET = 220;

/** A card's note on the words printed with the item. */
const WORDS_TO_KNOW_TARGET = 260;

/** A card's line to say to a guest: one or two spoken sentences. */
const SAY_IT_TARGET = 180;

/**
 * The paragraphs in a part that holds items (decision 102): up to three
 * that teach, then the one that starts "With a guest,". The cards under
 * the items hold what each item is, so the part stays short. A style rule.
 */
const PART_PARAGRAPHS_TARGET = 4;

/** Quotation marks a writer may wrap around words meant to be spoken. The screen adds its own. */
const QUOTES_AT_START = /^["\u201C\u201D]+/;
const QUOTES_AT_END = /["\u201C\u201D]+$/;

/** A paragraph a server can take in at a glance. A cap, not a target: two to five sentences is usual (decision 101). */
const PARAGRAPH_SENTENCES_TARGET = 8;

const TRACKS: readonly Track[] = ["food", "beverage"];

/** How each kind of menu reads in a brief. */
export const MENU_TYPE_LABELS: Readonly<Record<MenuType, string>> = {
  food: "Food menu",
  cocktail: "Cocktail menu",
  by_the_glass: "Wines by the glass",
  bar: "Bar menu",
  wine_list: "Full wine list",
  non_alcoholic: "Non-alcoholic menu",
  specials: "Specials",
  other: "Other menu",
};

/** How each wine color reads in the brief, with its accent. */
const WINE_KINDS: Readonly<Record<WineColor, string>> = {
  sparkling: "sparkling wine",
  white: "white wine",
  rose: "rosé",
  orange: "orange wine",
  red: "red wine",
  dessert: "dessert wine",
  fortified: "fortified wine",
};

/** What the items in a lesson are counted by, so the brief can give the totals and the AI never counts (decision 94). */
export type CountBy = "kind" | "grape" | "country" | "winery" | "spirit" | "serve";

/** How each count reads in the brief, in the order the brief gives them. */
const COUNTS: readonly { readonly by: CountBy; readonly label: string; readonly many: string }[] = [
  { by: "kind", label: "By kind", many: "kinds" },
  { by: "grape", label: "By grape", many: "grapes" },
  { by: "country", label: "By country", many: "countries" },
  { by: "winery", label: "Wineries with more than one item here", many: "wineries" },
  { by: "spirit", label: "By spirit", many: "spirits" },
  { by: "serve", label: "By how it is served", many: "ways" },
];

/* What one menu gives its lessons */

/** One menu section on one track: the smallest piece a lesson is made of. */
export type LessonUnit = {
  /** The number the lesson list uses for it, counting from 1. */
  readonly number: number;
  readonly sectionId: string;
  readonly sectionName: string;
  readonly track: Track;
  readonly items: readonly MenuItem[];
  /** How many questions ask about an item here. A lesson needs three for its check. */
  readonly questionTotal: number;
};

export type MenuMaterial = {
  readonly menu: Menu;
  readonly tools: readonly PracticeTool[];
  readonly questions: readonly Question[];
  readonly units: readonly LessonUnit[];
  /** What could not be taught, and why, in words for the person running the build. */
  readonly leftOut: readonly string[];
};

function firstItemId(built: { readonly sources: readonly SourceRef[] }): string {
  return askedAbout(built)?.id ?? "";
}

/**
 * Gathers the tools, the questions, and the sections of one menu. A section
 * that holds food and drinks becomes two units, since a lesson is food or
 * beverage (decision 4).
 */
export function gatherMaterial(menu: Menu): MenuMaterial {
  const tools = buildPractice(menu).tools;
  const questions = buildQuestions(menu).questions;
  const leftOut: string[] = [];

  const drafts: Omit<LessonUnit, "number">[] = [];
  for (const section of menu.sections) {
    for (const track of TRACKS) {
      const items = section.items.filter((item) => item.track === track);
      if (items.length === 0) {
        continue;
      }
      if (items.length > PART_ROWS_MAX) {
        leftOut.push(`"${tidy(section.name)}" has ${items.length} items, and one part of a lesson holds ${PART_ROWS_MAX} at most. It was left out.`);
        continue;
      }
      const ids = new Set(items.map((item) => item.itemId));
      drafts.push({
        sectionId: section.sectionId,
        sectionName: tidy(section.name),
        track,
        items,
        questionTotal: questions.filter((question) => ids.has(firstItemId(question))).length,
      });
    }
  }

  // A track that cannot fill one check cannot make one lesson, however its sections are joined.
  const kept = drafts.filter((unit) => {
    const total = drafts.filter((other) => other.track === unit.track).reduce((sum, other) => sum + other.questionTotal, 0);
    return total >= LESSON_CHECK_QUESTIONS;
  });
  for (const track of TRACKS) {
    const lost = drafts.filter((unit) => unit.track === track && !kept.includes(unit));
    if (lost.length > 0) {
      const names = listed(lost.map((unit) => `"${unit.sectionName}"`));
      leftOut.push(`The ${track} items on this menu give too few questions for one check, so no ${track} lesson was made: ${names}.`);
    }
  }

  return { menu, tools, questions, units: kept.map((unit, index) => ({ ...unit, number: index + 1 })), leftOut };
}

/* The lesson list */

/** The answer shape sent to OpenAI: every field required, no limits. */
export const LessonListAnswerSchema = z.object({
  lessons: z.array(z.object({ sections: z.array(z.number()) })),
});

export type LessonListAnswer = z.infer<typeof LessonListAnswerSchema>;

/** The lesson list when there is nothing to decide: each track has one section. Null when the AI must group. */
export function obviousLessonList(material: MenuMaterial): LessonUnit[][] | null {
  const perTrack = TRACKS.map((track) => material.units.filter((unit) => unit.track === track));
  return perTrack.every((units) => units.length <= 1) ? perTrack.filter((units) => units.length === 1) : null;
}

/** What the lesson list step is given: each section, its items, and how many questions it can supply. */
export function lessonListBrief(material: MenuMaterial): string {
  const lines = [
    `MENU: ${MENU_TYPE_LABELS[material.menu.menuType]}`,
    `A lesson needs at least ${LESSON_CHECK_QUESTIONS} questions in all, and joins at most ${LESSON_SECTIONS_MAX} sections.`,
    "",
    "SECTIONS, in menu order:",
  ];
  for (const unit of material.units) {
    const items = `${unit.items.length} ${unit.items.length === 1 ? "item" : "items"}`;
    const questions = `${unit.questionTotal} ${unit.questionTotal === 1 ? "question" : "questions"}`;
    lines.push(
      `${unit.number}. ${unit.sectionName} (${unit.track}, ${items}, ${questions})`,
      `   Items: ${unit.items.map((item) => tidy(item.name)).join("; ")}`,
    );
  }
  return lines.join("\n");
}

/**
 * Checks the lesson list the AI proposed. Every section is used once, a
 * lesson stays on one track, and every lesson can fill its check. Problems
 * go back to the AI for one corrected attempt.
 */
export function checkLessonList(
  material: MenuMaterial,
  answer: LessonListAnswer,
): { ok: true; value: LessonUnit[][] } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const byNumber = new Map(material.units.map((unit) => [unit.number, unit]));
  const timesUsed = new Map<number, number>();
  const lessons: LessonUnit[][] = [];

  answer.lessons.forEach((entry, index) => {
    const name = `Lesson ${index + 1}`;
    const units: LessonUnit[] = [];
    for (const number of entry.sections) {
      const unit = byNumber.get(number);
      if (unit === undefined) {
        problems.push(`${name} names section ${number}, which does not exist. Use the numbers 1 to ${material.units.length}.`);
      } else {
        timesUsed.set(number, (timesUsed.get(number) ?? 0) + 1);
        units.push(unit);
      }
    }
    if (units.length === 0) {
      problems.push(`${name} has no sections.`);
      return;
    }
    if (new Set(units.map((unit) => unit.track)).size > 1) {
      problems.push(`${name} mixes food and beverage sections. Keep each lesson to one of them.`);
    }
    if (units.length > LESSON_SECTIONS_MAX) {
      problems.push(`${name} joins ${units.length} sections. Join at most ${LESSON_SECTIONS_MAX}.`);
    }
    const questionTotal = units.reduce((sum, unit) => sum + unit.questionTotal, 0);
    if (questionTotal < LESSON_CHECK_QUESTIONS) {
      const numbers = units.map((unit) => unit.number).join(", ");
      problems.push(
        `${name} (sections ${numbers}) has ${questionTotal} questions and needs ${LESSON_CHECK_QUESTIONS}. Join it with the lesson it is most like.`,
      );
    }
    lessons.push(units);
  });

  for (const unit of material.units) {
    const used = timesUsed.get(unit.number) ?? 0;
    if (used === 0) {
      problems.push(`Section ${unit.number} (${unit.sectionName}) is in no lesson. Use every section once.`);
    } else if (used > 1) {
      problems.push(`Section ${unit.number} (${unit.sectionName}) is in ${used} lessons. Use every section once.`);
    }
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, value: lessons };
}

/* Laying out a lesson */

/** One thing an item is counted under: by "country", the value "France". */
export type RowGroup = { readonly by: CountBy; readonly value: string };

/** One menu item as its lesson will show it, with everything but its card, which the card writer supplies. */
export type RowLayout = {
  /** The number the brief uses for the item, counting from 1 across the lesson. */
  readonly number: number;
  readonly menuId: string;
  readonly sectionId: string;
  readonly itemId: string;
  readonly track: Track;
  readonly name: string;
  readonly price: string;
  readonly printed: { readonly name: string; readonly description: string; readonly price: string };
  readonly allergens: readonly Allergen[];
  readonly consumerAdvisory: boolean;
  /** What the writer is told about the item, one fact a line. */
  readonly facts: readonly string[];
  /** What the item is counted under, such as the country France. */
  readonly groups: readonly RowGroup[];
};

export type PartLayout = {
  readonly partId: string;
  /** The menu heading this part teaches, or null for a part that holds only a tool. */
  readonly sectionName: string | null;
  readonly rows: readonly RowLayout[];
  readonly tool: PracticeTool | null;
};

export type LessonLayout = {
  readonly lessonId: string;
  readonly quizId: string;
  readonly menu: Menu;
  readonly track: Track;
  readonly parts: readonly PartLayout[];
  readonly check: readonly Question[];
  readonly quiz: readonly Question[];
  /** Tools built for these sections that did not fit in the lesson's 12 parts. */
  readonly toolsLeftOut: number;
  /** The prices the writing may give. */
  readonly prices: ReadonlySet<number>;
};

/** An identifier that is the same every time for the same lesson, and never used twice. */
function freshId(prefix: string, seed: string, usedIds: Set<string>): string {
  const base = `${prefix}-${hash32(seed).toString(16).padStart(8, "0")}`;
  let id = base;
  for (let count = 2; usedIds.has(id); count += 1) {
    id = `${base}-${count}`;
  }
  usedIds.add(id);
  return id;
}

/** " (the menu does not print this)" after a fact that rests on wine or spirits knowledge (decision 70). */
function known(source: "printed" | "known"): string {
  return source === "known" ? " (the menu does not print this)" : "";
}

/**
 * What the writer is told about one item, and what the item is counted
 * under. Only facts that may be taught (menu-facts.ts), so a count never
 * rests on a fact the lesson cannot give.
 */
function factsOf(item: MenuItem, view: ItemView | null): { facts: string[]; groups: RowGroup[] } {
  const facts: string[] = [];
  const groups: RowGroup[] = [];
  const wine = view?.wine ?? null;
  if (wine !== null) {
    if (wine.color !== null) {
      facts.push(`Kind: ${WINE_KINDS[wine.color.value]}${known(wine.color.source)}`);
      groups.push({ by: "kind", value: WINE_KINDS[wine.color.value] });
    }
    if (wine.grapes.length > 0) {
      const anyKnown = wine.grapes.some((grape) => grape.source === "known");
      const label = wine.grapes.length === 1 ? "Grape" : "Grapes";
      facts.push(`${label}: ${listed(wine.grapes.map((grape) => grape.value))}${known(anyKnown ? "known" : "printed")}`);
      wine.grapes.forEach((grape) => groups.push({ by: "grape", value: grape.value }));
    }
    if (wine.producer !== null) {
      facts.push(`Winery: ${wine.producer}`);
      groups.push({ by: "winery", value: wine.producer });
    }
    if (wine.place !== null) {
      facts.push(`Place: ${wine.place.value}${known(wine.place.source)}`);
    }
    if (wine.country !== null) {
      facts.push(`Country: ${wine.country.value}${known(wine.country.source)}`);
      groups.push({ by: "country", value: wine.country.value });
    }
    if (wine.vintage !== null) {
      facts.push(wine.vintage === "NV" ? "Year: none (NV)" : `Year: ${wine.vintage}`);
    }
    if (wine.byTheGlass) {
      facts.push("Poured by the glass");
    }
  }
  const drink = view?.drink ?? null;
  if (drink !== null) {
    if (drink.spirits !== null && drink.spirits.length > 0) {
      const anyKnown = drink.spirits.some((spirit) => spirit.category.source === "known");
      facts.push(`Made with: ${spiritsPhrase(drink.spirits)}${known(anyKnown ? "known" : "printed")}`);
      categoriesOf(drink.spirits).forEach((category) => groups.push({ by: "spirit", value: category }));
    }
    if (drink.serve !== null) {
      facts.push(`Served: ${SERVE_LABELS[drink.serve.style]}${known(drink.serve.source)}`);
      groups.push({ by: "serve", value: SERVE_LABELS[drink.serve.style] });
    }
  }
  if (item.consumerAdvisory) {
    facts.push("The menu marks it with the star (*): raw or undercooked");
  }
  return { facts, groups };
}

/**
 * Lays out every lesson for one menu, in order. "groups" is the checked
 * lesson list. usedIds holds the identifiers already taken in the program,
 * and gains the new ones.
 */
export function layOutLessons(material: MenuMaterial, groups: readonly (readonly LessonUnit[])[], usedIds: Set<string>): LessonLayout[] {
  const { menu } = material;
  const wineNames = uniqueWineNames(allItems(menu));
  const views = new Map(menuViews(menu).flatMap((entry) => entry.views.map((view) => [view.item.itemId, view] as const)));
  const wholeMenuTools = material.tools.filter((tool) => tool.sectionId === null);

  return groups.map((units, groupIndex) => {
    const seed = `${menu.menuId}|${units.map((unit) => `${unit.sectionId}:${unit.track}`).join("|")}`;
    const lessonId = freshId("lesson", seed, usedIds);
    const quizId = freshId("quiz", seed, usedIds);
    const track = units[0]?.track ?? "food";
    const itemIds = new Set(units.flatMap((unit) => unit.items.map((item) => item.itemId)));

    // The tools for each section, then the tools for the whole menu, which belong to the menu's last lesson.
    const toolsBySection = units.map((unit) => {
      const ids = new Set(unit.items.map((item) => item.itemId));
      return material.tools.filter((tool) => tool.sectionId === unit.sectionId && ids.has(firstItemId(tool)));
    });
    const closing = groupIndex === groups.length - 1 ? wholeMenuTools : [];

    // Every section has a part. The parts left over go to the other tools:
    // each section's second tool, then each section's third, and so on, then
    // the tools for the whole menu.
    const extras: PracticeTool[] = [];
    const deepest = Math.max(0, ...toolsBySection.map((tools) => tools.length));
    for (let depth = 1; depth < deepest; depth += 1) {
      for (const tools of toolsBySection) {
        const tool = tools[depth];
        if (tool !== undefined) {
          extras.push(tool);
        }
      }
    }
    extras.push(...closing);
    const room = Math.max(0, LESSON_PARTS_MAX - units.length);
    const keptExtras = new Set(extras.slice(0, room));

    let rowNumber = 0;
    const parts: PartLayout[] = [];
    const addToolPart = (tool: PracticeTool) => {
      parts.push({ partId: freshId("part", `${seed}|${tool.toolId}`, usedIds), sectionName: null, rows: [], tool });
    };
    units.forEach((unit, unitIndex) => {
      const tools = toolsBySection[unitIndex] ?? [];
      parts.push({
        partId: freshId("part", `${seed}|${unit.sectionId}:${unit.track}`, usedIds),
        sectionName: unit.sectionName,
        rows: unit.items.map((item): RowLayout => {
          rowNumber += 1;
          const amount = item.price.amount;
          return {
            number: rowNumber,
            menuId: menu.menuId,
            sectionId: unit.sectionId,
            itemId: item.itemId,
            track: item.track,
            name: tidy(wineNames.get(item.itemId) ?? item.name),
            price: amount === null ? tidy(item.price.printed) : shownPrice(amount, item.price.currency),
            printed: { name: item.name, description: item.description, price: item.price.printed },
            allergens: item.allergens,
            consumerAdvisory: item.consumerAdvisory,
            ...factsOf(item, views.get(item.itemId) ?? null),
          };
        }),
        tool: tools[0] ?? null,
      });
      tools.slice(1).filter((tool) => keptExtras.has(tool)).forEach(addToolPart);
    });
    closing.filter((tool) => keptExtras.has(tool)).forEach(addToolPart);

    // Every price the brief gives: what the menu prints for these items, their sections included
    // ("3 EACH, OR 3 FOR 7"), and the prices shown in a practice. A practice for the whole menu
    // shows items taught in earlier lessons, and the writer may name the prices it is shown.
    const prices = new Set<number>();
    for (const part of parts) {
      if (part.tool !== null) {
        toolBrief(part.tool).flatMap(pricesIn).flatMap(numbersIn).forEach((value) => prices.add(value));
      }
    }
    for (const unit of units) {
      numbersIn(unit.sectionName).forEach((value) => prices.add(value));
      for (const item of unit.items) {
        if (item.price.amount !== null) {
          prices.add(item.price.amount);
        }
        numbersIn(item.price.printed).forEach((value) => prices.add(value));
      }
    }

    const pool = material.questions.filter((question) => itemIds.has(firstItemId(question)));
    return {
      lessonId,
      quizId,
      menu,
      track,
      parts,
      check: pickQuiz(pool, LESSON_CHECK_QUESTIONS, `${lessonId}|check`),
      quiz: pickQuiz(pool, QUIZ_LENGTH, `${lessonId}|quiz`),
      toolsLeftOut: extras.length - keptExtras.size,
      prices,
    };
  });
}

/* The brief the lesson writer works from */

/** A house word, with the manager's answer when the plan holds one (decision 83). */
export type HouseWord = {
  readonly menuId: string;
  readonly termId: string;
  readonly text: string;
  readonly question: string;
  readonly answer: string | null;
};

/** The house words on these menus, as the reader recorded them. Answers given on the plan replace these in a real build. */
export function houseWordsOf(menus: readonly Menu[]): HouseWord[] {
  return menus.flatMap((menu) =>
    menu.houseTermsToConfirm.map((term) => ({
      menuId: menu.menuId,
      termId: term.termId,
      text: term.text,
      question: term.question,
      answer: term.status === "answered" && term.answer.length > 0 ? term.answer : null,
    })),
  );
}

/**
 * What a tool practices, so the writing can get the reader ready for it.
 * The words the page already shows with the tool come first, so the writer
 * does not say them again. Every list carries its size in cards, so the
 * writer never counts one (decision 94). A practice may use only some of a
 * lesson's items, which is why its sizes are given in cards.
 */
function toolBrief(tool: PracticeTool): string[] {
  const cards = (total: number) => `${total} ${total === 1 ? "card" : "cards"}`;
  const pairs = (total: number) => `${total} ${total === 1 ? "pair" : "pairs"}`;
  const head = `${PRACTICE_KIND_NAMES[tool.kind]}, "${tool.title}". ${tool.prompt}`;
  const shown = `The page already says, with the practice: ${tool.setup}`;
  switch (tool.kind) {
    case "flip":
      return [head, shown, `This practice has ${cards(tool.cards.length)}:`, ...tool.cards.map((card) => `${card.front} = ${card.back}`)];
    case "match":
      return [head, shown, `This practice has ${pairs(tool.pairs.length)}:`, ...tool.pairs.map((pair) => `${pair.left} = ${pair.right}`)];
    case "sort":
      return [
        head,
        shown,
        ...tool.buckets.map((bucket, index) => {
          const placed = tool.cards.filter((card) => card.bucket === index);
          return `${bucket} (${cards(placed.length)}): ${placed.map((card) => card.label).join("; ")}`;
        }),
      ];
    case "rank": {
      const ordered = [...tool.items].sort((a, b) => (tool.order === "highest_first" ? b.value - a.value : a.value - b.value));
      return [head, shown, `In order (${cards(ordered.length)}): ${ordered.map((item) => `${item.label} (${item.shown})`).join("; ")}`];
    }
    case "spot": {
      const right = tool.cards.filter((card) => card.hit);
      const wrong = tool.cards.filter((card) => !card.hit);
      return [
        head,
        shown,
        `Right (${cards(right.length)}): ${right.map((card) => card.label).join("; ")}`,
        `Not right (${cards(wrong.length)}): ${wrong.map((card) => card.label).join("; ")}`,
      ];
    }
    case "compare":
      return [head, shown, `${tool.left} and ${tool.right}`, ...tool.rows.map((row) => `${row.label}: ${row.left} and ${row.right}`)];
    case "build":
      return [head, shown, `${tool.subject}: ${tool.slots.map((slot) => `${slot.label} = ${slot.options[slot.answer] ?? ""}`).join("; ")}`];
    case "call":
      return [head, shown, `Guest: ${tool.guest}`, `Right answer: ${tool.options.find((option) => option.right)?.text ?? ""}`];
  }
}

/**
 * The counts the writer may use, worked out here so the AI never counts
 * (decision 94): the items in the lesson, how many share each kind, grape,
 * country, spirit, and serve, the wineries that appear more than once, and
 * how many carry the star (*). An item is counted once under a value.
 */
function countLines(rows: readonly Pick<RowLayout, "groups" | "consumerAdvisory">[]): string[] {
  const lines = [`- Items in this lesson: ${rows.length}`];
  for (const count of COUNTS) {
    // Spellings that differ only by capitals or accents are one value, shown as first met.
    const totals = new Map<string, { value: string; total: number }>();
    let shared = false;
    for (const row of rows) {
      const values = new Map(row.groups.filter((group) => group.by === count.by).map((group) => [folded(group.value), tidy(group.value)]));
      shared = shared || values.size > 1;
      for (const [key, value] of values) {
        const entry = totals.get(key) ?? { value, total: 0 };
        entry.total += 1;
        totals.set(key, entry);
      }
    }
    const entries = [...totals.values()].filter((entry) => count.by !== "winery" || entry.total > 1);
    if (entries.length === 0) {
      continue;
    }
    const each = entries.map((entry) => `${entry.value} (${entry.total})`).join("; ");
    const inAll = count.by !== "winery" && entries.length > 1 ? `. ${entries.length} ${count.many} in all` : "";
    const both = shared ? ". An item with more than one of these is counted under each" : "";
    lines.push(`- ${count.label}: ${each}${inAll}${both}`);
  }
  const starred = rows.filter((row) => row.consumerAdvisory).length;
  if (starred > 0) {
    lines.push(`- Marked with the star (*): ${starred} of ${rows.length}`);
  }
  return lines;
}

/* The briefs */

/** The house words printed on this lesson's own items, as lines for a brief. Empty when the lesson has none. */
function houseWordLines(layout: Pick<LessonLayout, "menu" | "parts">, houseWords: readonly HouseWord[]): string[] {
  const taught = new Set(layout.parts.flatMap((part) => part.rows.map((row) => row.itemId)));
  const termIds = new Set(allItems(layout.menu).flatMap((item) => (taught.has(item.itemId) ? item.termIds : [])));
  const words = houseWords.filter((word) => word.menuId === layout.menu.menuId && termIds.has(word.termId));
  const answered = words.filter((word) => word.answer !== null);
  const open = words.filter((word) => word.answer === null);
  const lines: string[] = [];
  if (answered.length > 0) {
    lines.push("", "HOUSE WORDS, with the manager's answer. Teach each one from its answer:");
    answered.forEach((word) => lines.push(`- ${tidy(word.text)}: ${tidy(word.answer ?? "")}`));
  }
  if (open.length > 0) {
    lines.push("", "HOUSE WORDS WITH NO ANSWER YET. Use the name as printed. Do not answer the open question, and do not guess:");
    open.forEach((word) => lines.push(`- ${tidy(word.text)}. Open question: ${tidy(word.question)}`));
  }
  return lines;
}

/** One item the way a brief gives it: its number and name, what the menu prints, its price, and its facts. */
function itemLines(row: Pick<RowLayout, "number" | "name" | "printed" | "price" | "facts">): string[] {
  const lines = [`[${row.number}] ${row.name}`];
  if (row.printed.name !== row.name) {
    lines.push(`    Menu line, as printed: ${tidy(row.printed.name)}`);
  }
  if (row.printed.description.length > 0) {
    lines.push(`    Printed under it: ${tidy(row.printed.description)}`);
  }
  lines.push(`    Price: ${row.price.length > 0 ? row.price : "none printed"}`);
  row.facts.forEach((fact) => lines.push(`    ${fact}`));
  return lines;
}

/**
 * Everything the card writer is given for one lesson (decision 102): the
 * items, part by part, and the house words. It is sent as data, apart from
 * the instructions, and holds only what the reader recorded and what code
 * worked out from it. No writer ever sees the uploaded file (decision 10).
 */
export function cardBrief(layout: LessonLayout, houseWords: readonly HouseWord[]): string {
  const rows = layout.parts.flatMap((part) => part.rows);
  const lines = [
    "ITEM CARDS",
    `Menu: ${MENU_TYPE_LABELS[layout.menu.menuType]}`,
    `Track: ${layout.track}`,
    `Cards to write: ${rows.length}, one for each numbered item.`,
  ];
  for (const part of layout.parts) {
    if (part.rows.length === 0) {
      continue;
    }
    lines.push("", part.sectionName === null ? "ITEMS" : `ITEMS UNDER THE MENU HEADING, as printed: ${part.sectionName}`);
    part.rows.forEach((row) => lines.push(...itemLines(row)));
  }
  lines.push(...houseWordLines(layout, houseWords));
  return lines.join("\n");
}

/**
 * Everything the story writer is given for one lesson: the parts with
 * their items, each item's finished card, the practice after each part,
 * the counts, the check, and the house words. The cards are there so the
 * story never says again what a card already says (decision 102). Sent as
 * data, like the card brief.
 */
export function storyBrief(layout: LessonLayout, houseWords: readonly HouseWord[], cards: ItemCards): string {
  const rows = layout.parts.flatMap((part) => part.rows);
  const lines = [
    "LESSON",
    `Menu: ${MENU_TYPE_LABELS[layout.menu.menuType]}`,
    `Track: ${layout.track}`,
    `Parts to write: ${layout.parts.length}. Items in the lesson: ${rows.length}.`,
    "Each item's card is already written. The page shows it under the item's name. It is given here so you never repeat it.",
  ];

  layout.parts.forEach((part, index) => {
    lines.push("", `PART ${index + 1}`);
    if (part.sectionName !== null) {
      lines.push(`Menu heading, as printed: ${part.sectionName}`);
    }
    if (part.rows.length === 0) {
      lines.push("This part has no items of its own. It leads into the practice below.");
    } else {
      lines.push(`Items in this part: ${part.rows.length}`);
    }
    for (const row of part.rows) {
      lines.push(...itemLines(row));
      const card = cards.get(row.number);
      if (card !== undefined) {
        lines.push(`    Card, what it is: ${card.whatItIs}`);
        if (card.wordsToKnow.length > 0) {
          lines.push(`    Card, the words printed with it: ${card.wordsToKnow}`);
        }
        if (card.sayIt.length > 0) {
          lines.push(`    Card, what to say: ${card.sayIt}`);
        }
      }
    }
    if (part.tool !== null) {
      const [head, ...details] = toolBrief(part.tool);
      lines.push(`Practice after this part: ${head ?? ""}`, ...details.map((detail) => `    ${tidy(detail)}`));
    }
  });

  lines.push("", "COUNTS, worked out by the application. To say how many, use a number this brief gives. Never count anything yourself:");
  lines.push(...countLines(rows));

  lines.push("", "CHECK AT THE END. The lesson must teach the answer to each question:");
  for (const question of layout.check) {
    lines.push(`- ${tidy(question.prompt)} Answer: ${tidy(question.options[question.answer] ?? "")}`);
  }

  lines.push(...houseWordLines(layout, houseWords));
  return lines.join("\n");
}

/**
 * What the writers were told about a finished lesson, as lines for the
 * checker's brief (check.ts): each part's menu heading and items, with what
 * the menu prints and the facts the application recorded, the practice the
 * page shows after a part, the counts, and the house words. The same words
 * the briefs above use, so the checker holds the writing against exactly
 * what the writers were given, and code still does the counting
 * (decision 94).
 *
 * "menu" is the menu the lesson was written from. An item that is no
 * longer on it is listed from its row alone, with no facts.
 */
export function factsBehind(menu: Menu, lesson: Lesson, houseWords: readonly HouseWord[]): string[] {
  const items = new Map(allItems(menu).map((item) => [item.itemId, item]));
  const views = new Map(menuViews(menu).flatMap((entry) => entry.views.map((view) => [view.item.itemId, view] as const)));
  const headings = new Map(menu.sections.map((section) => [section.sectionId, tidy(section.name)]));

  let rowNumber = 0;
  const parts: PartLayout[] = lesson.parts.map((part) => ({
    partId: part.partId,
    sectionName: headings.get(part.rows[0]?.sectionId ?? "") ?? null,
    rows: part.rows.map((row): RowLayout => {
      rowNumber += 1;
      const item = items.get(row.itemId);
      return {
        number: rowNumber,
        menuId: row.menuId,
        sectionId: row.sectionId,
        itemId: row.itemId,
        track: row.track,
        name: row.name,
        price: row.price,
        printed: row.printed,
        allergens: row.allergens,
        consumerAdvisory: row.consumerAdvisory,
        ...(item === undefined ? { facts: [], groups: [] } : factsOf(item, views.get(row.itemId) ?? null)),
      };
    }),
    tool: part.tool,
  }));
  const rows = parts.flatMap((part) => part.rows);

  const lines = [`Menu: ${MENU_TYPE_LABELS[menu.menuType]}`, `Track: ${lesson.track}`, `Parts: ${parts.length}. Items in the lesson: ${rows.length}.`];
  parts.forEach((part, index) => {
    lines.push("", `PART ${index + 1}`);
    if (part.sectionName !== null) {
      lines.push(`Menu heading, as printed: ${part.sectionName}`);
    }
    lines.push(part.rows.length === 0 ? "This part has no items of its own." : `Items in this part: ${part.rows.length}`);
    part.rows.forEach((row) => lines.push(...itemLines(row)));
    if (part.tool !== null) {
      const [head, ...details] = toolBrief(part.tool);
      lines.push(`Practice the page shows after this part: ${head ?? ""}`, ...details.map((detail) => `    ${tidy(detail)}`));
    }
  });
  lines.push("", "COUNTS, worked out by the application:", ...countLines(rows));
  lines.push(...houseWordLines({ menu, parts }, houseWords));
  return lines;
}

/**
 * Every item on a menu as the writers know it, as lines for the checker's
 * sheet on the synopsis (check.ts): each menu heading, then each item under
 * its teaching name (decision 73), with the menu line as printed, its
 * price, and the facts the application recorded. The synopsis is written
 * from these facts, so it is checked against them, and not against the
 * printed line alone: a wine the menu prints as a "Cabernet-Blend" is
 * taught as Cabernet Sauvignon (decision 71).
 */
export function menuFacts(menu: Menu): string[] {
  const wineNames = uniqueWineNames(allItems(menu));
  const views = new Map(menuViews(menu).flatMap((entry) => entry.views.map((view) => [view.item.itemId, view] as const)));
  const lines = [`MENU: ${MENU_TYPE_LABELS[menu.menuType]}`];
  let number = 0;
  for (const section of menu.sections) {
    lines.push(`Menu heading, as printed: ${tidy(section.name)}`);
    for (const item of section.items) {
      number += 1;
      const amount = item.price.amount;
      lines.push(
        ...itemLines({
          number,
          name: tidy(wineNames.get(item.itemId) ?? item.name),
          price: amount === null ? tidy(item.price.printed) : shownPrice(amount, item.price.currency),
          printed: { name: item.name, description: item.description, price: item.price.printed },
          facts: factsOf(item, views.get(item.itemId) ?? null).facts,
        }),
      );
    }
  }
  return lines;
}

/* What the writers return, and the checks on it */

/** The one entry for each number, or the reason there is not exactly one. */
function byNumber<T>(entries: readonly T[], numberOf: (entry: T) => number, total: number, noun: string, problems: string[]): Map<number, T> {
  const found = new Map<number, T>();
  const repeated = new Set<number>();
  for (const entry of entries) {
    const number = numberOf(entry);
    if (!Number.isInteger(number) || number < 1 || number > total) {
      problems.push(`There is no ${noun} ${number}. Use the numbers 1 to ${total}.`);
    } else if (found.has(number)) {
      repeated.add(number);
    } else {
      found.set(number, entry);
    }
  }
  repeated.forEach((number) => problems.push(`${noun} ${number} is written twice. Write each one once.`));
  for (let number = 1; number <= total; number += 1) {
    if (!found.has(number)) {
      problems.push(`${noun} ${number} is missing. Write every one.`);
    }
  }
  return found;
}

/** "The card for item 4 opens" or "The cards for items 1, 2, and 5 open". */
function cardsNamed(numbers: readonly number[], one: string, many: string): string {
  const inOrder = [...numbers].sort((a, b) => a - b);
  return inOrder.length === 1 ? `The card for item ${inOrder[0] ?? 0} ${one}` : `The cards for items ${listed(inOrder.map(String))} ${many}`;
}

/** The item names the writers were given: the items in the lesson, and the items named on its practice cards. */
function namesGiven(layout: LessonLayout): string[] {
  const onCards = (tool: PracticeTool): string[] => {
    switch (tool.kind) {
      case "flip":
        return tool.cards.map((card) => card.front);
      case "match":
        return tool.pairs.map((pair) => pair.left);
      case "sort":
      case "spot":
        return tool.cards.map((card) => card.label);
      case "rank":
        return tool.items.map((item) => item.label);
      case "compare":
        return [tool.left, tool.right];
      case "build":
        return [tool.subject];
      case "call":
        return tool.options.map((option) => option.text);
    }
  };
  return layout.parts.flatMap((part) => [...part.rows.map((row) => row.name), ...(part.tool === null ? [] : onCards(part.tool))]);
}

/**
 * Sorts what the plain standard and the length rules find into stop
 * problems and style misses (decision 95). Shared by the card check and
 * the story check, so one rule reads the same in both.
 */
function problemSorter(layout: LessonLayout) {
  const stops: string[] = [];
  const styles: string[] = [];
  const rules = { allowedPrices: layout.prices, names: nameFinder(namesGiven(layout)) };
  return {
    stops,
    styles,
    rules,
    plain(text: string, where: string): void {
      for (const problem of plainProblems(text, where, rules)) {
        (problem.kind === "stop" ? stops : styles).push(problem.text);
      }
    },
    /** Past the writer's target is a style miss. Past what program.ts will hold is a stop problem. */
    tooLong(text: string, where: string, target: number, most: number): void {
      if (text.length > most) {
        stops.push(`${where} is ${text.length} characters. Keep it to ${target}.`);
      } else if (text.length > target) {
        styles.push(`${where} is ${text.length} characters. Keep it to ${target}.`);
      }
    },
  };
}

/* The item cards */

/** The card writer's answer shape, as sent to OpenAI: every field required, no limits. */
export const CardWritingSchema = z.object({
  cards: z.array(z.object({ item: z.number(), whatItIs: z.string(), wordsToKnow: z.string(), sayIt: z.string() })),
});

export type CardWriting = z.infer<typeof CardWritingSchema>;

/** The card under one menu item (decision 102), as program.ts stores it on the item's row. */
export type ItemCard = {
  /** What the item is. Stored as the row's plain line. */
  readonly whatItIs: string;
  /** The words printed with the item, explained. Empty when none needs it. */
  readonly wordsToKnow: string;
  /** One thing to say to a guest, without quotation marks. Empty when the writer did not know the item. */
  readonly sayIt: string;
};

/** Every item's card, under the number the brief gives the item. */
export type ItemCards = ReadonlyMap<number, ItemCard>;

/** Cards that are true, safe, and complete but miss a style rule, with each miss as a note for the Admin (decision 95). */
export type KeptCards = { readonly cards: ItemCards; readonly notes: readonly string[] };

/** What the card check found. It reads the way WritingCheck does, below. */
export type CardCheck =
  | { readonly ok: true; readonly value: ItemCards }
  | { readonly ok: false; readonly problems: string[]; readonly kept: KeptCards | null };

/** Words meant to be spoken arrive without quotation marks, because the screen adds them. Any the writer wrapped around the line are removed. */
function unquoted(text: string): string {
  return tidy(tidy(text).replace(QUOTES_AT_START, "").replace(QUOTES_AT_END, ""));
}

/**
 * Checks what the card writer returned (decision 102).
 *
 * - Stop problems: an item with no card or two, a card that does not say
 *   what the item is, a price the menu does not print, an allergen claim,
 *   an address, or text past what program.ts will hold. Cards with one are
 *   never kept.
 * - Style misses: a long sentence or a long line, a dash, a card that
 *   opens with the item's name, and a card that gives a price. The row
 *   already shows the name and the price (decision 94).
 *
 * The note on the printed words and the line to say may be empty. The
 * writer is told to leave one empty rather than guess.
 */
export function checkCardWriting(layout: LessonLayout, answer: CardWriting): CardCheck {
  const { stops, styles, plain, tooLong } = problemSorter(layout);
  const rows = layout.parts.flatMap((part) => part.rows);
  const written = byNumber(answer.cards, (entry) => entry.item, rows.length, "Item", stops);
  const names = new Map(rows.map((row) => [row.number, folded(row.name)]));
  const cards = new Map<number, ItemCard>();
  const opensWithName: number[] = [];
  const givesPrice: number[] = [];

  for (const [number, entry] of written) {
    const card: ItemCard = { whatItIs: tidy(entry.whatItIs), wordsToKnow: tidy(entry.wordsToKnow), sayIt: unquoted(entry.sayIt) };
    cards.set(number, card);

    plain(card.whatItIs, `Item ${number}, what it is`);
    tooLong(card.whatItIs, `Item ${number}, what it is`, WHAT_IT_IS_TARGET, ROW_PLAIN_LINE_MAX);
    if (card.wordsToKnow.length > 0) {
      plain(card.wordsToKnow, `Item ${number}, words to know`);
      tooLong(card.wordsToKnow, `Item ${number}, words to know`, WORDS_TO_KNOW_TARGET, ROW_WORDS_TO_KNOW_MAX);
    }
    if (card.sayIt.length > 0) {
      plain(card.sayIt, `Item ${number}, what to say`);
      tooLong(card.sayIt, `Item ${number}, what to say`, SAY_IT_TARGET, ROW_SAY_IT_MAX);
    }

    const name = names.get(number) ?? "";
    if (name.length > 0 && folded(card.whatItIs).startsWith(name)) {
      opensWithName.push(number);
    }
    if ([card.whatItIs, card.wordsToKnow, card.sayIt].some((text) => pricesIn(text).length > 0)) {
      givesPrice.push(number);
    }
  }
  // One miss for each rule, naming every card that breaks it and listed first, so a lesson with many items still fits one corrected attempt.
  const cardRules: string[] = [];
  if (opensWithName.length > 0) {
    cardRules.push(`${cardsNamed(opensWithName, "opens", "open")} with the item's name. The row already shows the name. Start with what the item is.`);
  }
  if (givesPrice.length > 0) {
    cardRules.push(`${cardsNamed(givesPrice, "gives", "give")} a price. The row already shows the price. Leave it out of the card.`);
  }
  styles.unshift(...cardRules);

  if (stops.length > 0) {
    return { ok: false, problems: [...stops, ...styles].slice(0, MAX_PROBLEMS), kept: null };
  }
  if (styles.length > 0) {
    return { ok: false, problems: styles.slice(0, MAX_PROBLEMS), kept: { cards, notes: styles } };
  }
  return { ok: true, value: cards };
}

/* The story */

/** The story writer's answer shape, as sent to OpenAI: every field required, no limits. */
export const LessonWritingSchema = z.object({
  title: z.string(),
  startHere: z.array(z.string()),
  parts: z.array(z.object({ part: z.number(), heading: z.string(), paragraphs: z.array(z.string()) })),
});

export type LessonWriting = z.infer<typeof LessonWritingSchema>;

/**
 * A lesson whose writing is true, safe, and complete but misses a style
 * rule, with each miss as a note for the Admin (decision 95).
 */
export type KeptLesson = { readonly lesson: Lesson; readonly notes: readonly string[] };

/**
 * What the check found. "ok" means nothing at all was wrong. Otherwise the
 * problems go back to the writer, and "kept" holds the lesson when every
 * problem was a style miss, so the caller can keep it if the corrected
 * attempt does no better. "kept" is null when anything was a stop problem.
 */
export type WritingCheck =
  | { readonly ok: true; readonly value: Lesson }
  | { readonly ok: false; readonly problems: string[]; readonly kept: KeptLesson | null };

/**
 * Checks what the story writer returned and puts the lesson together from
 * it, the layout, and the item cards that were already checked.
 *
 * Two kinds of problem (decision 95, and the top of plain.ts):
 * - Stop problems are about truth, safety, and the lesson being whole: a
 *   price the brief does not give, an allergen claim, an address, a part
 *   missing or written twice, text past what program.ts will hold. A
 *   lesson with one is never kept.
 * - Style misses are about how it reads: a long sentence, a long
 *   paragraph, a long title, too many paragraphs in a part, a dash, and
 *   more priced sentences than the items of a part (decisions 94 and
 *   101). The lesson is still put together and handed back as "kept",
 *   with each miss as a note.
 *
 * Every problem goes back to the writer for one corrected attempt, stop
 * problems first.
 */
export function checkLessonWriting(layout: LessonLayout, cards: ItemCards, answer: LessonWriting): WritingCheck {
  const { stops, styles, rules, plain, tooLong } = problemSorter(layout);
  const tooManySentences = (paragraph: string, where: string) => {
    const total = countedSentences(paragraph, rules.names).length;
    if (paragraph.length > LESSON_PARAGRAPH_MAX) {
      stops.push(`${where} is ${paragraph.length} characters. Keep a paragraph to ${PARAGRAPH_SENTENCES_TARGET} sentences.`);
    } else if (total > PARAGRAPH_SENTENCES_TARGET) {
      styles.push(`${where} has ${total} sentences. Keep a paragraph to ${PARAGRAPH_SENTENCES_TARGET}, and start a new paragraph for the rest.`);
    }
  };

  const title = tidy(answer.title);
  plain(title, "The title");
  tooLong(title, "The title", TITLE_CHARACTERS_TARGET, LESSON_TITLE_MAX);

  const startHere = answer.startHere.map(tidy);
  if (startHere.length !== START_HERE_PARAGRAPHS) {
    stops.push(`"Start here" has ${startHere.length} paragraphs. Write exactly ${START_HERE_PARAGRAPHS}.`);
  }
  startHere.forEach((paragraph, index) => {
    const where = `"Start here", paragraph ${index + 1}`;
    plain(paragraph, where);
    tooManySentences(paragraph, where);
  });

  const written = byNumber(answer.parts, (entry) => entry.part, layout.parts.length, "Part", stops);
  for (const [number, entry] of written) {
    const heading = tidy(entry.heading);
    plain(heading, `Part ${number}, heading`);
    tooLong(heading, `Part ${number}, heading`, TITLE_CHARACTERS_TARGET, LESSON_TITLE_MAX);
    if (entry.paragraphs.length < 1 || entry.paragraphs.length > PART_PARAGRAPHS_MAX) {
      stops.push(`Part ${number} has ${entry.paragraphs.length} paragraphs. Write 1 to ${PART_PARAGRAPHS_MAX}.`);
    } else if (entry.paragraphs.length > PART_PARAGRAPHS_TARGET) {
      const found = `Part ${number} has ${entry.paragraphs.length} paragraphs. Keep a part to ${PART_PARAGRAPHS_TARGET}`;
      styles.push(`${found}: up to ${PART_PARAGRAPHS_TARGET - 1} that teach, then the one that starts "With a guest,". The cards under the items hold the rest.`);
    }
    entry.paragraphs.map(tidy).forEach((paragraph, index) => {
      const where = `Part ${number}, paragraph ${index + 1}`;
      plain(paragraph, where);
      tooManySentences(paragraph, where);
    });
    const sentences = entry.paragraphs.flatMap((paragraph) => countedSentences(paragraph, rules.names));
    const priced = sentences.filter((sentence) => pricesIn(sentence.text).length > 0).length;
    const pricedMost = (layout.parts[number - 1]?.rows.length ?? 0) + PART_PRICE_SENTENCES_SPARE;
    if (priced > pricedMost) {
      const found = `Part ${number} gives a price in ${priced} sentences, which reads like a price list. Each row already shows its price.`;
      styles.push(`${found} Give a price only inside a sentence that says something else about the item, in at most ${pricedMost} sentences here.`);
    }
  }

  // The cards were checked on their own. A card missing here is a fault in the caller, never in the story.
  const missing = layout.parts.flatMap((part) => part.rows).filter((row) => cards.get(row.number) === undefined);
  if (missing.length > 0) {
    stops.push(`No card was written for ${missing.length === 1 ? "item" : "items"} ${listed(missing.map((row) => String(row.number)))}.`);
  }

  if (stops.length > 0) {
    return { ok: false, problems: [...stops, ...styles].slice(0, MAX_PROBLEMS), kept: null };
  }

  const lesson = LessonSchema.safeParse({
    lessonId: layout.lessonId,
    track: layout.track,
    title,
    startHere,
    parts: layout.parts.map((part, index) => {
      const entry = written.get(index + 1);
      // A part's trail: the items it teaches, or for a part that holds only a tool, the items that tool was built from.
      const ownItems = part.rows.map((row) => ({ kind: "menu_item" as const, id: row.itemId, menuId: row.menuId }));
      const sources = ownItems.length > 0 ? ownItems : (part.tool?.sources ?? []);
      return {
        partId: part.partId,
        heading: tidy(entry?.heading ?? ""),
        paragraphs: (entry?.paragraphs ?? []).map(tidy),
        rows: part.rows.map((row) => {
          const card = cards.get(row.number);
          return {
            menuId: row.menuId,
            sectionId: row.sectionId,
            itemId: row.itemId,
            track: row.track,
            name: row.name,
            plainLine: card?.whatItIs ?? "",
            wordsToKnow: card?.wordsToKnow ?? "",
            sayIt: card?.sayIt ?? "",
            price: row.price,
            printed: row.printed,
            allergens: row.allergens,
            consumerAdvisory: row.consumerAdvisory,
          };
        }),
        tool: part.tool,
        sources: sources.slice(0, PART_SOURCES_MAX),
      };
    }),
    check: layout.check,
    quizId: layout.quizId,
  });
  if (!lesson.success) {
    // No stop problem in the writing, so what is left is the layout itself breaking a rule: a fault in this code or a menu it did not expect.
    const issues = lesson.error.issues.slice(0, MAX_PROBLEMS).map((issue) => `${issue.path.map(String).join(".") || "lesson"}: ${issue.message}`);
    return { ok: false, problems: issues, kept: null };
  }
  if (styles.length > 0) {
    return { ok: false, problems: styles.slice(0, MAX_PROBLEMS), kept: { lesson: lesson.data, notes: styles } };
  }
  return { ok: true, value: lesson.data };
}

/** The quiz that goes with a lesson, checked against its shape. */
export function quizFor(layout: LessonLayout): Quiz {
  return QuizSchema.parse({ quizId: layout.quizId, lessonId: layout.lessonId, track: layout.track, questions: layout.quiz });
}
