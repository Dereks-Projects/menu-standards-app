/*
 * Location: menu-standards-app/scripts/preview-practice.ts
 *
 * The practice preview. Builds the practice tools (decision 81) and the quiz
 * questions (decision 74) from menus that were already read, on this
 * computer, and writes one page to open and click through. No AI is used,
 * so a run costs nothing. Nothing is saved to storage and nothing touches
 * the live site.
 *
 * Run from the top level of menu-standards-app:
 *
 *   pnpm exec tsx scripts/preview-practice.ts
 *   pnpm exec tsx scripts/preview-practice.ts private/results/<file>.json
 *
 * With no file named, every read saved in private/results/ by
 * scripts/read-menu.ts is found, and the newest read of each menu file is
 * used (a file is its menu type and file name, as in decision 76). Name one
 * or more result files to use exactly those instead.
 *
 * The page is written to private/results/practice-preview.html. It holds
 * client menu content, so it stays in the private folder, which Git
 * ignores. Open it in a browser by double-clicking it.
 *
 * Menu text is untrusted input. It is escaped before it goes into the
 * page, and the page escapes it again before showing it (see
 * preview-practice.html).
 */

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { buildPractice, type RejectedTool } from "@/lib/engine/build-practice";
import { buildQuestions, pickQuiz, type RejectedQuestion } from "@/lib/engine/quiz-templates";
import { itemCount, type Menu, MenuSchema, type MenuType } from "@/lib/schemas/menu";
import { PRACTICE_KIND_NAMES, type PracticeKind, type PracticeTool } from "@/lib/schemas/practice";
import type { Question } from "@/lib/schemas/quiz";

const RESULTS_FOLDER = path.join("private", "results");
const TEMPLATE_PATH = path.join("scripts", "preview-practice.html");
const OUTPUT_NAME = "practice-preview.html";

/** Where the tools go in the page template. */
const DATA_MARKER = "__PRACTICE_DATA__";

/** How many questions the sample quiz on the page holds. */
const SAMPLE_QUIZ_LENGTH = 8;

/** The largest result file read. A real read is far smaller. */
const MAX_RESULT_BYTES = 5 * 1024 * 1024;

const USAGE = [
  "Usage:",
  "  pnpm exec tsx scripts/preview-practice.ts",
  "  pnpm exec tsx scripts/preview-practice.ts private/results/<file>.json [more files]",
].join("\n");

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

/* Finding and loading reads */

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

/** Every JSON file in private/results, oldest name first. */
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
    .filter((name) => name.toLowerCase().endsWith(".json"))
    .sort()
    .map((name) => path.resolve(RESULTS_FOLDER, name));
}

/** The newest read of each menu file. A file is its menu type and file name, ignoring capital letters. */
function newestOfEachFile(reads: readonly LoadedRead[]): { used: LoadedRead[]; olderTotal: number } {
  const newest = new Map<string, LoadedRead>();
  for (const read of reads) {
    const key = `${read.menu.menuType}|${read.menu.sourceFile.fileName.toLowerCase()}`;
    const held = newest.get(key);
    if (held === undefined || read.menu.readAt > held.menu.readAt) {
      newest.set(key, read);
    }
  }
  return { used: [...newest.values()], olderTotal: reads.length - newest.size };
}

/* The page */

type PageSection = { readonly name: string; readonly itemTotal: number; readonly tools: PracticeTool[] };

/** A question with the name of the part of the menu it is about, for the page to show. */
type PageQuestion = Question & { readonly sectionName: string };

type PageMenu = {
  readonly fileName: string;
  readonly typeLabel: string;
  readonly readOn: string;
  readonly itemTotal: number;
  readonly sections: PageSection[];
  readonly wholeMenu: PracticeTool[];
  readonly rejected: readonly RejectedTool[];
  readonly questions: PageQuestion[];
  /** The identifiers of the questions in the sample quiz, in order. */
  readonly sampleQuiz: string[];
  readonly rejectedQuestions: readonly RejectedQuestion[];
};

function pageMenu(
  menu: Menu,
  tools: readonly PracticeTool[],
  rejected: readonly RejectedTool[],
  questions: readonly Question[],
  rejectedQuestions: readonly RejectedQuestion[],
): PageMenu {
  const sectionNames = new Map(menu.sections.map((section) => [section.sectionId, section.name]));
  return {
    fileName: menu.sourceFile.fileName,
    typeLabel: MENU_TYPE_LABELS[menu.menuType],
    readOn: new Date(menu.readAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    itemTotal: itemCount(menu),
    sections: menu.sections.map((section) => ({
      name: section.name,
      itemTotal: section.items.length,
      tools: tools.filter((tool) => tool.sectionId === section.sectionId),
    })),
    wholeMenu: tools.filter((tool) => tool.sectionId === null),
    rejected,
    questions: questions.map((question) => ({
      ...question,
      sectionName: question.sectionId === null ? "The whole menu" : (sectionNames.get(question.sectionId) ?? "The whole menu"),
    })),
    sampleQuiz: pickQuiz(questions, SAMPLE_QUIZ_LENGTH, menu.menuId).map((question) => question.questionId),
    rejectedQuestions,
  };
}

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

async function writePage(menus: readonly PageMenu[]): Promise<string> {
  let template: string;
  try {
    template = await readFile(path.resolve(TEMPLATE_PATH), "utf8");
  } catch {
    throw new UsageError(`Could not read ${TEMPLATE_PATH}. Run this from the top level of menu-standards-app.`);
  }
  if (template.split(DATA_MARKER).length !== 2) {
    throw new Error(`${TEMPLATE_PATH} must hold the marker ${DATA_MARKER} exactly once.`);
  }
  const data = safeJson({ kindNames: PRACTICE_KIND_NAMES, menus });
  // A function, so "$" in menu text is never read as a replacement pattern.
  const page = template.replace(DATA_MARKER, () => data);
  const savedTo = path.resolve(RESULTS_FOLDER, OUTPUT_NAME);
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

/** "Match, Rank, 2 Sort": the tools in one part of the menu, in order. */
function kindsLine(tools: readonly PracticeTool[]): string {
  const counts = new Map<PracticeKind, number>();
  for (const tool of tools) {
    counts.set(tool.kind, (counts.get(tool.kind) ?? 0) + 1);
  }
  return [...counts].map(([kind, count]) => (count === 1 ? PRACTICE_KIND_NAMES[kind] : `${count} ${PRACTICE_KIND_NAMES[kind]}`)).join(", ");
}

function report(read: LoadedRead, page: PageMenu): void {
  const total = page.sections.reduce((sum, section) => sum + section.tools.length, 0) + page.wholeMenu.length;
  console.log(`\n${printable(page.fileName)} (${page.typeLabel.toLowerCase()}), read ${page.readOn}`);
  console.log(`  From ${read.relativePath}`);
  console.log(
    `  ${plural(page.itemTotal, "item", "items")}, ${plural(total, "practice tool", "practice tools")}, ${plural(page.questions.length, "quiz question", "quiz questions")}`,
  );
  for (const section of page.sections) {
    const tools = section.tools.length === 0 ? "none" : kindsLine(section.tools);
    console.log(`    ${printable(section.name)} (${plural(section.itemTotal, "item", "items")}): ${tools}`);
  }
  if (page.wholeMenu.length > 0) {
    console.log(`    The whole menu: ${kindsLine(page.wholeMenu)}`);
  }
  const known = [...page.sections.flatMap((section) => section.tools), ...page.wholeMenu].filter((tool) => tool.basis === "known").length;
  const knownQuestions = page.questions.filter((question) => question.basis === "known").length;
  if (known > 0 || knownQuestions > 0) {
    console.log(
      `  ${plural(known, "tool", "tools")} and ${plural(knownQuestions, "question", "questions")} use a fact the menu does not print. Each is marked on the page.`,
    );
  }
  if (page.rejected.length > 0) {
    console.log(`  ${plural(page.rejected.length, "tool was", "tools were")} left out for breaking a rule. Send these lines to Claude:`);
    for (const entry of page.rejected) {
      console.log(`    ${entry.rule} (${entry.kind}) in ${entry.sectionId ?? "the whole menu"}: ${printable(entry.problems.join("; "))}`);
    }
  }
  if (page.rejectedQuestions.length > 0) {
    console.log(
      `  ${plural(page.rejectedQuestions.length, "question was", "questions were")} left out for breaking a rule. Send these lines to Claude:`,
    );
    for (const entry of page.rejectedQuestions) {
      console.log(`    ${entry.rule} (${entry.topic}) in ${entry.sectionId ?? "the whole menu"}: ${printable(entry.problems.join("; "))}`);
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

  const named = args.length > 0;
  const paths = named ? args.map(privateJsonPath) : await savedResultPaths();
  const reads: LoadedRead[] = [];
  const skipped: string[] = [];
  for (const absolute of paths) {
    // The page this command writes also lives in private/results, but it is not JSON, so it is never picked up here.
    const loaded = await loadRead(absolute);
    if (typeof loaded !== "string") {
      reads.push(loaded);
    } else if (named) {
      throw new UsageError(`Could not use ${path.relative(process.cwd(), absolute)}: ${loaded}.`);
    } else {
      skipped.push(`${path.basename(absolute)}: ${loaded}`);
    }
  }
  if (reads.length === 0) {
    throw new UsageError("No saved menu reads were found in private/results. Read a menu first with scripts/read-menu.ts.");
  }

  const { used, olderTotal } = named ? { used: reads, olderTotal: 0 } : newestOfEachFile(reads);
  const pages: PageMenu[] = [];
  let rejectedTotal = 0;
  for (const read of used) {
    const { tools, rejected } = buildPractice(read.menu);
    const quiz = buildQuestions(read.menu);
    const page = pageMenu(read.menu, tools, rejected, quiz.questions, quiz.rejected);
    report(read, page);
    pages.push(page);
    rejectedTotal += rejected.length + quiz.rejected.length;
  }

  const savedTo = await writePage(pages);
  console.log("");
  if (olderTotal > 0) {
    console.log(`${plural(olderTotal, "older read was", "older reads were")} left out. The newest read of each menu file was used.`);
  }
  if (skipped.length > 0) {
    console.log(`Skipped ${plural(skipped.length, "file", "files")} that ${skipped.length === 1 ? "is" : "are"} not a usable read:`);
    skipped.forEach((line) => console.log(`  ${line}`));
  }
  console.log(`Page saved to ${savedTo}`);
  console.log("Open it in a browser: double-click the file, or run the line below.");
  console.log(`  Invoke-Item "${savedTo}"`);
  if (rejectedTotal > 0) {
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