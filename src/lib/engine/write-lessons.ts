/*
 * Location: menu-standards-app/src/lib/engine/write-lessons.ts
 *
 * The lesson writer (decisions 81 and 93). Turns menus that were already
 * read into finished lessons and their quizzes. Code does the work and
 * holds the rules (lessons.ts). The AI is asked for two narrow things:
 *
 * 1. The lesson list: which sections of a menu belong in one lesson
 *    (build-lesson-list.md). Skipped when there is nothing to decide.
 * 2. The sentences of each lesson, as two jobs with their own instructions
 *    and their own model settings (decision 102, src/lib/ai/models.ts):
 *    a. The item cards (build-cards.md): under each item, what it is, the
 *       printed words explained, and one thing to say to a guest.
 *    b. The story (build-course.md): "Start here" and the teaching in each
 *       part. It is written second, with the cards in its brief, so it
 *       never repeats them.
 *    Both jobs share one set of rules on truth and wording
 *    (build-lesson-base.md). That is two requests for each lesson.
 *
 * Every answer is checked in code before it is used, and a failed check
 * earns one corrected attempt (decision 42). What happens after that
 * depends on the kind of problem (decision 95):
 * - A stop problem is about truth, safety, or the lesson being whole. The
 *   lesson stops and the reason is kept.
 * - A style miss is about how the writing reads, such as a long sentence.
 *   The lesson is kept, and each miss is returned as a note for the Admin.
 *   A style miss never costs a lesson.
 *
 * One lesson stopping never stops the others: the result lists what was
 * written, what was written with notes, and what was not, and the caller
 * decides what each means. The cost of every request is returned,
 * including requests that failed.
 *
 * A second attempt costs time and money, so the result also says why each
 * first attempt was sent back: the problems the check found. That is how a
 * rule the writer keeps missing gets noticed and its instructions fixed.
 *
 * The writer never sees an uploaded file, only what the reader recorded
 * and what code worked out from it (decision 10). That text is still
 * untrusted: it travels as data, apart from the instructions, and nothing
 * in it can change the answer shape or hand the model a tool (client.ts).
 *
 * This file never touches storage. Server only: it uses the OpenAI key.
 */

import { AiStepError, askForJson } from "@/lib/ai/client";
import { composePrompt, loadPrompt } from "@/lib/ai/prompts";
import { inTurn, wasAnswered } from "@/lib/engine/ask-list";
import {
  cardBrief,
  CardWritingSchema,
  checkCardWriting,
  checkLessonList,
  checkLessonWriting,
  gatherMaterial,
  type HouseWord,
  houseWordsOf,
  type ItemCards,
  type KeptCards,
  type KeptLesson,
  layOutLessons,
  type LessonLayout,
  lessonListBrief,
  LessonListAnswerSchema,
  type LessonUnit,
  LessonWritingSchema,
  type MenuMaterial,
  obviousLessonList,
  quizFor,
  storyBrief,
} from "@/lib/engine/lessons";
import type { AiUsage } from "@/lib/schemas/common";
import type { Menu } from "@/lib/schemas/menu";
import type { Lesson, Quiz } from "@/lib/schemas/program";

/**
 * How many lessons are written at the same time. Enough to be quick, few
 * enough to stay inside OpenAI's rate limits. It was 3 when a lesson was
 * one request. A lesson is now two, one after the other, and the second
 * thinks harder (decision 102), so one more keeps a large menu's lessons
 * inside the time a build step is allowed (src/app/api/build/route.ts).
 */
const LESSONS_AT_ONCE = 4;

/** A lesson, or a whole menu's lesson list, that could not be made. */
export type LessonFailure = {
  /** The menu headings involved, as printed. Empty when the lesson list itself failed. */
  readonly sections: readonly string[];
  readonly reason: string;
  /** The problems that sent the first attempt back. Empty when no answer reached the check. */
  readonly sentBack: readonly string[];
  /** True when OpenAI could not be reached or is not set up, so nothing came back to check. Writing it again may work. */
  readonly unreached: boolean;
};

/** The style misses left in a lesson that was kept (decision 95), each as a sentence for the Admin. */
export type LessonNotes = {
  readonly lessonId: string;
  readonly notes: readonly string[];
};

/** Why a lesson that was written needed a second attempt: the problems found in its first. */
export type LessonRetry = {
  readonly lessonId: string;
  readonly problems: readonly string[];
};

/** What happened for one menu, in the order its lessons are taught. */
export type MenuLessons = {
  readonly menuId: string;
  readonly fileName: string;
  readonly lessonIds: readonly string[];
  /** One entry for each lesson that was kept with style misses. Empty when every lesson came back clean. */
  readonly styleNotes: readonly LessonNotes[];
  /** One entry for each lesson written on its second attempt. Empty when every lesson passed the first time. */
  readonly retries: readonly LessonRetry[];
  /** Sections that could not be taught, and why (lessons.ts). */
  readonly leftOut: readonly string[];
  /** Tools that did not fit in a lesson's 12 parts. */
  readonly toolsLeftOut: number;
  readonly failures: readonly LessonFailure[];
};

export type WriteLessonsResult = {
  /** In teaching order: menu by menu, as given. */
  readonly lessons: Lesson[];
  /** One for each lesson written. */
  readonly quizzes: Quiz[];
  readonly menus: MenuLessons[];
  /** Every AI request made, failed ones included. */
  readonly usage: AiUsage[];
};

export type WriteLessonsInput = {
  /** The menus to teach, in teaching order. One read of each menu file (decision 76). */
  readonly menus: readonly Menu[];
  /** House words with the manager's answers from the plan. Without it, the reader's own record is used. */
  readonly houseWords?: readonly HouseWord[];
  /**
   * Identifiers already used in the program: every lesson, quiz, and part
   * written so far. A build that writes one menu at a time (build.ts)
   * passes these, so no identifier is ever used twice.
   */
  readonly takenIds?: readonly string[];
  /** Called with a short note as each step finishes, so a long run is not silent. */
  readonly onProgress?: (note: string) => void;
};

/** The reason a step failed, in words for the person running the build. */
function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The lesson list for one menu: worked out by code when there is nothing to decide, otherwise proposed by the AI and checked. */
async function lessonListFor(material: MenuMaterial, usage: AiUsage[]): Promise<LessonUnit[][]> {
  const obvious = obviousLessonList(material);
  if (obvious !== null) {
    return obvious;
  }
  const answer = await askForJson({
    step: "builder",
    instructions: await loadPrompt("build-lesson-list"),
    content: [{ kind: "text", text: lessonListBrief(material) }],
    answerShape: LessonListAnswerSchema,
    answerName: "lesson_list",
    check: (proposed) => checkLessonList(material, proposed),
  });
  usage.push(...answer.usage);
  return answer.value;
}

type Written =
  | { readonly lesson: Lesson; readonly quiz: Quiz; readonly notes: readonly string[]; readonly sentBack: readonly string[] }
  | { readonly failure: LessonFailure };

/** The cards for one lesson, or why they could not be written. */
type WrittenCards =
  | { readonly cards: ItemCards; readonly notes: readonly string[]; readonly sentBack: readonly string[] }
  | { readonly failure: LessonFailure };

/** The menu headings a lesson teaches, as printed, for a failure's report. */
function sectionsOf(layout: LessonLayout): string[] {
  return layout.parts.flatMap((part) => (part.sectionName === null ? [] : [part.sectionName]));
}

/** The first job: the card under each item (decision 102). */
async function writeCards(layout: LessonLayout, houseWords: readonly HouseWord[], usage: AiUsage[]): Promise<WrittenCards> {
  // What the check below finds, held in an object so it can fill them in: the newest attempt whose only
  // problems were style misses, and the problems that sent the first attempt back.
  const held: { kept: KeptCards | null; sentBack: readonly string[] | null } = { kept: null, sentBack: null };
  try {
    const answer = await askForJson({
      step: "item_cards",
      instructions: await composePrompt(["build-cards", "build-lesson-base"]),
      content: [{ kind: "text", text: cardBrief(layout, houseWords) }],
      answerShape: CardWritingSchema,
      answerName: "item_cards",
      check: (writing) => {
        const result = checkCardWriting(layout, writing);
        if (!result.ok) {
          held.sentBack ??= result.problems;
          held.kept = result.kept ?? held.kept;
        }
        return result;
      },
    });
    usage.push(...answer.usage);
    return { cards: answer.value, notes: [], sentBack: held.sentBack ?? [] };
  } catch (error) {
    if (error instanceof AiStepError) {
      usage.push(...error.usage);
    }
    // Cards that are true, safe, and whole are kept with their style misses listed, never thrown away (decision 95).
    if (held.kept !== null) {
      return { cards: held.kept.cards, notes: held.kept.notes, sentBack: held.sentBack ?? [] };
    }
    const reason = `The item cards could not be written. ${reasonOf(error)}`;
    return { failure: { sections: sectionsOf(layout), reason, sentBack: held.sentBack ?? [], unreached: !wasAnswered(error) } };
  }
}

/** One lesson: its cards first, then its story, written with the cards in hand. */
async function writeOne(layout: LessonLayout, houseWords: readonly HouseWord[], usage: AiUsage[]): Promise<Written> {
  const carded = await writeCards(layout, houseWords, usage);
  if ("failure" in carded) {
    return carded;
  }
  const held: { kept: KeptLesson | null; sentBack: readonly string[] | null } = { kept: null, sentBack: null };
  // What the Admin is told covers both jobs: the cards' notes first, then the story's.
  const notes = (story: readonly string[]) => [...carded.notes, ...story];
  const sentBack = () => [...carded.sentBack, ...(held.sentBack ?? [])];
  try {
    const answer = await askForJson({
      step: "lesson_story",
      instructions: await composePrompt(["build-course", "build-lesson-base"]),
      content: [{ kind: "text", text: storyBrief(layout, houseWords, carded.cards) }],
      answerShape: LessonWritingSchema,
      answerName: "lesson_writing",
      check: (writing) => {
        const result = checkLessonWriting(layout, carded.cards, writing);
        if (!result.ok) {
          held.sentBack ??= result.problems;
          held.kept = result.kept ?? held.kept;
        }
        return result;
      },
    });
    usage.push(...answer.usage);
    return { lesson: answer.value, quiz: quizFor(layout), notes: notes([]), sentBack: sentBack() };
  } catch (error) {
    if (error instanceof AiStepError) {
      usage.push(...error.usage);
    }
    // A lesson that is true, safe, and whole is kept with its style misses listed, never thrown away (decision 95).
    if (held.kept !== null) {
      return { lesson: held.kept.lesson, quiz: quizFor(layout), notes: notes(held.kept.notes), sentBack: sentBack() };
    }
    return { failure: { sections: sectionsOf(layout), reason: reasonOf(error), sentBack: sentBack(), unreached: !wasAnswered(error) } };
  }
}

/**
 * Writes the lessons and quizzes for a set of menus. Never throws for a
 * lesson that fails: the failure is returned with its reason, beside
 * everything that was written.
 */
export async function writeLessons(input: WriteLessonsInput): Promise<WriteLessonsResult> {
  const houseWords = input.houseWords ?? houseWordsOf(input.menus);
  const progress = input.onProgress ?? (() => undefined);
  const usage: AiUsage[] = [];
  const usedIds = new Set<string>(input.takenIds ?? []);
  const lessons: Lesson[] = [];
  const quizzes: Quiz[] = [];
  const menus: MenuLessons[] = [];

  for (const menu of input.menus) {
    const material = gatherMaterial(menu);
    const failures: LessonFailure[] = [];
    const lessonIds: string[] = [];
    const styleNotes: LessonNotes[] = [];
    const retries: LessonRetry[] = [];
    let toolsLeftOut = 0;

    let layouts: LessonLayout[] = [];
    try {
      layouts = layOutLessons(material, await lessonListFor(material, usage), usedIds);
    } catch (error) {
      if (error instanceof AiStepError) {
        usage.push(...error.usage);
      }
      failures.push({ sections: [], reason: `The lesson list could not be made. ${reasonOf(error)}`, sentBack: [], unreached: !wasAnswered(error) });
    }
    const fileName = menu.sourceFile.fileName;
    progress(`${fileName}: ${layouts.length === 1 ? "1 lesson" : `${layouts.length} lessons`} to write`);

    let finished = 0;
    const written = await inTurn(layouts, LESSONS_AT_ONCE, async (layout) => {
      const result = await writeOne(layout, houseWords, usage);
      finished += 1;
      const outcome = "failure" in result ? "stopped" : result.notes.length > 0 ? "written, with style notes" : "written";
      progress(`${fileName}: ${finished} of ${layouts.length} ${outcome}`);
      return result;
    });
    written.forEach((result, index) => {
      toolsLeftOut += layouts[index]?.toolsLeftOut ?? 0;
      if ("failure" in result) {
        failures.push(result.failure);
      } else {
        lessons.push(result.lesson);
        quizzes.push(result.quiz);
        lessonIds.push(result.lesson.lessonId);
        if (result.notes.length > 0) {
          styleNotes.push({ lessonId: result.lesson.lessonId, notes: result.notes });
        }
        if (result.sentBack.length > 0) {
          retries.push({ lessonId: result.lesson.lessonId, problems: result.sentBack });
        }
      }
    });

    menus.push({
      menuId: menu.menuId,
      fileName,
      lessonIds,
      styleNotes,
      retries,
      leftOut: material.leftOut,
      toolsLeftOut,
      failures,
    });
  }

  return { lessons, quizzes, menus, usage };
}
