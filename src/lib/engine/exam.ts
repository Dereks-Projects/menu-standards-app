/*
 * Location: menu-standards-app/src/lib/engine/exam.ts
 *
 * The exam: a gate at the end of a track, one for food and one for
 * beverage (decision 97). No AI is used. Every question was already built
 * by code from the menu's own facts (quiz-templates.ts, decision 74), so
 * the answers can be trusted.
 *
 * How an exam is drawn:
 * - About six questions for every ten items the track teaches, from 5 to
 *   40 (decision 68). A real build passes the number the manager approved
 *   on the plan, and the exam holds that many when the menus give enough.
 * - Every question asks about an item a lesson on that track teaches. A
 *   section the lessons left out is never examined.
 * - Each lesson gives its share, by how many items it teaches, so no lesson
 *   is skipped and none crowds the others out.
 * - Within a lesson the topics are mixed, and a price question is always
 *   included when there is one (pickQuiz, decision 74).
 * - The same menus and lessons always draw the same exam.
 *
 * A track with fewer than five questions to draw from gets no exam, and the
 * reason is returned.
 *
 * Like the rest of the engine, this file never touches storage.
 */

import { pickQuiz } from "@/lib/engine/quiz-templates";
import type { Track } from "@/lib/schemas/common";
import { DEFAULT_PASS_THRESHOLD } from "@/lib/schemas/plan";
import { askedAbout, type Exam, EXAM_QUESTIONS_MAX, EXAM_QUESTIONS_MIN, ExamSchema, type Lesson, lessonRows } from "@/lib/schemas/program";
import type { Question } from "@/lib/schemas/quiz";

/* Settings */

/** Questions for every item a track teaches: about six for every ten (decision 68). */
const QUESTIONS_PER_ITEM = 0.6;

/** The most questions in one exam (decision 68). program.ts would hold more. */
const EXAM_QUESTIONS_MOST = 40;

const TRACKS: readonly Track[] = ["food", "beverage"];

const TRACK_NAMES: Readonly<Record<Track, string>> = { food: "Food", beverage: "Beverage" };

export type ExamsResult = {
  /** One exam for each track that has enough questions, food first. */
  readonly exams: readonly Exam[];
  /** A track that got no exam, and why, in words for the person running the build. */
  readonly leftOut: readonly string[];
};

function questionKey(question: Question): string {
  return `${question.menuId}|${question.questionId}`;
}

/** How many questions a track's exam gets when no plan says: about six for every ten items, from 5 to 40, the plan's own rule (plan.ts). */
function questionsFor(items: number): number {
  return Math.min(Math.max(Math.ceil(items * QUESTIONS_PER_ITEM), EXAM_QUESTIONS_MIN), EXAM_QUESTIONS_MOST);
}

/**
 * Builds the exams for a program. "questions" is every question code built
 * for the program's menus (gatherMaterial in lessons.ts). The pass mark
 * comes from the plan, and is 80 percent unless the manager changed it.
 * "targets" is how many questions each track's exam gets, from the
 * approved plan. Left out, the plan's own rule is used.
 */
export function buildExams(
  lessons: readonly Lesson[],
  questions: readonly Question[],
  passThreshold: number = DEFAULT_PASS_THRESHOLD,
  targets: Readonly<Partial<Record<Track, number>>> = {},
): ExamsResult {
  const exams: Exam[] = [];
  const leftOut: string[] = [];

  for (const track of TRACKS) {
    const onTrack = lessons.filter((lesson) => lesson.track === track);
    const items = onTrack.reduce((sum, lesson) => sum + lessonRows(lesson).length, 0);
    if (items === 0) {
      continue;
    }

    // Each lesson's questions: the ones that ask about an item it teaches.
    const pools = onTrack.map((lesson) => {
      const taught = new Set(lessonRows(lesson).map((row) => `${row.menuId}|${row.itemId}`));
      const pool = questions.filter((question) => {
        const source = askedAbout(question);
        return question.track === track && source !== null && source.menuId !== null && taught.has(`${source.menuId}|${source.id}`);
      });
      return { lesson, items: taught.size, pool };
    });
    const available = pools.reduce((sum, entry) => sum + entry.pool.length, 0);
    if (available < EXAM_QUESTIONS_MIN) {
      leftOut.push(`${TRACK_NAMES[track]} has no exam: the menus give ${available} questions, and an exam needs ${EXAM_QUESTIONS_MIN}.`);
      continue;
    }
    const target = Math.max(Math.trunc(targets[track] ?? questionsFor(items)), EXAM_QUESTIONS_MIN);
    const wanted = Math.min(target, EXAM_QUESTIONS_MAX, available);

    // Each lesson's share by size, never more than it has. Whatever is still owed goes to the lessons with questions to spare.
    const shares = pools.map((entry) => Math.min(Math.floor((wanted * entry.items) / items), entry.pool.length));
    let owed = wanted - shares.reduce((sum, share) => sum + share, 0);
    while (owed > 0) {
      const spare = pools
        .map((entry, index) => ({ index, spare: entry.pool.length - (shares[index] ?? 0), fill: (shares[index] ?? 0) / entry.items }))
        .filter((entry) => entry.spare > 0)
        .sort((a, b) => a.fill - b.fill)[0];
      if (spare === undefined) {
        break;
      }
      shares[spare.index] = (shares[spare.index] ?? 0) + 1;
      owed -= 1;
    }

    const picked: Question[] = [];
    const seen = new Set<string>();
    pools.forEach((entry, index) => {
      for (const question of pickQuiz(entry.pool, shares[index] ?? 0, `exam|${track}|${entry.lesson.lessonId}`)) {
        if (!seen.has(questionKey(question))) {
          seen.add(questionKey(question));
          picked.push(question);
        }
      }
    });

    const exam = ExamSchema.safeParse({ examId: `exam-${track}`, track, passThreshold, questions: picked });
    if (exam.success) {
      exams.push(exam.data);
    } else {
      leftOut.push(`${TRACK_NAMES[track]} has no exam: ${exam.error.issues[0]?.message ?? "it does not fit the exam's shape"}.`);
    }
  }

  return { exams, leftOut };
}
