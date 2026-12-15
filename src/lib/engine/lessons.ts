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
 * 4. Writes the brief the lesson writer works from, and checks what comes
 *    back against the plain standard (plain.ts) and the program's shape
 *    (program.ts) before a lesson exists.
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
 * Menu text is untrusted input. Nothing here runs or obeys it: text is
 * only compared, counted, and copied as text. The brief hands it to the
 * writer as data, under instructions that say so (build-course.md).
 *
 * Like the rest of the engine, this file never touches storage and uses no
 * AI. The AI requests are made in write-lessons.ts.
 */

import { z } from "zod";

import { buildPractice } from "@/lib/engine/build-practice";
import { hash32, type ItemView, listed, menuViews, SERVE_LABELS, shownPrice, spiritsPhrase } from "@/lib/engine/menu-facts";
import { numbersIn, plainProblems, tidy } from "@/lib/engine/plain";
import { buildQuestions, pickQuiz } from "@/lib/engine/quiz-templates";
import type { Allergen, SourceRef, Track } from "@/lib/schemas/common";
import { allItems, type Menu, type MenuItem, type MenuType, uniqueWineNames, type WineColor } from "@/lib/schemas/menu";
import { PRACTICE_KIND_NAMES, type PracticeTool } from "@/lib/schemas/practice";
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
  ROW_PLAIN_LINE_MAX,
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

const TRACKS: readonly Track[] = ["food", "beverage"];

const MENU_TYPE_LABELS: Readonly<Record<MenuType, string>> = {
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

/** One menu item as its lesson will show it, with everything but the plain line, which the writer supplies. */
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

/** What the writer is told about one item: only facts that may be taught (menu-facts.ts). */
function factsOf(item: MenuItem, view: ItemView | null): string[] {
  const facts: string[] = [];
  const wine = view?.wine ?? null;
  if (wine !== null) {
    if (wine.color !== null) {
      facts.push(`Kind: ${WINE_KINDS[wine.color.value]}${known(wine.color.source)}`);
    }
    if (wine.grapes.length > 0) {
      const anyKnown = wine.grapes.some((grape) => grape.source === "known");
      const label = wine.grapes.length === 1 ? "Grape" : "Grapes";
      facts.push(`${label}: ${listed(wine.grapes.map((grape) => grape.value))}${known(anyKnown ? "known" : "printed")}`);
    }
    if (wine.producer !== null) {
      facts.push(`Winery: ${wine.producer}`);
    }
    if (wine.place !== null) {
      facts.push(`Place: ${wine.place.value}${known(wine.place.source)}`);
    }
    if (wine.country !== null) {
      facts.push(`Country: ${wine.country.value}${known(wine.country.source)}`);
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
    }
    if (drink.serve !== null) {
      facts.push(`Served: ${SERVE_LABELS[drink.serve.style]}${known(drink.serve.source)}`);
    }
  }
  if (item.consumerAdvisory) {
    facts.push("The menu marks it with the star (*): raw or undercooked");
  }
  return facts;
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
            facts: factsOf(item, views.get(item.itemId) ?? null),
          };
        }),
        tool: tools[0] ?? null,
      });
      tools.slice(1).filter((tool) => keptExtras.has(tool)).forEach(addToolPart);
    });
    closing.filter((tool) => keptExtras.has(tool)).forEach(addToolPart);

    // Every price the menu prints for these items, their sections included ("3 EACH, OR 3 FOR 7").
    const prices = new Set<number>();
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

/** What a tool practices, in a line or two, so the writing can teach it first. */
function toolBrief(tool: PracticeTool): string[] {
  const head = `${PRACTICE_KIND_NAMES[tool.kind]}, "${tool.title}". ${tool.prompt}`;
  switch (tool.kind) {
    case "flip":
      return [head, ...tool.cards.map((card) => `${card.front} = ${card.back}`)];
    case "match":
      return [head, ...tool.pairs.map((pair) => `${pair.left} = ${pair.right}`)];
    case "sort":
      return [
        head,
        ...tool.buckets.map(
          (bucket, index) =>
            `${bucket}: ${tool.cards
              .filter((card) => card.bucket === index)
              .map((card) => card.label)
              .join("; ")}`,
        ),
      ];
    case "rank": {
      const ordered = [...tool.items].sort((a, b) => (tool.order === "highest_first" ? b.value - a.value : a.value - b.value));
      return [head, `In order: ${ordered.map((item) => `${item.label} (${item.shown})`).join("; ")}`];
    }
    case "spot":
      return [
        head,
        `Right: ${tool.cards
          .filter((card) => card.hit)
          .map((card) => card.label)
          .join("; ")}`,
        `Not right: ${tool.cards
          .filter((card) => !card.hit)
          .map((card) => card.label)
          .join("; ")}`,
      ];
    case "compare":
      return [head, `${tool.left} and ${tool.right}`, ...tool.rows.map((row) => `${row.label}: ${row.left} and ${row.right}`)];
    case "build":
      return [head, `${tool.subject}: ${tool.slots.map((slot) => `${slot.label} = ${slot.options[slot.answer] ?? ""}`).join("; ")}`];
    case "call":
      return [head, `Guest: ${tool.guest}`, `Right answer: ${tool.options.find((option) => option.right)?.text ?? ""}`];
  }
}

/**
 * Everything the lesson writer is given for one lesson. It is sent as data,
 * apart from the instructions, and holds only what the reader recorded and
 * what code worked out from it. The writer never sees the uploaded file
 * (decision 10).
 */
export function writerBrief(layout: LessonLayout, houseWords: readonly HouseWord[]): string {
  const rows = layout.parts.flatMap((part) => part.rows);
  const lines = [
    "LESSON",
    `Menu: ${MENU_TYPE_LABELS[layout.menu.menuType]}`,
    `Track: ${layout.track}`,
    `Parts to write: ${layout.parts.length}. Items to write a line for: ${rows.length}.`,
  ];

  layout.parts.forEach((part, index) => {
    lines.push("", `PART ${index + 1}`);
    if (part.sectionName !== null) {
      lines.push(`Menu heading, as printed: ${part.sectionName}`);
    }
    if (part.rows.length === 0) {
      lines.push("This part has no items of its own. It leads into the practice below.");
    }
    for (const row of part.rows) {
      lines.push(`[${row.number}] ${row.name}`);
      if (row.printed.name !== row.name) {
        lines.push(`    Menu line, as printed: ${tidy(row.printed.name)}`);
      }
      if (row.printed.description.length > 0) {
        lines.push(`    Printed under it: ${tidy(row.printed.description)}`);
      }
      lines.push(`    Price: ${row.price.length > 0 ? row.price : "none printed"}`);
      row.facts.forEach((fact) => lines.push(`    ${fact}`));
    }
    if (part.tool !== null) {
      const [head, ...details] = toolBrief(part.tool);
      lines.push(`Practice after this part: ${head ?? ""}`, ...details.map((detail) => `    ${tidy(detail)}`));
    }
  });

  lines.push("", "CHECK AT THE END. The lesson must teach the answer to each question:");
  for (const question of layout.check) {
    lines.push(`- ${tidy(question.prompt)} Answer: ${tidy(question.options[question.answer] ?? "")}`);
  }

  // Only the house words printed on this lesson's own items.
  const taught = new Set(rows.map((row) => row.itemId));
  const termIds = new Set(allItems(layout.menu).flatMap((item) => (taught.has(item.itemId) ? item.termIds : [])));
  const words = houseWords.filter((word) => word.menuId === layout.menu.menuId && termIds.has(word.termId));
  const answered = words.filter((word) => word.answer !== null);
  const open = words.filter((word) => word.answer === null);
  if (answered.length > 0) {
    lines.push("", "HOUSE WORDS, with the manager's answer. Teach each one from its answer:");
    answered.forEach((word) => lines.push(`- ${tidy(word.text)}: ${tidy(word.answer ?? "")}`));
  }
  if (open.length > 0) {
    lines.push("", "HOUSE WORDS WITH NO ANSWER YET. Use the name as printed. Do not answer the open question, and do not guess:");
    open.forEach((word) => lines.push(`- ${tidy(word.text)}. Open question: ${tidy(word.question)}`));
  }
  return lines.join("\n");
}

/* What the lesson writer returns */

/** The answer shape sent to OpenAI: every field required, no limits. */
export const LessonWritingSchema = z.object({
  title: z.string(),
  startHere: z.array(z.string()),
  parts: z.array(z.object({ part: z.number(), heading: z.string(), paragraphs: z.array(z.string()) })),
  lines: z.array(z.object({ item: z.number(), line: z.string() })),
});

export type LessonWriting = z.infer<typeof LessonWritingSchema>;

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

function tooLong(text: string, max: number, where: string, problems: string[]): void {
  if (text.length > max) {
    problems.push(`${where} is ${text.length} characters. Keep it to ${max}.`);
  }
}

/**
 * Checks what the lesson writer returned and, when it passes, puts the
 * lesson together. Every piece of writing meets the plain standard
 * (plain.ts), every part and every item is covered once, and the finished
 * lesson meets every rule in program.ts. Problems go back to the writer for
 * one corrected attempt.
 */
export function checkLessonWriting(
  layout: LessonLayout,
  answer: LessonWriting,
): { ok: true; value: Lesson } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const rules = { allowedPrices: layout.prices };
  const rows = layout.parts.flatMap((part) => part.rows);

  const title = tidy(answer.title);
  problems.push(...plainProblems(title, "The title", rules));
  tooLong(title, LESSON_TITLE_MAX, "The title", problems);

  const startHere = answer.startHere.map(tidy);
  if (startHere.length !== START_HERE_PARAGRAPHS) {
    problems.push(`"Start here" has ${startHere.length} paragraphs. Write exactly ${START_HERE_PARAGRAPHS}.`);
  }
  startHere.forEach((paragraph, index) => {
    const where = `"Start here", paragraph ${index + 1}`;
    problems.push(...plainProblems(paragraph, where, rules));
    tooLong(paragraph, LESSON_PARAGRAPH_MAX, where, problems);
  });

  const written = byNumber(answer.parts, (entry) => entry.part, layout.parts.length, "Part", problems);
  for (const [number, entry] of written) {
    const heading = tidy(entry.heading);
    problems.push(...plainProblems(heading, `Part ${number}, heading`, rules));
    tooLong(heading, LESSON_TITLE_MAX, `Part ${number}, heading`, problems);
    if (entry.paragraphs.length < 1 || entry.paragraphs.length > PART_PARAGRAPHS_MAX) {
      problems.push(`Part ${number} has ${entry.paragraphs.length} paragraphs. Write 1 to ${PART_PARAGRAPHS_MAX}.`);
    }
    entry.paragraphs.map(tidy).forEach((paragraph, index) => {
      const where = `Part ${number}, paragraph ${index + 1}`;
      problems.push(...plainProblems(paragraph, where, rules));
      tooLong(paragraph, LESSON_PARAGRAPH_MAX, where, problems);
    });
  }

  const lines = byNumber(answer.lines, (entry) => entry.item, rows.length, "Item", problems);
  for (const [number, entry] of lines) {
    const line = tidy(entry.line);
    problems.push(...plainProblems(line, `The line for item ${number}`, rules));
    tooLong(line, ROW_PLAIN_LINE_MAX, `The line for item ${number}`, problems);
  }

  if (problems.length > 0) {
    return { ok: false, problems: problems.slice(0, MAX_PROBLEMS) };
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
        rows: part.rows.map((row) => ({
          menuId: row.menuId,
          sectionId: row.sectionId,
          itemId: row.itemId,
          track: row.track,
          name: row.name,
          plainLine: tidy(lines.get(row.number)?.line ?? ""),
          price: row.price,
          printed: row.printed,
          allergens: row.allergens,
          consumerAdvisory: row.consumerAdvisory,
        })),
        tool: part.tool,
        sources: sources.slice(0, PART_SOURCES_MAX),
      };
    }),
    check: layout.check,
    quizId: layout.quizId,
  });
  if (!lesson.success) {
    // The writing passed, so what is left is the layout itself breaking a rule: a fault in this code or a menu it did not expect.
    return {
      ok: false,
      problems: lesson.error.issues.slice(0, MAX_PROBLEMS).map((issue) => `${issue.path.map(String).join(".") || "lesson"}: ${issue.message}`),
    };
  }
  return { ok: true, value: lesson.data };
}

/** The quiz that goes with a lesson, checked against its shape. */
export function quizFor(layout: LessonLayout): Quiz {
  return QuizSchema.parse({ quizId: layout.quizId, lessonId: layout.lessonId, track: layout.track, questions: layout.quiz });
}