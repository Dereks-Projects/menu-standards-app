/*
 * Location: menu-standards-app/scripts/preview-lessons.ts
 *
 * The lessons preview: the lesson writer's test command. Writes real lessons (decisions 81 and
 * 93) from menus that were already read, on this computer, and makes one
 * page to read through. Nothing is saved to storage and nothing touches
 * the live site.
 *
 * Run from the top level of menu-standards-app:
 *
 *   pnpm exec tsx scripts/preview-lessons.ts
 *   pnpm exec tsx scripts/preview-lessons.ts private/results/<file>.json [more files]
 *
 * With no file named, every read saved in private/results/ by
 * scripts/read-menu.ts is found, and the newest read of each menu file is
 * used (a file is its menu type and file name, as in decision 76). Menus
 * whose file name starts with "trick" are skipped: they were made to test
 * the reader, not to teach. Name one or more result files to use exactly
 * those instead.
 *
 * This command uses OpenAI and costs money: one small request to group
 * each menu's sections, and one request for each lesson. The key comes
 * from .env.local (the local key). The cost is printed at the end.
 *
 * Two files are written to private/results/, which Git ignores, because
 * they hold client menu content:
 * - lessons-preview.html: the page. Open it by double-clicking it.
 * - lessons-preview.json: the same lessons as data, to send to Claude when
 *   something needs a closer look.
 *
 * A lesson is stopped only for a problem of truth, safety, or a missing
 * piece. A style miss, such as a long sentence, never costs a lesson: the
 * lesson is kept, and the miss is listed in the terminal and at the top of
 * that lesson on the page (decision 95).
 *
 * A second attempt costs time and money. When a lesson needed one, the
 * terminal says why its first attempt was sent back, and the data file
 * holds every reason, so a rule the writer keeps missing can be found.
 *
 * The practice tools appear on the page with their answers shown. They are
 * the same tools the practice preview lets you tap through
 * (scripts/preview-practice.ts).
 *
 * Menu text is untrusted input. It is escaped before it goes into the
 * page, and the page shows it as text only (see preview-lessons.html).
 */

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { type MenuLessons, writeLessons } from "@/lib/engine/write-lessons";
import type { AiUsage } from "@/lib/schemas/common";
import { type Menu, MenuSchema, type MenuType } from "@/lib/schemas/menu";
import { PRACTICE_KIND_NAMES } from "@/lib/schemas/practice";
import type { Lesson, Quiz } from "@/lib/schemas/program";

const RESULTS_FOLDER = path.join("private", "results");
const TEMPLATE_PATH = path.join("scripts", "preview-lessons.html");
const PAGE_NAME = "lessons-preview.html";
const DATA_NAME = "lessons-preview.json";

/** Where the lessons go in the page template. */
const DATA_MARKER = "__LESSON_DATA__";

/** Menus made to test the reader carry this at the start of their file name. */
const TEST_MENU_PREFIX = "trick";

/** How many of the reasons a lesson was sent back are printed. The data file holds them all. */
const SENT_BACK_SHOWN = 3;

/** The largest result file read. A real read is far smaller. */
const MAX_RESULT_BYTES = 5 * 1024 * 1024;

const USAGE = [
  "Usage:",
  "  pnpm exec tsx scripts/preview-lessons.ts",
  "  pnpm exec tsx scripts/preview-lessons.ts private/results/<file>.json [more files]",
].join("\n");

/** The order menus are taught in: food first, then wine, then the bar. */
const MENU_TYPE_ORDER: readonly MenuType[] = ["food", "specials", "bar", "by_the_glass", "wine_list", "cocktail", "non_alcoholic", "other"];

const MENU_TYPE_LABELS: Readonly<Record<MenuType, string>> = {
  food: "Food menu",
  cocktail: "Cocktail menu",
  by_the_glass: "Wines by the glass",
  bar: "Bar menu",
  wine_list: "Full wine list",
  non_alcoholic: "Non-alcoholic menu",
  specials: "Specials",
  other: "Other",
};

/** A saved read, as scripts/read-menu.ts writes it. Only the menu is used. */
const SavedReadSchema = z.object({ menu: MenuSchema });

class UsageError extends Error {}

/* Finding and loading reads (the same rules as scripts/preview-practice.ts) */

type LoadedRead = { readonly menu: Menu; readonly relativePath: string };

/** The path, checked to be a JSON file inside the private folder. */
function privateJsonPath(filePath: string): string {
  const absolute = path.resolve(filePath);
  const relative = path.relative(path.resolve("private"), absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new UsageError("A result file must be inside the private folder.");
  }
  if (path.extname(absolute).toLowerCase() !== ".json") {
    throw new UsageError(`Not a result file: ${filePath}. Result files end in .json.`);
  }
  return absolute;
}

/** Loads one saved read. Returns the reason instead when the file is not a usable read. */
async function loadRead(absolute: string): Promise<LoadedRead | string> {
  const relativePath = path.relative(process.cwd(), absolute).split(path.sep).join("/");
  let text: string;
  try {
    const info = await stat(absolute);
    if (!info.isFile()) {
      return "it is not a file";
    }
    if (info.size > MAX_RESULT_BYTES) {
      return "it is larger than 5 MB";
    }
    text = await readFile(absolute, "utf8");
  } catch {
    return "it could not be opened";
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return "it is not valid JSON";
  }
  const saved = SavedReadSchema.safeParse(parsed);
  if (!saved.success) {
    return "it is not a saved menu read";
  }
  return { menu: saved.data.menu, relativePath };
}

/** Every saved read in private/results, oldest name first. The files this command writes are never picked up. */
async function savedResultPaths(): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(path.resolve(RESULTS_FOLDER));
  } catch {
    throw new UsageError(
      "Could not find private/results. Run this from the top level of menu-standards-app, after reading a menu with scripts/read-menu.ts.",
    );
  }
  return names
    .filter((name) => name.toLowerCase().endsWith(".json") && name !== DATA_NAME)
    .sort()
    .map((name) => path.resolve(RESULTS_FOLDER, name));
}

/** The newest read of each menu file. A file is its menu type and file name, ignoring capital letters. */
function newestOfEachFile(reads: readonly LoadedRead[]): LoadedRead[] {
  const newest = new Map<string, LoadedRead>();
  for (const read of reads) {
    const key = `${read.menu.menuType}|${read.menu.sourceFile.fileName.toLowerCase()}`;
    const held = newest.get(key);
    if (held === undefined || read.menu.readAt > held.menu.readAt) {
      newest.set(key, read);
    }
  }
  return [...newest.values()];
}

function isTestMenu(read: LoadedRead): boolean {
  return read.menu.sourceFile.fileName.toLowerCase().startsWith(TEST_MENU_PREFIX);
}

/** Food first, then wine, then the bar. Menus of one type go by file name. */
function inTeachingOrder(reads: readonly LoadedRead[]): LoadedRead[] {
  return [...reads].sort(
    (a, b) =>
      MENU_TYPE_ORDER.indexOf(a.menu.menuType) - MENU_TYPE_ORDER.indexOf(b.menu.menuType) ||
      a.menu.sourceFile.fileName.localeCompare(b.menu.sourceFile.fileName),
  );
}

/* The page */

type PageLesson = {
  readonly lesson: Lesson;
  readonly quiz: Quiz | null;
  /** Style misses left in a lesson that was kept (decision 95). Empty for a clean lesson. */
  readonly notes: readonly string[];
  /** Why the first attempt was sent back to the writer. Empty when the lesson passed the first time. */
  readonly sentBack: readonly string[];
};

type PageMenu = {
  readonly fileName: string;
  readonly typeLabel: string;
  readonly readOn: string;
  readonly lessons: PageLesson[];
  readonly leftOut: readonly string[];
  readonly toolsLeftOut: number;
  readonly failures: MenuLessons["failures"];
};

/**
 * JSON that is safe inside a script tag. Menu text could hold "</script>"
 * or a comment opener, so the characters that could end the tag early are
 * written as escapes, which JSON reads back unchanged.
 */
function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

async function writePage(data: unknown): Promise<string> {
  let template: string;
  try {
    template = await readFile(path.resolve(TEMPLATE_PATH), "utf8");
  } catch {
    throw new UsageError(`Could not read ${TEMPLATE_PATH}. Run this from the top level of menu-standards-app.`);
  }
  if (template.split(DATA_MARKER).length !== 2) {
    throw new Error(`${TEMPLATE_PATH} must hold the marker ${DATA_MARKER} exactly once.`);
  }
  const json = safeJson(data);
  // A function, so "$" in menu text is never read as a replacement pattern.
  const page = template.replace(DATA_MARKER, () => json);
  const savedTo = path.resolve(RESULTS_FOLDER, PAGE_NAME);
  await writeFile(savedTo, page, "utf8");
  return path.relative(process.cwd(), savedTo);
}

/* The report */

/** Menu text with control characters removed, so a menu cannot send commands to the terminal. */
function printable(text: string): string {
  return text.replace(/\p{Cc}/gu, " ");
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function money(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function costOf(usage: readonly AiUsage[]): number {
  return usage.reduce((total, entry) => total + entry.costUsd, 0);
}

function report(menu: PageMenu): void {
  console.log(`\n${printable(menu.fileName)} (${menu.typeLabel.toLowerCase()}), read ${menu.readOn}`);
  console.log(`  ${plural(menu.lessons.length, "lesson", "lessons")} written`);
  menu.lessons.forEach(({ lesson, quiz, notes, sentBack }, index) => {
    const rows = lesson.parts.reduce((sum, part) => sum + part.rows.length, 0);
    const tools = lesson.parts.filter((part) => part.tool !== null).length;
    const counts = [plural(lesson.parts.length, "part", "parts"), plural(rows, "item", "items"), plural(tools, "tool", "tools")];
    console.log(`    ${index + 1}. ${printable(lesson.title)}: ${counts.join(", ")}, quiz of ${quiz?.questions.length ?? 0}`);
    if (sentBack.length > 0) {
      const more = sentBack.length > SENT_BACK_SHOWN ? `, first ${SENT_BACK_SHOWN} shown` : "";
      console.log(`       Needed a second try. Sent back for ${plural(sentBack.length, "problem", "problems")}${more}:`);
      sentBack.slice(0, SENT_BACK_SHOWN).forEach((problem) => console.log(`       - ${printable(problem)}`));
    }
    if (notes.length > 0) {
      console.log(`       Kept, with ${plural(notes.length, "style note", "style notes")}:`);
      notes.forEach((note) => console.log(`       - ${printable(note)}`));
    }
  });
  if (menu.toolsLeftOut > 0) {
    console.log(`  ${plural(menu.toolsLeftOut, "tool was", "tools were")} left out because a lesson holds 12 parts at most.`);
  }
  menu.leftOut.forEach((line) => console.log(`  Left out: ${printable(line)}`));
  if (menu.failures.length > 0) {
    console.log(`  ${plural(menu.failures.length, "lesson was", "lessons were")} not written. Send these lines to Claude:`);
    for (const failure of menu.failures) {
      const where = failure.sections.length === 0 ? "the whole menu" : failure.sections.join("; ");
      console.log(`    [${printable(where)}] ${printable(failure.reason)}`);
    }
  }
}

/* Running */

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const option = args.find((arg) => arg.startsWith("--"));
  if (option !== undefined) {
    throw new UsageError(`Unknown option "${option}".`);
  }
  try {
    process.loadEnvFile(".env.local");
  } catch {
    throw new UsageError("Could not read .env.local. Run this from the top level of menu-standards-app.");
  }

  const named = args.length > 0;
  const paths = named ? args.map(privateJsonPath) : await savedResultPaths();
  const loaded: LoadedRead[] = [];
  for (const absolute of paths) {
    const read = await loadRead(absolute);
    if (typeof read !== "string") {
      loaded.push(read);
    } else if (named) {
      throw new UsageError(`Could not use ${path.relative(process.cwd(), absolute)}: ${read}.`);
    }
  }
  const candidates = named ? loaded : newestOfEachFile(loaded);
  const skipped = named ? [] : candidates.filter(isTestMenu);
  const reads = inTeachingOrder(named ? candidates : candidates.filter((read) => !isTestMenu(read)));
  if (reads.length === 0) {
    throw new UsageError("No saved menu reads were found in private/results. Read a menu first with scripts/read-menu.ts.");
  }

  console.log(`Writing lessons for ${plural(reads.length, "menu", "menus")}. This uses OpenAI and can take several minutes.`);
  reads.forEach((read) => console.log(`  ${printable(read.menu.sourceFile.fileName)}, from ${read.relativePath}`));
  if (skipped.length > 0) {
    const names = skipped.map((read) => printable(read.menu.sourceFile.fileName)).join(", ");
    console.log(`Skipped ${plural(skipped.length, "test menu", "test menus")}: ${names}`);
  }
  console.log("");

  const started = Date.now();
  const result = await writeLessons({ menus: reads.map((read) => read.menu), onProgress: (note) => console.log(`  ${printable(note)}`) });
  const seconds = Math.round((Date.now() - started) / 1000);

  const lessonsById = new Map(result.lessons.map((lesson) => [lesson.lessonId, lesson]));
  const quizByLesson = new Map(result.quizzes.map((quiz) => [quiz.lessonId, quiz]));
  const menus: PageMenu[] = result.menus.map((entry, index) => {
    const menu = reads[index]?.menu;
    const notesByLesson = new Map(entry.styleNotes.map((kept) => [kept.lessonId, kept.notes]));
    const retriesByLesson = new Map(entry.retries.map((retry) => [retry.lessonId, retry.problems]));
    return {
      fileName: entry.fileName,
      typeLabel: menu === undefined ? "" : MENU_TYPE_LABELS[menu.menuType],
      readOn: menu === undefined ? "" : new Date(menu.readAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      lessons: entry.lessonIds.flatMap((lessonId) => {
        const lesson = lessonsById.get(lessonId);
        if (lesson === undefined) {
          return [];
        }
        return [
          {
            lesson,
            quiz: quizByLesson.get(lessonId) ?? null,
            notes: notesByLesson.get(lessonId) ?? [],
            sentBack: retriesByLesson.get(lessonId) ?? [],
          },
        ];
      }),
      leftOut: entry.leftOut,
      toolsLeftOut: entry.toolsLeftOut,
      failures: entry.failures,
    };
  });
  menus.forEach(report);

  const cost = costOf(result.usage);
  const summary = `${money(cost)} for ${plural(result.usage.length, "request", "requests")}, in ${plural(seconds, "second", "seconds")}`;
  const madeOn = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });
  const savedTo = await writePage({ madeOn, summary, kindNames: PRACTICE_KIND_NAMES, menus });
  const dataPath = path.resolve(RESULTS_FOLDER, DATA_NAME);
  await writeFile(dataPath, JSON.stringify({ madeOn, summary, menus, usage: result.usage }, null, 2), "utf8");

  const failed = menus.reduce((sum, menu) => sum + menu.failures.length, 0);
  const noted = menus.reduce((sum, menu) => sum + menu.lessons.filter((entry) => entry.notes.length > 0).length, 0);
  const written = menus.reduce((sum, menu) => sum + menu.lessons.length, 0);
  const retried = menus.reduce((sum, menu) => sum + menu.lessons.filter((entry) => entry.sentBack.length > 0).length, 0);
  console.log(`\n${plural(written, "lesson", "lessons")} written, ${noted} of them with style notes. ${failed} stopped.`);
  console.log(`${plural(retried, "lesson", "lessons")} needed a second try.`);
  console.log(`Cost: ${summary}.`);
  console.log(`Page saved to ${savedTo}`);
  console.log(`Data saved to ${path.relative(process.cwd(), dataPath)}`);
  console.log("Open the page in a browser: double-click the file, or run the line below.");
  console.log(`  Invoke-Item "${savedTo}"`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  if (error instanceof UsageError) {
    console.error(`${error.message}\n\n${USAGE}`);
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }
  process.exitCode = 1;
});