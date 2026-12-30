/*
 * Location: menu-standards-app/src/lib/links/reader.ts
 *
 * The reader's copy of a program: what a secret link page is allowed to
 * hold (decision 107). A link page never holds the program itself. It
 * holds this copy, so the things a visitor must never see cannot reach a
 * link page by mistake: the checker's flags, the cost, the version
 * history, who changed what, and anything that points at an admin screen.
 *
 * The copy is built by naming each field it keeps. A field added to the
 * program later stays out of every link until it is named here.
 *
 * What it keeps: the lessons with their practice and questions, the
 * flashcards, the role play, and the exams. For a manager it also keeps
 * the synopsis. An employee's copy has none (decision 85).
 *
 * What it leaves out on purpose:
 * - Allergens. The reader records only what a menu prints, which is never
 *   the whole picture, and how to show them is not settled (decision 100).
 *   A partial list on a server's phone could be taken for a full one.
 * - Edit stamps: whose word a line was fixed on, and when.
 * - Source trails: the menu items each piece was built from. They are for
 *   the checker and for review.
 *
 * A reader's copy is for drawing a page. It is never checked against
 * src/lib/schemas/program.ts and never saved: with its trails emptied it
 * is not a whole program, and is not meant to be.
 *
 * No storage and no browser code. The same program and the same audience
 * always give the same copy.
 */

import type { TermKind, Track } from "@/lib/schemas/common";
import type { PracticeTool } from "@/lib/schemas/practice";
import type { ItemRow, Lesson, LessonPart, Program } from "@/lib/schemas/program";
import type { Question } from "@/lib/schemas/quiz";

/** Who a copy is for. The same two audiences an outlet's links have. */
export type ReaderAudience = "student" | "manager";

/** One question, as a screen draws it: its prompt, its choices, the right one, and the sentence of why. */
export type ReaderQuestion = {
  readonly questionId: string;
  readonly prompt: string;
  readonly options: readonly string[];
  /** The right choice, by position in options, counting from 0. */
  readonly answer: number;
  readonly explanation: string;
};

/** One flashcard: its word, its meaning, its kind, and the menu items it is on. */
export type ReaderCard = {
  readonly cardId: string;
  readonly track: Track;
  readonly kind: TermKind;
  readonly front: string;
  readonly back: string;
  readonly seenOn: readonly string[];
};

export type ReaderScenario = {
  readonly scenarioId: string;
  readonly guestQuestion: string;
  readonly modelAnswer: string;
  /** What a good answer says, as short points. */
  readonly rubric: readonly string[];
};

/** The role play for one lesson, in the order the lessons are taught. */
export type ReaderScenarioGroup = {
  readonly lessonId: string;
  readonly lessonTitle: string;
  readonly scenarios: readonly ReaderScenario[];
};

export type ReaderExam = {
  readonly track: Track;
  /** The pass mark, in percent. */
  readonly passThreshold: number;
  readonly questions: readonly ReaderQuestion[];
};

/** One lesson and the questions of its quiz. The quiz is empty when the program holds none for the lesson. */
export type ReaderLesson = {
  readonly lesson: Lesson;
  readonly quiz: readonly Question[];
};

export type ReaderProgram = {
  readonly tracks: readonly Track[];
  /** In the order they are taught. */
  readonly lessons: readonly ReaderLesson[];
  readonly flashcards: readonly ReaderCard[];
  readonly rolePlay: readonly ReaderScenarioGroup[];
  readonly exams: readonly ReaderExam[];
  /** The three sentences that describe the menus. Null in an employee's copy. */
  readonly synopsis: string | null;
};

/* The pieces, each built by naming what it keeps */

function readerQuestion(question: Question): Question {
  return {
    questionId: question.questionId,
    menuId: question.menuId,
    sectionId: question.sectionId,
    track: question.track,
    topic: question.topic,
    prompt: question.prompt,
    options: [...question.options],
    answer: question.answer,
    explanation: question.explanation,
    basis: question.basis,
    sources: [],
  };
}

function shownQuestion(question: Question): ReaderQuestion {
  return {
    questionId: question.questionId,
    prompt: question.prompt,
    options: [...question.options],
    answer: question.answer,
    explanation: question.explanation,
  };
}

function readerRow(row: ItemRow): ItemRow {
  return {
    menuId: row.menuId,
    sectionId: row.sectionId,
    itemId: row.itemId,
    track: row.track,
    name: row.name,
    plainLine: row.plainLine,
    wordsToKnow: row.wordsToKnow,
    sayIt: row.sayIt,
    price: row.price,
    printed: { name: row.printed.name, description: row.printed.description, price: row.printed.price },
    allergens: [],
    consumerAdvisory: row.consumerAdvisory,
    edit: null,
  };
}

/** A practice tool is built by code from the menu's own facts (decision 74), and all of it is drawn. Only its trail is dropped. */
function readerTool(tool: PracticeTool): PracticeTool {
  return { ...tool, sources: [] };
}

function readerPart(part: LessonPart): LessonPart {
  return {
    partId: part.partId,
    heading: part.heading,
    paragraphs: [...part.paragraphs],
    rows: part.rows.map(readerRow),
    tool: part.tool === null ? null : readerTool(part.tool),
    sources: [],
    edit: null,
  };
}

function readerLesson(lesson: Lesson): Lesson {
  return {
    lessonId: lesson.lessonId,
    track: lesson.track,
    title: lesson.title,
    startHere: [...lesson.startHere],
    parts: lesson.parts.map(readerPart),
    check: lesson.check.map(readerQuestion),
    quizId: lesson.quizId,
    edit: null,
  };
}

/** The reader's copy of a program, for one audience. */
export function readerProgram(program: Program, audience: ReaderAudience): ReaderProgram {
  const quizByLesson = new Map(program.quizzes.map((quiz) => [quiz.lessonId, quiz.questions]));

  const lessons = program.lessons.map((lesson) => ({
    lesson: readerLesson(lesson),
    quiz: (quizByLesson.get(lesson.lessonId) ?? []).map(readerQuestion),
  }));

  const flashcards = program.flashcards.map((card) => ({
    cardId: card.cardId,
    track: card.track,
    kind: card.kind,
    front: card.front,
    back: card.back,
    seenOn: [...card.seenOn],
  }));

  // Scenarios are grouped under the lesson each one practices, in the order the lessons are taught.
  const rolePlay = program.lessons.flatMap((lesson) => {
    const scenarios = program.rolePlay.filter((scenario) => scenario.lessonId === lesson.lessonId);
    return scenarios.length === 0
      ? []
      : [
          {
            lessonId: lesson.lessonId,
            lessonTitle: lesson.title,
            scenarios: scenarios.map((scenario) => ({
              scenarioId: scenario.scenarioId,
              guestQuestion: scenario.guestQuestion,
              modelAnswer: scenario.modelAnswer,
              rubric: [...scenario.rubric],
            })),
          },
        ];
  });

  const exams = program.exams.map((exam) => ({
    track: exam.track,
    passThreshold: exam.passThreshold,
    questions: exam.questions.map(shownQuestion),
  }));

  return {
    tracks: [...program.tracks],
    lessons,
    flashcards,
    rolePlay,
    exams,
    synopsis: audience === "manager" ? program.synopsis : null,
  };
}
