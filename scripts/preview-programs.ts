/*
 * Location: menu-standards-app/scripts/preview-program.ts
 *
 * A test command for the rest of a program's content (decision 97):
 * flashcards, role play, and the exams. It turns the lessons you already
 * wrote into a page you can open in a browser and click through.
 *
 * Run from the top level of menu-standards-app, after the lessons command:
 *
 *   pnpm exec tsx scripts/preview-lessons.ts     (once, to write the lessons)
 *   pnpm exec tsx scripts/preview-program.ts
 *
 * What it does:
 * 1. Reads the lessons and quizzes saved by the lessons command, from
 *    private/results/lessons-preview.json. It does not write them again,
 *    so you do not pay for them twice.
 * 2. Finds the saved menu reads those lessons were written from.
 * 3. Builds the flashcards and the role play scenarios, which use OpenAI,
 *    and the exams, which are code only.
 * 4. Checks that everything fits together as one program
 *    (src/lib/schemas/program.ts). A program that does not fit is reported
 *    and the command stops, because a broken program must never be shown.
 * 5. Saves a page, private/results/program-preview.html, and the data
 *    behind it, private/results/program-preview.json.
 *
 * It uses OpenAI (GPT-6.1 Sol), so it costs money: well under a dollar for
 * six menus. The key comes from .env.local.
 *
 * Nothing touches storage, and the results stay in private/, which Git
 * ignores. The program shown is a preview: it has no plan, no checker
 * report, and no saved version yet. Those arrive with the Build button.
 *
 * One bad card or scenario never costs the others. A piece with a problem
 * of truth or safety is left out and listed. A style miss stays with its
 * piece and is listed (decision 95).
 *
 * Menu text is untrusted input. It is escaped before it goes into the
 * page, and the page shows it as text only (see preview-program.html).
 */

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { buildExams } from "@/lib/engine/exam";
import { gatherMaterial } from "@/lib/engine/lessons";
import { writeFlashcards } from "@/lib/engine/write-flashcards";
import { writeRolePlay } from "@/lib/engine/write-role-play";
import type { AiUsage } from "@/lib/schemas/common";
import { type Menu, MenuSchema } from "@/lib/schemas/menu";
import { type Lesson, lessonRows, LessonSchema, ProgramSchema, type Quiz, QuizSchema } from "@/lib/schemas/program";

const RESULTS_FOLDER = path.join("private", "results");
const TEMPLATE_PATH = path.join("scripts", "preview-program.html");
const LESSONS_NAME = "lessons-preview.json";
const PAGE_NAME = "program-preview.html";
const DATA_NAME = "program-preview.json";

/** Where the program goes in the page template. */
const DATA_MARKER = "__PROGRAM_DATA__";

/** How many lines of any one list are printed. The data file holds them all. */
const LINES_SHOWN = 5;

/** The largest file read. Real files are far smaller. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const USAGE = [
  "Usage:",
  "  pnpm exec tsx scripts/preview-lessons.ts     (once, to write the lessons)",
  "  pnpm exec tsx scripts/preview-program.ts",
].join("\n");

/** What the lessons command saves. Only the lessons and their quizzes are used. */
const SavedLessonsSchema = z.object({
  menus: z.array(z.object({ lessons: z.array(z.object({ lesson: LessonSchema, quiz: QuizSchema.nullable() })) })),
});

/** A saved read, as scripts/read-menu.ts writes it. Only the menu is used. */
const SavedReadSchema = z.object({ menu: MenuSchema });

class UsageError extends Error {}

/* Loading what was already made */

/** A JSON file in private/results, or null when it is missing, too large, or not JSON. */
async function readJson(name: string): Promise<unknown> {
  const absolute = path.resolve(RESULTS_FOLDER, name);
  try {
    const info = await stat(absolute);
    if (!info.isFile() || info.size > MAX_FILE_BYTES) {
      return null;
    }
    return JSON.parse(await readFile(absolute, "utf8")) as unknown;
  } catch {
    return null;
  }
}

async function loadLessons(): Promise<{ lessons: Lesson[]; quizzes: Quiz[] }> {
  const saved = SavedLessonsSchema.safeParse(await readJson(LESSONS_NAME));
  if (!saved.success) {
    throw new UsageError(`Could not use ${path.join(RESULTS_FOLDER, LESSONS_NAME)}. Write the lessons first with scripts/preview-lessons.ts.`);
  }
  const entries = saved.data.menus.flatMap((menu) => menu.lessons);
  if (entries.length === 0) {
    throw new UsageError("The saved lessons file holds no lessons. Write the lessons first with scripts/preview-lessons.ts.");
  }
  return { lessons: entries.map((entry) => entry.lesson), quizzes: entries.flatMap((entry) => (entry.quiz === null ? [] : [entry.quiz])) };
}

/** The saved reads the lessons were written from, in the order the lessons teach them. */
async function loadMenus(lessons: readonly Lesson[]): Promise<Menu[]> {
  const wanted = [...new Set(lessons.flatMap((lesson) => lessonRows(lesson).map((row) => row.menuId)))];
  let names: string[];
  try {
    names = await readdir(path.resolve(RESULTS_FOLDER));
  } catch {
    throw new UsageError("Could not find private/results. Run this from the top level of menu-standards-app.");
  }
  const found = new Map<string, Menu>();
  for (const name of names.filter((entry) => entry.toLowerCase().endsWith(".json")).sort()) {
    const read = SavedReadSchema.safeParse(await readJson(name));
    if (read.success && wanted.includes(read.data.menu.menuId)) {
      found.set(read.data.menu.menuId, read.data.menu);
    }
  }
  const missing = wanted.filter((menuId) => !found.has(menuId));
  if (missing.length > 0) {
    const lost = plural(missing.length, "menu read", "menu reads");
    const advice = "Write the lessons again with scripts/preview-lessons.ts.";
    throw new UsageError(`${lost} the lessons were written from could not be found in private/results. ${advice}`);
  }
  return wanted.flatMap((menuId) => found.get(menuId) ?? []);
}

/* The page */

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
  if (!template.includes(DATA_MARKER)) {
    throw new Error(`${TEMPLATE_PATH} has no ${DATA_MARKER} marker.`);
  }
  const savedTo = path.resolve(RESULTS_FOLDER, PAGE_NAME);
  // A function, so "$" in menu text is never read as a replacement pattern.
  await writeFile(savedTo, template.replace(DATA_MARKER, () => safeJson(data)), "utf8");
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

/** Prints a list under a heading, the first few lines only. */
function printList(heading: string, lines: readonly string[]): void {
  if (lines.length === 0) {
    return;
  }
  const more = lines.length > LINES_SHOWN ? `, first ${LINES_SHOWN} shown` : "";
  console.log(`  ${heading} (${lines.length}${more}):`);
  lines.slice(0, LINES_SHOWN).forEach((line) => console.log(`    - ${printable(line)}`));
}

/* Running */

async function main(): Promise<void> {
  if (process.argv.length > 2) {
    throw new UsageError("This command takes no options.");
  }
  try {
    process.loadEnvFile(".env.local");
  } catch {
    throw new UsageError("Could not read .env.local. Run this from the top level of menu-standards-app.");
  }

  const { lessons, quizzes } = await loadLessons();
  const menus = await loadMenus(lessons);
  const scope = `${plural(lessons.length, "lesson", "lessons")} from ${plural(menus.length, "menu", "menus")}`;
  console.log(`Building flashcards, role play, and exams for ${scope}.`);
  console.log("This uses OpenAI and can take a few minutes.\n");

  const started = Date.now();
  const say = (note: string) => console.log(`  ${printable(note)}`);
  const [cards, play] = await Promise.all([writeFlashcards({ menus, lessons, onProgress: say }), writeRolePlay({ lessons, onProgress: say })]);
  const exams = buildExams(
    lessons,
    menus.flatMap((menu) => gatherMaterial(menu).questions),
  );
  const seconds = Math.round((Date.now() - started) / 1000);
  const usage: AiUsage[] = [...cards.usage, ...play.usage];

  // Everything together, as one program. The fields a real build fills in later are stand-ins here.
  const now = new Date().toISOString();
  const first = menus[0];
  const program = ProgramSchema.safeParse({
    programId: "preview",
    schemaVersion: 1,
    groupSlug: first?.groupSlug ?? "preview",
    outletSlug: first?.outletSlug ?? "preview",
    menuIds: menus.map((menu) => menu.menuId),
    status: "building",
    synopsis: "A preview from the test command. The plan's synopsis goes here in a real build.",
    tracks: [...new Set(lessons.map((lesson) => lesson.track))],
    lessons,
    quizzes,
    flashcards: cards.flashcards,
    rolePlay: play.rolePlay,
    exams: exams.exams,
    checkReport: { ranAt: now, model: "none", flags: [] },
    versions: [{ version: 1, createdAt: now, author: "engine" }],
    usage,
    createdAt: now,
    updatedAt: now,
  });
  if (!program.success) {
    console.error("\nThe pieces do not fit together as one program, so no page was made. Send these lines to Claude:");
    program.error.issues.slice(0, 12).forEach((issue) => console.error(`  ${issue.path.join(".")}: ${printable(issue.message)}`));
    process.exitCode = 1;
    return;
  }

  console.log(`\nFlashcards: ${cards.flashcards.length}`);
  const { lesson: fromLesson, writer: fromWriter, manager: fromManager } = cards.counts;
  console.log(`  ${fromLesson} from a lesson's own line, ${fromWriter} written by the AI, ${fromManager} from the manager's answers`);
  printList(
    "Waiting on the manager, so no card yet",
    cards.waiting.map((word) => (word.question === null ? word.word : `${word.word}: ${word.question}`)),
  );
  printList("Left out", cards.leftOut);
  printList(
    "Kept with a style note",
    cards.styleNotes.map((note) => `${note.word}: ${note.notes.join(" ")}`),
  );
  printList("Why the writer was sent back", cards.sentBack);

  console.log(`\nRole play: ${play.rolePlay.length} of ${play.asked} scenarios`);
  printList("Left out", play.leftOut);
  printList(
    "Kept with a style note",
    play.styleNotes.map((note) => `${note.lesson}: ${note.notes.join(" ")}`),
  );
  printList("Why the writer was sent back", play.sentBack);

  console.log(`\nExams: ${exams.exams.length}`);
  for (const exam of exams.exams) {
    console.log(`  ${exam.track}: ${plural(exam.questions.length, "question", "questions")}, pass mark ${exam.passThreshold} percent`);
  }
  printList("Left out", exams.leftOut);

  const cost = usage.reduce((total, entry) => total + entry.costUsd, 0);
  const summary = `${money(cost)} for ${plural(usage.length, "request", "requests")}, in ${plural(seconds, "second", "seconds")}`;
  const madeOn = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" });
  const reports = {
    waiting: cards.waiting,
    cardsLeftOut: cards.leftOut,
    cardNotes: cards.styleNotes,
    cardsSentBack: cards.sentBack,
    scenesLeftOut: play.leftOut,
    sceneNotes: play.styleNotes,
    scenesSentBack: play.sentBack,
    examsLeftOut: exams.leftOut,
  };
  const page = {
    madeOn,
    summary,
    lessons: program.data.lessons.map((lesson) => ({ lessonId: lesson.lessonId, title: lesson.title, track: lesson.track })),
    flashcards: program.data.flashcards,
    rolePlay: program.data.rolePlay,
    exams: program.data.exams,
    reports,
  };
  const savedTo = await writePage(page);
  const dataPath = path.resolve(RESULTS_FOLDER, DATA_NAME);
  await writeFile(dataPath, JSON.stringify({ ...page, usage }, null, 2), "utf8");

  console.log("\nEverything fits together as one program.");
  console.log(`Cost: ${summary}.`);
  console.log(`Page saved to ${savedTo}`);
  console.log(`Data saved to ${path.relative(process.cwd(), dataPath)}`);
  console.log("Open the page in a browser: double-click the file, or run the line below.");
  console.log(`  Invoke-Item "${savedTo}"`);
}

main().catch((error: unknown) => {
  if (error instanceof UsageError) {
    console.error(`${error.message}\n\n${USAGE}`);
  } else {
    console.error(error instanceof Error ? error.message : String(error));
  }
  process.exitCode = 1;
});