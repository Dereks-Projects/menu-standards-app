/*
 * Location: menu-standards-app/src/lib/schemas/build-steps.ts
 *
 * What each step of a build saves. A build runs in steps
 * (src/app/api/build/route.ts), and each step saves its result in private
 * storage before the next one starts:
 * - one lessons step for each menu, in teaching order,
 * - one flashcards step,
 * - one role play step,
 * - the checker's steps (decision 104): one for each menu's lessons and
 *   role play, and one for the flashcards and the synopsis. Each sheet the
 *   checker answers is also kept on its own as it comes back, so a step
 *   that is run again never pays for an answered sheet twice,
 * - the finish's claim: the version and the time it will save under.
 * The last step reads them all, builds the exams by code, and saves the
 * program (src/lib/engine/build.ts).
 *
 * Saving each step is what lets a build pick up where it stopped. A step
 * that is already saved is never run or paid for a second time.
 *
 * Every step carries the cost of its AI requests, failed ones included,
 * and the notes a person should see: what was left out and why, and the
 * style misses kept in the writing (decision 95).
 *
 * Server only in practice: these shapes hold whole lessons, so the build
 * screen never loads this file. It uses build-record.ts instead.
 */

import { z } from "zod";

import { REPORT_LINE_MAX, ReportWordSchema } from "./build-record";
import { AiUsageSchema, IdSchema, IsoDateTimeSchema, shortText } from "./common";
import {
  CheckFlagSchema,
  FlashcardSchema,
  FLASHCARDS_MAX,
  LessonSchema,
  LESSONS_MAX,
  PROGRAM_USAGE_MAX,
  QuizSchema,
  ROLE_PLAY_MAX,
  RolePlayScenarioSchema,
} from "./program";

/** The most notes of one kind a step keeps. A program can hold 600 flashcards, and each may carry notes. */
export const STEP_LINES_MAX = 2000;

const count = z.number().int().nonnegative();
const lines = z.array(shortText(REPORT_LINE_MAX)).max(STEP_LINES_MAX);
const usage = z.array(AiUsageSchema).max(PROGRAM_USAGE_MAX);

/** The lessons and quizzes written for one menu. */
export const LessonsStepSchema = z
  .object({
    menuId: IdSchema,
    /** In the order they are taught. */
    lessons: z.array(LessonSchema).max(LESSONS_MAX),
    /** One for each lesson. */
    quizzes: z.array(QuizSchema).max(LESSONS_MAX),
    /** Lessons that were stopped, and a lesson list that could not be made, each with its reason. */
    stopped: lines,
    /** Menu sections that could not be taught, each with its reason. */
    leftOut: lines,
    styleNotes: lines,
    usage,
    /** How long the step took to run. */
    seconds: count,
  })
  .refine((step) => step.lessons.length === step.quizzes.length, { path: ["quizzes"], message: "Every lesson has one quiz." });

/** The program's flashcards. */
export const FlashcardsStepSchema = z.object({
  flashcards: z.array(FlashcardSchema).max(FLASHCARDS_MAX),
  /** House words with no answer, so no card. */
  waiting: z.array(ReportWordSchema).max(STEP_LINES_MAX),
  /** Words that got no card, each with its reason. */
  leftOut: lines,
  styleNotes: lines,
  usage,
  seconds: count,
});

/** The program's role play scenarios. */
export const RolePlayStepSchema = z.object({
  rolePlay: z.array(RolePlayScenarioSchema).max(ROLE_PLAY_MAX),
  /** Scenarios that were not kept, each with its reason. */
  leftOut: lines,
  styleNotes: lines,
  usage,
  seconds: count,
});

/* The checker */

const flags = z.array(CheckFlagSchema).max(STEP_LINES_MAX);

/**
 * One sheet the checker answered, kept as soon as it came back
 * (src/lib/engine/run-check.ts). A sheet is one request: a lesson with its
 * role play, a group of flashcards, or the synopsis.
 */
export const CheckSheetRecordSchema = z.object({
  /** What the sheet covers, so a kept answer is only ever used for its own sheet. */
  area: CheckFlagSchema.shape.area,
  targetId: IdSchema,
  /** "read": the flags stand. "unread": the answer could not be used, and the one flag says the sheet was not checked. */
  state: z.enum(["read", "unread"]),
  flags,
  /** Why the sheet is unread. Null when it was read. */
  why: shortText(REPORT_LINE_MAX).nullable(),
  usage,
});

/**
 * What the checker found in one part of the program: one menu's lessons
 * and the role play that practices them, or the flashcards and the
 * synopsis.
 */
export const CheckStepSchema = z.object({
  /** The menu whose lessons were read. Null for the step that reads the flashcards and the synopsis. */
  menuId: IdSchema.nullable(),
  /** Every flag, blockers first. A sheet the checker could not read has one blocker here saying so. */
  flags,
  /** How much the checker read. */
  read: z.object({ lessons: count, flashcards: count, rolePlay: count }),
  /** Sheets the checker could not read, each with its reason. */
  unread: lines,
  usage,
  seconds: count,
});

/**
 * What a build's finish claims before it saves anything: the program
 * version it will save, and the time it stamps on it. Saved once, so a
 * finish that is run again after a failure saves the same version with the
 * same time, and can tell its own program file from another build's.
 */
export const FinishClaimSchema = z.object({
  programVersion: z.number().int().positive(),
  at: IsoDateTimeSchema,
});

export type LessonsStep = z.infer<typeof LessonsStepSchema>;
export type FlashcardsStep = z.infer<typeof FlashcardsStepSchema>;
export type RolePlayStep = z.infer<typeof RolePlayStepSchema>;
export type CheckSheetRecord = z.infer<typeof CheckSheetRecordSchema>;
export type CheckStep = z.infer<typeof CheckStepSchema>;
export type FinishClaim = z.infer<typeof FinishClaimSchema>;
