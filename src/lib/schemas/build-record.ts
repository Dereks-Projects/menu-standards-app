/*
 * Location: menu-standards-app/src/lib/schemas/build-record.ts
 *
 * The records of one build: what was started, and what it made.
 *
 * A build turns an approved plan into a saved program. It runs in steps
 * (src/app/api/build/route.ts), so two records frame it:
 * - The build record is written once, when the build starts. It names the
 *   plan version, the program, and the menus in the order they are taught.
 * - The build report is written once, when the build finishes. It is what
 *   the build screen shows: the counts, the cost, what the checker found
 *   (decision 104), and everything that needs a person's eye, such as a
 *   lesson that stopped or a word that got no flashcard.
 *
 * The replies the build route sends to the build screen are here too, so
 * the screen checks every reply against the same shapes the route sends.
 *
 * The step records, which hold the lessons, cards, and scenarios
 * themselves, are in build-steps.ts. They stay on the server, and this
 * file stays small enough to load in the browser.
 *
 * This file only describes shapes. It does no building and touches no
 * storage.
 */

import { z } from "zod";

import { IdSchema, IsoDateTimeSchema, SCHEMA_VERSION, shortText, SlugSchema, TrackSchema } from "./common";
import { MenuTypeSchema } from "./menu";
import { MAX_PLAN_MENUS, MAX_PASS_THRESHOLD, MIN_PASS_THRESHOLD } from "./plan";

/* Limits */

/** The longest one line of a report, in characters. Longer lines are cut before they are saved (clipLine). */
export const REPORT_LINE_MAX = 400;

/** The most lines one list in a report holds. A longer list is cut, and its full count is kept beside it. */
export const REPORT_LINES_MAX = 200;

const count = z.number().int().nonnegative();
const line = shortText(REPORT_LINE_MAX);

/** Cuts a line to what a report holds, and never returns an empty line. */
export function clipLine(text: string): string {
  const tidy = text.replace(/\s+/g, " ").trim();
  if (tidy.length === 0) {
    return "(no detail)";
  }
  return tidy.length > REPORT_LINE_MAX ? `${tidy.slice(0, REPORT_LINE_MAX - 3).trimEnd()}...` : tidy;
}

/** A list for a report: every line cut to size, and the full count kept when the list is too long to hold. */
export function reportList(lines: readonly string[]): ReportList {
  return { total: lines.length, lines: lines.slice(0, REPORT_LINES_MAX).map(clipLine) };
}

/** A list in a report. "total" is how many there were, and "lines" holds the first of them. */
export const ReportListSchema = z
  .object({
    total: count,
    lines: z.array(line).max(REPORT_LINES_MAX),
  })
  .refine((list) => list.lines.length <= list.total, { message: "A list holds no more lines than its total." });

/* The build record */

/** One menu a build teaches. */
export const BuildMenuSchema = z.object({
  menuId: IdSchema,
  menuType: MenuTypeSchema,
  fileName: shortText(200),
  items: count,
});

/** Written once, when a build starts. */
export const BuildRecordSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    buildId: IdSchema,
    groupSlug: SlugSchema,
    outletSlug: SlugSchema,
    /** The program this build saves a version of. An outlet has one program. */
    programId: IdSchema,
    /** The approved plan this build follows. */
    planVersion: z.number().int().min(1).max(10000),
    /** In the order they are taught. Lessons are written one menu at a time, in this order. */
    menus: z.array(BuildMenuSchema).min(1).max(MAX_PLAN_MENUS),
    startedAt: IsoDateTimeSchema,
  })
  .refine((record) => new Set(record.menus.map((menu) => menu.menuId)).size === record.menus.length, {
    path: ["menus"],
    message: "Each menu is listed once.",
  });

/* The build report */

/** One track's exam, as the report shows it. */
export const ReportExamSchema = z.object({
  track: TrackSchema,
  questions: count,
  passThreshold: z.number().int().min(MIN_PASS_THRESHOLD).max(MAX_PASS_THRESHOLD),
});

/** A house word with no flashcard, and the question the manager was asked about it. */
export const ReportWordSchema = z.object({
  word: shortText(120),
  question: shortText(300).nullable(),
});

/**
 * What the checker found, as the report shows it. The flags themselves
 * travel with the program (CheckReportSchema in program.ts). These are the
 * same flags as lines of text, so the build screen never loads a program.
 */
export const ReportCheckerSchema = z.object({
  model: shortText(60),
  /** How much the checker read. */
  lessons: count,
  flashcards: count,
  rolePlay: count,
  /** Flags that stop sharing, each as one line: where, the words, and why. */
  blockers: ReportListSchema,
  /** Flags worth a look that stop nothing. */
  reviews: ReportListSchema,
  /** Sheets the checker could not read. Each one is also a blocker. */
  unread: ReportListSchema,
  /** The checker's own share of the build's cost, requests, and time. */
  costUsd: z.number().nonnegative(),
  requests: count,
  seconds: count,
});

/** Written once, when a build finishes. Everything the build screen shows. */
export const BuildReportSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  buildId: IdSchema,
  groupSlug: SlugSchema,
  outletSlug: SlugSchema,
  programId: IdSchema,
  /** The version of the program this build saved. */
  programVersion: z.number().int().positive(),
  planVersion: z.number().int().min(1).max(10000),
  startedAt: IsoDateTimeSchema,
  finishedAt: IsoDateTimeSchema,
  /** The time the steps took to run, added up. A build that was paused and continued counts only its working time. */
  workSeconds: count,
  counts: z.object({
    menus: count,
    /** Menu items a lesson teaches. */
    items: count,
    lessons: count,
    quizzes: count,
    flashcards: count,
    rolePlay: count,
    exams: z.array(ReportExamSchema).max(2),
  }),
  /** The cost of this build's AI requests, in US dollars, failed requests included. The reads and the plan are not counted here. */
  costUsd: z.number().nonnegative(),
  requests: count,
  /** Lessons that were stopped for a problem of truth or safety, and menus whose lessons could not be planned. */
  stopped: ReportListSchema,
  /** Everything else that was left out, each with its reason: menu sections, words, scenarios, and exams. */
  leftOut: ReportListSchema,
  /** House words that got no flashcard because nobody has answered for them. */
  waiting: z.array(ReportWordSchema).max(REPORT_LINES_MAX),
  /** House words the manager chose to leave out of the program on the plan. */
  managerLeftOut: ReportListSchema,
  /** Style misses kept in the writing (decision 95), each as one line. */
  styleNotes: ReportListSchema,
  /** What the checker found. Null in the report of a build made before the checker (decision 104). */
  checker: ReportCheckerSchema.nullable().default(null),
});

/* What the build route sends back */

/** Sent when a build starts, or is picked up again. */
export const BuildStartReplySchema = z.object({ build: BuildRecordSchema });

/** Sent when one step finishes: one plain sentence for the screen. */
export const BuildStepReplySchema = z.object({ line });

/** Sent when the build finishes and the program is saved. */
export const BuildFinishReplySchema = z.object({ report: BuildReportSchema });

/** Sent when a request is refused or a step fails. */
export const BuildErrorReplySchema = z.object({ error: z.string().trim().min(1) });

export type ReportList = z.infer<typeof ReportListSchema>;
export type BuildMenu = z.infer<typeof BuildMenuSchema>;
export type BuildRecord = z.infer<typeof BuildRecordSchema>;
export type ReportExam = z.infer<typeof ReportExamSchema>;
export type ReportWord = z.infer<typeof ReportWordSchema>;
export type ReportChecker = z.infer<typeof ReportCheckerSchema>;
export type BuildReport = z.infer<typeof BuildReportSchema>;
