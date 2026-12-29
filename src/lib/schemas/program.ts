/*
 * Location: menu-standards-app/src/lib/schemas/program.ts
 *
 * The finished training program for one outlet. This is the contract:
 * every builder writes to it, every screen reads from it, and it is what
 * would carry over if Menu Standards ever joins another app.
 *
 * What a program holds (decision 91):
 * - Lessons (decision 81). A lesson is a written piece: "Start here", then
 *   numbered parts that teach in sentences. A part lists the menu items it
 *   teaches as rows, and may end with one practice tool. The lesson closes
 *   with a three-question check and a link to its quiz.
 * - One quiz for each lesson, and one exam for each track.
 * - Flashcards: one card for each key term the reader found, with what the
 *   word means and the items it appears on (decision 97).
 * - Role play: a guest's question, a good answer, and what a passing answer
 *   must contain, each tied to one lesson (decision 97).
 * - Service notes.
 * - The checker's report, the version history, and the cost of the build.
 *
 * Who makes what:
 * - The builders (AI) write sentences only: a lesson's paragraphs, the
 *   card on each row (what it is, the printed words explained, and what to
 *   say), the flashcards, and the role play.
 * - Code builds every practice tool and every question from the menu's own
 *   facts (practice.ts and quiz.ts, decision 74). Code also copies each
 *   row's name, price, printed line, allergens, and raw or undercooked mark
 *   from the reader's result (decisions 11, 50, and 51).
 *
 * Rules held here rather than trusted to a prompt:
 * - a lesson always has writing: "Start here" and at least one part with
 *   sentences. It is never tools alone (decision 81),
 * - a lesson is food or beverage, and so is every item in it (decision 4),
 * - a menu item is taught once, in one lesson,
 * - the item a question asks about is taught in the question's own lesson.
 *   Its wrong answers may come from anywhere on the menu,
 * - a tool for one menu section sits in a lesson that teaches that
 *   section. A tool for a whole menu sits in the last lesson for that
 *   menu, the first point where everything in it has been taught,
 * - every lesson has one quiz, and a track has one exam at most,
 * - a flashcard and a role play scenario point only to items a lesson
 *   teaches, so nothing is practiced that was never taught,
 * - role play is capped at three exchanges,
 * - service notes must come from the service library,
 * - the checker's flags travel with the program, so nothing is shared
 *   before they are cleared,
 * - a flag that is cleared or fixed says whose word closed it and when,
 *   and an open flag says neither (decisions 105 and 106),
 * - a program the checker has not read yet says so: it is "unchecked", it
 *   carries no report, and it can never count as ready to share
 *   (decision 99).
 *
 * Left out of this file on purpose:
 * - Pre-shift. Its form is settled in Phase 7 (decision 84).
 * - The Current Bulletin (decision 89). It changes without a rebuild, so
 *   it gets its own file in Phase 7, where a rebuild can never erase it.
 * - Anything that depends on the date, on who is looking, or on what they
 *   did before (decision 88).
 *
 * This file only describes the shape and the rules a program must meet. It
 * does no building and touches no storage, so it stays portable.
 */

import { z } from "zod";

import {
  AiUsageSchema,
  AllergenSchema,
  IdSchema,
  IsoDateTimeSchema,
  optionalText,
  SCHEMA_VERSION,
  shortText,
  SlugSchema,
  type SourceRef,
  SourceRefSchema,
  TermKindSchema,
  TrackSchema,
  VersionStampSchema,
} from "./common";
import { DEFAULT_PASS_THRESHOLD, MAX_PASS_THRESHOLD, MAX_PLAN_MENUS, MIN_PASS_THRESHOLD } from "./plan";
import { PracticeToolSchema } from "./practice";
import { type Question, QuestionSchema } from "./quiz";

/* Limits */

/** The most lessons one program holds. Bourbon Steak's four menus make 12 (decision 81). */
export const LESSONS_MAX = 60;

/** The most numbered parts in one lesson. */
export const LESSON_PARTS_MAX = 12;

/** The paragraphs in "Start here" (decision 81). */
export const START_HERE_PARAGRAPHS = 2;

/** The questions in the check that closes a lesson (decision 81). */
export const LESSON_CHECK_QUESTIONS = 3;

/*
 * The three limits below are the most this file will hold, not what the
 * writing should aim for. The lesson writer's own targets are far lower
 * and are checked as style rules, which never cost a lesson
 * (src/lib/engine/lessons.ts, decision 95). These only keep a runaway
 * answer out of a program.
 */

/** The most characters in a lesson title or part heading. */
export const LESSON_TITLE_MAX = 160;

/** The most characters in a paragraph. */
export const LESSON_PARAGRAPH_MAX = 2000;

/** The most paragraphs in one part. */
export const PART_PARAGRAPHS_MAX = 6;

/** The most menu items one part lists. */
export const PART_ROWS_MAX = 60;

/** The most items and terms one part's writing may draw on. */
export const PART_SOURCES_MAX = 24;

/**
 * The longest name on a row. A wine's teaching name joins its producer,
 * its own name, its place, its grape, and at times its year (decision 73),
 * and this is the longest the reader's slots can make.
 */
export const ROW_NAME_MAX = 450;

/** The most characters in the plain line on a row: what the item is. */
export const ROW_PLAIN_LINE_MAX = 320;

/** The most characters in a row's note on the words printed with the item. */
export const ROW_WORDS_TO_KNOW_MAX = 400;

/** The most characters in a row's line to say to a guest. */
export const ROW_SAY_IT_MAX = 320;

/** The most flashcards and role play scenarios one program holds. */
export const FLASHCARDS_MAX = 600;
export const ROLE_PLAY_MAX = 120;

/** The most items a flashcard lists as the places its word appears. */
export const CARD_SEEN_ON_MAX = 8;

/** The longest back of a flashcard. The writer aims for one or two sentences; this is room for a manager's answer (plan.ts). */
export const CARD_BACK_MAX = 400;

/** The longest guest question, and the longest model answer, in a role play scenario. */
export const GUEST_QUESTION_MAX = 300;
export const MODEL_ANSWER_MAX = 600;

/** The most points a passing role play answer must contain. */
export const RUBRIC_POINTS_MAX = 5;

/** The most menu items one program teaches. A full wine list alone can run to several hundred. */
export const PROGRAM_ROWS_MAX = 1200;

/** The most questions in one quiz. */
export const QUIZ_QUESTIONS_MAX = 30;

/** The fewest and the most questions in one exam. */
export const EXAM_QUESTIONS_MIN = 5;
export const EXAM_QUESTIONS_MAX = 60;

/** The reader's own limits for a menu line (menu.ts). A printed line is copied, so it can never be longer. */
const PRINTED_NAME_MAX = 120;
const PRINTED_DESCRIPTION_MAX = 600;
const PRINTED_PRICE_MAX = 120;

/* Shared pieces */

/**
 * Marks anything changed after the build, and whose word the change is:
 * "manager edited", or "chef confirmed" for allergens (decision 5). In
 * version 1 the Admin makes every change (decision 88), so this records
 * who gave the answer, not who typed it: the chef, the manager, or the
 * Admin himself (decision 106).
 */
export const EditStampSchema = z.object({
  editedBy: z.enum(["admin", "manager", "chef"]),
  editedAt: IsoDateTimeSchema,
});

const edit = EditStampSchema.nullable().default(null);

/** What a card was built from. Nothing appears without a trail. */
const cardSources = z.array(SourceRefSchema).min(1).max(8);

type Problem = { readonly path: (string | number)[]; readonly message: string };

/** One key for a thing on one menu. Identifiers are unique within a menu, not across menus. */
function onMenu(menuId: string, id: string): string {
  return `${menuId}|${id}`;
}

/** Records a value and reports whether it was already there. */
function repeated(seen: Set<string>, value: string): boolean {
  if (seen.has(value)) {
    return true;
  }
  seen.add(value);
  return false;
}

/**
 * The menu item a question asks about, or the first item a practice tool
 * was built from. The code that builds them lists that item first among the
 * sources (quiz-templates.ts and build-practice.ts). The items after it
 * supplied the wrong answers or the other cards, and may come from anywhere
 * on the menu.
 */
export function askedAbout(built: { readonly sources: readonly SourceRef[] }): SourceRef | null {
  return built.sources[0] ?? null;
}

/** True when the source is a menu item among these rows. */
function isTaught(source: SourceRef | null, rowKeys: ReadonlySet<string>): boolean {
  return source !== null && source.kind === "menu_item" && source.menuId !== null && rowKeys.has(onMenu(source.menuId, source.id));
}

/** A problem for each question that appears twice in one list. */
function repeatedQuestions(questions: readonly Question[], path: (string | number)[]): Problem[] {
  const seen = new Set<string>();
  return questions.flatMap((question, index) =>
    repeated(seen, onMenu(question.menuId, question.questionId))
      ? [{ path: [...path, index], message: "A question appears once in a list." }]
      : [],
  );
}

/* Lessons */

/**
 * One menu item in a lesson: its name, its price, and its card (decision
 * 102): what it is, the printed words explained, and what to say. A tap
 * opens the menu line as printed (decision 81).
 */
export const ItemRowSchema = z.object({
  menuId: IdSchema,
  /** The menu section the item is printed in. */
  sectionId: IdSchema,
  itemId: IdSchema,
  /** Copied from the reader. An item's track is never changed here (decision 4). */
  track: TrackSchema,
  /** A wine's teaching name (decision 73). Anything else as the menu prints it. Set by code. */
  name: shortText(ROW_NAME_MAX),
  /** What it is, in plain words. Written by the card writer to the plain standard (decisions 82 and 102). */
  plainLine: shortText(ROW_PLAIN_LINE_MAX),
  /**
   * The words printed with the item that a new server may not know, each
   * explained (decision 102). Empty when no word needs it, and in a
   * program built before the item card.
   */
  wordsToKnow: optionalText(ROW_WORDS_TO_KNOW_MAX).default(""),
  /**
   * One thing to say to a guest about the item, in a server's own words and
   * without quotation marks, which the screen adds (decision 102). Empty
   * when the writer did not know the item, and in a program built before
   * the item card.
   */
  sayIt: optionalText(ROW_SAY_IT_MAX).default(""),
  /** The price as a guest would read it, such as "$48". Set by code. Empty when the menu prints none. */
  price: optionalText(PRINTED_PRICE_MAX),
  /** The menu line exactly as printed, typos included (decision 50). Copied by code. */
  printed: z.object({
    name: shortText(PRINTED_NAME_MAX),
    description: optionalText(PRINTED_DESCRIPTION_MAX),
    price: optionalText(PRINTED_PRICE_MAX),
  }),
  /** Copied from the reader. Builders never write allergens (decision 11). */
  allergens: z.array(AllergenSchema).max(20).default([]),
  /** True when the menu marks the item as raw or undercooked, shown as the star. Copied by code (decision 51). */
  consumerAdvisory: z.boolean().default(false),
  edit,
});

/**
 * One numbered part of a lesson: sentences that teach, the menu items they
 * cover, and after them one practice tool where a tool earned its place.
 * Parts are numbered in the order they appear.
 */
export const LessonPartSchema = z.object({
  partId: IdSchema,
  heading: shortText(LESSON_TITLE_MAX),
  /** The teaching, in sentences. Written by the lesson writer (decision 82). */
  paragraphs: z.array(shortText(LESSON_PARAGRAPH_MAX)).min(1).max(PART_PARAGRAPHS_MAX),
  /** The menu items this part teaches, in menu order. Empty for a part that teaches an idea. */
  rows: z.array(ItemRowSchema).max(PART_ROWS_MAX).default([]),
  /** Built by code (practice.ts). It carries its own setup line and prompt. Null when no tool earned its place. */
  tool: PracticeToolSchema.nullable().default(null),
  /** The menu items and terms the writing draws on. */
  sources: z.array(SourceRefSchema).min(1).max(PART_SOURCES_MAX),
  edit,
});

const LessonShapeSchema = z.object({
  lessonId: IdSchema,
  track: TrackSchema,
  title: shortText(LESSON_TITLE_MAX),
  /** "Start here": two short paragraphs on what the lesson is for. */
  startHere: z.array(shortText(LESSON_PARAGRAPH_MAX)).length(START_HERE_PARAGRAPHS),
  parts: z.array(LessonPartSchema).min(1).max(LESSON_PARTS_MAX),
  /** The check that closes the lesson. Built by code (quiz.ts). */
  check: z.array(QuestionSchema).length(LESSON_CHECK_QUESTIONS),
  /** The lesson's quiz, linked from the check. */
  quizId: IdSchema,
  edit,
});

type LessonShape = z.infer<typeof LessonShapeSchema>;

/** Every menu item a lesson teaches, in the order shown. */
export function lessonRows(lesson: Pick<LessonShape, "parts">): ItemRow[] {
  return lesson.parts.flatMap((part) => part.rows);
}

function rowKeysOf(lesson: Pick<LessonShape, "parts">): Set<string> {
  return new Set(lessonRows(lesson).map((row) => onMenu(row.menuId, row.itemId)));
}

/** The rules one lesson must meet on its own. */
function lessonProblems(lesson: LessonShape): Problem[] {
  const problems: Problem[] = [];
  const need = (ok: boolean, path: (string | number)[], message: string) => {
    if (!ok) {
      problems.push({ path, message });
    }
  };

  const rowKeys = rowKeysOf(lesson);
  need(rowKeys.size > 0, ["parts"], "A lesson teaches at least one menu item.");

  lesson.parts.forEach((part, partIndex) => {
    part.rows.forEach((row, rowIndex) => {
      need(row.track === lesson.track, ["parts", partIndex, "rows", rowIndex, "track"], "Every item in a lesson is on the lesson's track.");
    });
    // A tool for one menu section. A tool for a whole menu is placed by the program's rules, below.
    if (part.tool !== null && part.tool.sectionId !== null) {
      need(isTaught(askedAbout(part.tool), rowKeys), ["parts", partIndex, "tool"], "A tool practices items its own lesson teaches.");
    }
  });

  lesson.check.forEach((question, index) => {
    need(isTaught(askedAbout(question), rowKeys), ["check", index], "A check question asks about an item its own lesson teaches.");
  });
  problems.push(...repeatedQuestions(lesson.check, ["check"]));

  return problems;
}

/** One lesson, with every rule checked. */
export const LessonSchema = LessonShapeSchema.superRefine((lesson, context) => {
  for (const problem of lessonProblems(lesson)) {
    context.addIssue({ code: "custom", path: problem.path, message: problem.message });
  }
});

/* Flashcards and role play */

/** Where the back of a flashcard came from, so a reviewer knows which cards an AI wrote. */
export const CardBasisSchema = z.enum(["lesson", "writer", "manager"]);

/**
 * One card for each key term the reader found (decision 97). The front is
 * the word as the menu prints it. The back says what it means, in one or
 * two plain sentences. Code sets everything but the back, and the back has
 * one of three origins:
 * - "lesson": the word is a menu item's own name, so the back is that
 *   item's plain line from its lesson. Nothing new is written.
 * - "writer": the flashcard writer (AI) wrote it from trade knowledge.
 * - "manager": the word is a house word, and the back is the manager's
 *   answer from the plan. A house word with no answer gets no card.
 */
export const FlashcardSchema = z.object({
  cardId: IdSchema,
  track: TrackSchema,
  termId: IdSchema,
  /** What kind of word it is, copied from the reader, so the screen can group cards. */
  kind: TermKindSchema,
  front: shortText(80),
  back: shortText(CARD_BACK_MAX),
  basis: CardBasisSchema,
  /** The items the word appears on, by the names their lessons use. Set by code. */
  seenOn: z.array(shortText(ROW_NAME_MAX)).min(1).max(CARD_SEEN_ON_MAX),
  sources: cardSources,
  edit,
});

/**
 * A guest asks, the server answers, and the answer is scored pass or
 * retry. Never branching, and three exchanges at most. Each scenario
 * practices one lesson and is about items that lesson teaches
 * (decision 97).
 */
export const RolePlayScenarioSchema = z.object({
  scenarioId: IdSchema,
  track: TrackSchema,
  /** The lesson this scenario practices. */
  lessonId: IdSchema,
  guestQuestion: shortText(GUEST_QUESTION_MAX),
  modelAnswer: shortText(MODEL_ANSWER_MAX),
  /** What a passing answer must contain. */
  rubric: z.array(shortText(120)).min(1).max(RUBRIC_POINTS_MAX),
  maxExchanges: z.literal(3),
  sources: cardSources,
  edit,
});

/* Quizzes and exams */

/**
 * One quiz for each lesson (decision 91). Every question is built by code
 * in the one format (quiz.ts, decision 74). A quiz may carry questions
 * about the whole menu, such as the most expensive red wine, as long as
 * the item asked about is taught in its lesson.
 */
export const QuizSchema = z
  .object({
    quizId: IdSchema,
    lessonId: IdSchema,
    track: TrackSchema,
    questions: z.array(QuestionSchema).min(1).max(QUIZ_QUESTIONS_MAX),
    edit,
  })
  .superRefine((quiz, context) => {
    for (const problem of repeatedQuestions(quiz.questions, ["questions"])) {
      context.addIssue({ code: "custom", path: problem.path, message: problem.message });
    }
  });

/** A gate, not a test. One per track, with the same question format as the quizzes. */
export const ExamSchema = z
  .object({
    examId: IdSchema,
    track: TrackSchema,
    /** The pass mark, in percent. 80 unless changed on the plan (decision 68). */
    passThreshold: z.number().int().min(MIN_PASS_THRESHOLD).max(MAX_PASS_THRESHOLD).default(DEFAULT_PASS_THRESHOLD),
    questions: z.array(QuestionSchema).min(EXAM_QUESTIONS_MIN).max(EXAM_QUESTIONS_MAX),
    edit,
  })
  .superRefine((exam, context) => {
    for (const problem of repeatedQuestions(exam.questions, ["questions"])) {
      context.addIssue({ code: "custom", path: problem.path, message: problem.message });
    }
  });

/* Service notes */

/** Attached by matching the service library. Never written by an AI step. */
export const ServiceNoteSchema = z.object({
  noteId: IdSchema,
  entryId: IdSchema,
  itemId: IdSchema,
  track: TrackSchema,
  level: z.enum(["standard", "best_practice"]),
  text: shortText(300),
  sources: cardSources,
});

/* The checker */

/**
 * Whose word closed a flag (decisions 105 and 106). In version 1 only the
 * Admin settles a flag, on his own screens (decision 88), and this records
 * who told him the words are right, or gave him the right ones: the chef,
 * the manager, or the Admin himself. When those levels can act for
 * themselves, the field reads the same way.
 */
export const FlagClearedBySchema = z.enum(["admin", "manager", "chef"]);

export const CheckFlagSchema = z.object({
  flagId: IdSchema,
  /** A blocker stops sharing. A review is worth a look. */
  severity: z.enum(["blocker", "review"]),
  area: z.enum(["lessons", "flashcards", "role_play", "quizzes", "exam", "service_notes", "synopsis"]),
  targetId: IdSchema,
  /**
   * Where in the target the words are, in a few words set by code, such as
   * "part 2, paragraph 1" (decision 104). Empty when the flag is about the
   * whole target, and in a flag saved before this field.
   */
  place: optionalText(200).default(""),
  flaggedText: shortText(400),
  reason: shortText(300),
  /**
   * Open until a person settles it. "cleared": the flagged words were
   * confirmed right, and stand (decision 105). "fixed": the words were
   * wrong and were replaced with the house's own (decision 106). The flag
   * keeps the words it was raised on, as the record of what was changed.
   */
  status: z.enum(["open", "cleared", "fixed"]).default("open"),
  clearedBy: FlagClearedBySchema.nullable().default(null),
  clearedAt: IsoDateTimeSchema.nullable().default(null),
});

export const CheckReportSchema = z.object({
  ranAt: IsoDateTimeSchema,
  model: shortText(60),
  flags: z.array(CheckFlagSchema).max(400).default([]),
});

/* The program */

/** The most version stamps a program keeps (src/lib/engine/versions.ts). */
export const PROGRAM_VERSIONS_MAX = 200;

/** The most AI requests one program records: every read, the plan, and every build request with its second attempts. */
export const PROGRAM_USAGE_MAX = 1000;

/**
 * Where a program stands:
 * - unchecked: built and saved, and the checker has not read it yet,
 * - flags_open: checked, with flags still to clear,
 * - ready: checked, with nothing left that blocks sharing,
 * - shared: a link has gone out,
 * - archived: no longer in use.
 */
export const ProgramStatusSchema = z.enum(["unchecked", "flags_open", "ready", "shared", "archived"]);

const ProgramShapeSchema = z.object({
  programId: IdSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
  groupSlug: SlugSchema,
  outletSlug: SlugSchema,
  /** The menus this program was built from. */
  menuIds: z.array(IdSchema).min(1).max(MAX_PLAN_MENUS),
  status: ProgramStatusSchema,
  /** Three sentences, the way a chef would describe the menu. */
  synopsis: shortText(800),
  tracks: z.array(TrackSchema).min(1).max(2),
  /** In the order they are taught. */
  lessons: z.array(LessonSchema).max(LESSONS_MAX).default([]),
  flashcards: z.array(FlashcardSchema).max(FLASHCARDS_MAX).default([]),
  rolePlay: z.array(RolePlayScenarioSchema).max(ROLE_PLAY_MAX).default([]),
  /** One for each lesson. */
  quizzes: z.array(QuizSchema).max(LESSONS_MAX).default([]),
  /** One for each track. */
  exams: z.array(ExamSchema).max(2).default([]),
  serviceNotes: z.array(ServiceNoteSchema).max(200).default([]),
  /** The checker's report. Null until the checker has read this program (decision 99). */
  checkReport: CheckReportSchema.nullable(),
  versions: z.array(VersionStampSchema).min(1).max(PROGRAM_VERSIONS_MAX),
  usage: z.array(AiUsageSchema).max(PROGRAM_USAGE_MAX).default([]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  /** Kept short, for the dashboard. */
  note: optionalText(200).default(""),
});

type ProgramShape = z.infer<typeof ProgramShapeSchema>;

/** True when the checker left a blocker that nobody has cleared. */
function hasOpenBlocker(report: z.infer<typeof CheckReportSchema> | null): boolean {
  return report !== null && report.flags.some((flag) => flag.status === "open" && flag.severity === "blocker");
}

/**
 * The rules that span more than one lesson, quiz, or exam. A program that
 * breaks one could teach an item twice, test an item nobody was taught, or
 * leave a lesson without its quiz.
 */
function programProblems(program: ProgramShape): Problem[] {
  const problems: Problem[] = [];
  const need = (ok: boolean, path: (string | number)[], message: string) => {
    if (!ok) {
      problems.push({ path, message });
    }
  };

  const menuIds = new Set(program.menuIds);
  need(menuIds.size === program.menuIds.length, ["menuIds"], "Each menu is listed once.");

  /* The checker (decision 99) */

  const isChecked = program.checkReport !== null;
  if (program.status !== "archived") {
    need((program.status === "unchecked") === !isChecked, ["status"], "A program is unchecked until the checker has read it, and only until then.");
  }
  if (program.status === "ready" || program.status === "shared") {
    need(!hasOpenBlocker(program.checkReport), ["status"], "A program with an open blocker is not ready and is not shared.");
  }

  // A flag is settled by naming it, so each has its own name. A flag that is cleared or fixed carries its trail (decisions 105 and 106).
  const flagIds = new Set<string>();
  (program.checkReport?.flags ?? []).forEach((flag, flagIndex) => {
    const at = ["checkReport", "flags", flagIndex];
    need(!repeated(flagIds, flag.flagId), [...at, "flagId"], "Every flag has its own identifier.");
    const isClosed = flag.status !== "open";
    need(
      (flag.clearedBy !== null) === isClosed && (flag.clearedAt !== null) === isClosed,
      [...at, "status"],
      "A flag that is cleared or fixed says whose word closed it and when. An open flag says neither.",
    );
  });
  need(new Set(program.tracks).size === program.tracks.length, ["tracks"], "Each track is listed once.");

  /* Lessons */

  // The last lesson that teaches from each menu: where that menu's whole-menu tools belong.
  const lastLessonForMenu = new Map<string, number>();
  program.lessons.forEach((lesson, lessonIndex) => {
    for (const row of lessonRows(lesson)) {
      lastLessonForMenu.set(row.menuId, lessonIndex);
    }
  });

  const lessonIds = new Set<string>();
  const partIds = new Set<string>();
  const rowKeys = new Set<string>();
  const toolKeys = new Set<string>();

  program.lessons.forEach((lesson, lessonIndex) => {
    const at = ["lessons", lessonIndex];
    need(!repeated(lessonIds, lesson.lessonId), [...at, "lessonId"], "Every lesson has its own identifier.");
    need(program.tracks.includes(lesson.track), [...at, "track"], "A lesson's track is one of the program's tracks.");

    lesson.parts.forEach((part, partIndex) => {
      const atPart = [...at, "parts", partIndex];
      need(!repeated(partIds, part.partId), [...atPart, "partId"], "Every part has its own identifier.");

      part.rows.forEach((row, rowIndex) => {
        const atRow = [...atPart, "rows", rowIndex];
        need(menuIds.has(row.menuId), [...atRow, "menuId"], "A row comes from one of the program's menus.");
        need(!repeated(rowKeys, onMenu(row.menuId, row.itemId)), atRow, "A menu item is taught once, in one lesson.");
      });

      const tool = part.tool;
      if (tool !== null) {
        const atTool = [...atPart, "tool"];
        need(menuIds.has(tool.menuId), [...atTool, "menuId"], "A tool comes from one of the program's menus.");
        need(!repeated(toolKeys, onMenu(tool.menuId, tool.toolId)), atTool, "A practice tool appears once.");
        if (tool.sectionId === null) {
          need(
            lastLessonForMenu.get(tool.menuId) === lessonIndex,
            atTool,
            "A tool for a whole menu goes in the last lesson for that menu.",
          );
        }
      }
    });
  });
  need(rowKeys.size <= PROGRAM_ROWS_MAX, ["lessons"], `A program teaches ${PROGRAM_ROWS_MAX} menu items at most.`);

  /* Quizzes: one for each lesson */

  const lessonById = new Map(program.lessons.map((lesson) => [lesson.lessonId, lesson]));
  const quizIds = new Set<string>();
  const quizByLesson = new Map<string, string>();

  program.quizzes.forEach((quiz, quizIndex) => {
    const at = ["quizzes", quizIndex];
    need(!repeated(quizIds, quiz.quizId), [...at, "quizId"], "Every quiz has its own identifier.");

    const lesson = lessonById.get(quiz.lessonId);
    if (lesson === undefined) {
      need(false, [...at, "lessonId"], "A quiz belongs to a lesson in this program.");
      return;
    }
    need(!quizByLesson.has(quiz.lessonId), [...at, "lessonId"], "A lesson has one quiz.");
    quizByLesson.set(quiz.lessonId, quiz.quizId);
    need(quiz.track === lesson.track, [...at, "track"], "A quiz is on its lesson's track.");

    const taught = rowKeysOf(lesson);
    quiz.questions.forEach((question, questionIndex) => {
      need(
        isTaught(askedAbout(question), taught),
        [...at, "questions", questionIndex],
        "A quiz question asks about an item its own lesson teaches.",
      );
    });
  });

  program.lessons.forEach((lesson, lessonIndex) => {
    need(quizByLesson.get(lesson.lessonId) === lesson.quizId, ["lessons", lessonIndex, "quizId"], "Every lesson links to its own quiz.");
  });

  /* Exams: one for each track */

  const examIds = new Set<string>();
  const examTracks = new Set<string>();

  program.exams.forEach((exam, examIndex) => {
    const at = ["exams", examIndex];
    need(!repeated(examIds, exam.examId), [...at, "examId"], "Every exam has its own identifier.");
    need(!repeated(examTracks, exam.track), [...at, "track"], "A track has one exam.");
    need(program.tracks.includes(exam.track), [...at, "track"], "An exam's track is one of the program's tracks.");

    const taught = new Set(
      program.lessons.filter((lesson) => lesson.track === exam.track).flatMap((lesson) => [...rowKeysOf(lesson)]),
    );
    exam.questions.forEach((question, questionIndex) => {
      const atQuestion = [...at, "questions", questionIndex];
      need(question.track === exam.track, [...atQuestion, "track"], "An exam question is on the exam's track.");
      need(isTaught(askedAbout(question), taught), atQuestion, "An exam question asks about an item a lesson on its track teaches.");
    });
  });

  /* Flashcards and role play: nothing is practiced that no lesson teaches */

  const taughtByTrack = new Map<string, Set<string>>();
  for (const lesson of program.lessons) {
    const taught = taughtByTrack.get(lesson.track) ?? new Set<string>();
    rowKeysOf(lesson).forEach((key) => taught.add(key));
    taughtByTrack.set(lesson.track, taught);
  }

  const cardIds = new Set<string>();
  const cardTerms = new Set<string>();
  program.flashcards.forEach((card, cardIndex) => {
    const at = ["flashcards", cardIndex];
    need(!repeated(cardIds, card.cardId), [...at, "cardId"], "Every flashcard has its own identifier.");
    need(!repeated(cardTerms, `${card.track}|${card.termId}`), [...at, "termId"], "A word has one flashcard on a track.");
    const taught = taughtByTrack.get(card.track) ?? new Set<string>();
    card.sources.forEach((source, sourceIndex) => {
      need(isTaught(source, taught), [...at, "sources", sourceIndex], "A flashcard points to items a lesson on its track teaches.");
    });
  });

  const scenarioIds = new Set<string>();
  program.rolePlay.forEach((scenario, scenarioIndex) => {
    const at = ["rolePlay", scenarioIndex];
    need(!repeated(scenarioIds, scenario.scenarioId), [...at, "scenarioId"], "Every role play scenario has its own identifier.");
    const lesson = lessonById.get(scenario.lessonId);
    if (lesson === undefined) {
      need(false, [...at, "lessonId"], "A role play scenario belongs to a lesson in this program.");
      return;
    }
    need(scenario.track === lesson.track, [...at, "track"], "A role play scenario is on its lesson's track.");
    const taught = rowKeysOf(lesson);
    scenario.sources.forEach((source, sourceIndex) => {
      need(isTaught(source, taught), [...at, "sources", sourceIndex], "A role play scenario is about items its own lesson teaches.");
    });
  });

  return problems;
}

/** One program, with every rule checked. */
export const ProgramSchema = ProgramShapeSchema.superRefine((program, context) => {
  for (const problem of programProblems(program)) {
    context.addIssue({ code: "custom", path: problem.path, message: problem.message });
  }
});

export type EditStamp = z.infer<typeof EditStampSchema>;
export type ItemRow = z.infer<typeof ItemRowSchema>;
export type LessonPart = z.infer<typeof LessonPartSchema>;
export type Lesson = z.infer<typeof LessonSchema>;
export type CardBasis = z.infer<typeof CardBasisSchema>;
export type Flashcard = z.infer<typeof FlashcardSchema>;
export type RolePlayScenario = z.infer<typeof RolePlayScenarioSchema>;
export type Quiz = z.infer<typeof QuizSchema>;
export type Exam = z.infer<typeof ExamSchema>;
export type ServiceNote = z.infer<typeof ServiceNoteSchema>;
export type FlagClearedBy = z.infer<typeof FlagClearedBySchema>;
export type CheckFlag = z.infer<typeof CheckFlagSchema>;
export type CheckReport = z.infer<typeof CheckReportSchema>;
export type ProgramStatus = z.infer<typeof ProgramStatusSchema>;
export type Program = z.infer<typeof ProgramSchema>;

/** Flags still open, newest work first for the dashboard. None until the checker has run. */
export function openFlags(program: Program): CheckFlag[] {
  return (program.checkReport?.flags ?? []).filter((flag) => flag.status === "open");
}

/**
 * True when nothing blocks sharing: the checker has read the program, and
 * no blocker is still open. Student links stay locked until then. A program
 * the checker has not read is never shareable (decision 99).
 */
export function isShareable(program: Program): boolean {
  return program.checkReport !== null && !hasOpenBlocker(program.checkReport);
}

/** The current version number, used when saving an edit. */
export function currentVersion(program: Program): number {
  return program.versions.reduce((highest, stamp) => Math.max(highest, stamp.version), 0);
}

/** Total cost of every AI step in this program, in US dollars. */
export function totalCostUsd(program: Program): number {
  return program.usage.reduce((total, entry) => total + entry.costUsd, 0);
}
