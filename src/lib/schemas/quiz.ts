/*
 * Location: menu-standards-app/src/lib/schemas/quiz.ts
 *
 * One quiz question (decision 74). Every question has one format: a plain
 * question, two to four choices, one right answer, and one sentence that
 * says why. The same question shape serves the lesson checks, the quizzes
 * along the 30 days, and the exam.
 *
 * Questions are built by code from a menu's own facts (see
 * quiz-templates.ts), never written by an AI, so every answer can be
 * traced to a line of the menu. Each question records the menu items it
 * came from.
 *
 * This file only describes the shape and the rules a question must meet.
 * It does no building and touches no storage, so it stays portable.
 */

import { z } from "zod";

import { IdSchema, shortText, SourceRefSchema, TrackSchema } from "./common";
import { DetailSourceSchema } from "./menu";
import { folded } from "./practice";

/* Limits */

/** The longest question. Room for a line quoted from the menu. */
export const QUESTION_PROMPT_MAX = 240;

/** The longest choice. A phone cannot hold more on one button. */
export const QUESTION_OPTION_MAX = 120;

/** The longest explanation shown after an answer. */
export const QUESTION_EXPLANATION_MAX = 240;

/** The most menu items one question may draw on. */
export const QUESTION_SOURCES_MAX = 12;

/** The most questions one menu may carry. */
export const QUESTIONS_MAX = 600;

/**
 * What a question tests. A quiz mixes topics, and every quiz carries a
 * price question when the menu has one (decision 74).
 */
export const QuestionTopicSchema = z.enum([
  "price",
  "grape",
  "winery",
  "country",
  "spirit",
  "brand",
  "serve",
  "menu_line",
  "advisory",
]);

/** One multiple-choice question, with every rule checked. */
export const QuestionSchema = z
  .object({
    /** Assigned by code. The same menu always gives the same identifiers. */
    questionId: IdSchema,
    menuId: IdSchema,
    /** The menu section the question is about, or null for the whole menu. */
    sectionId: IdSchema.nullable(),
    track: TrackSchema,
    topic: QuestionTopicSchema,
    prompt: shortText(QUESTION_PROMPT_MAX),
    options: z.array(shortText(QUESTION_OPTION_MAX)).min(2).max(4),
    /** The right choice, by position in options, counting from 0. */
    answer: z.number().int().nonnegative(),
    /** One plain sentence shown after the answer, right or wrong. */
    explanation: shortText(QUESTION_EXPLANATION_MAX),
    /**
     * "printed" when the answer is printed on the menu. "known" when it
     * rests on wine or spirits knowledge the menu does not print
     * (decision 70), so a reviewer can see which questions to look at first.
     */
    basis: DetailSourceSchema,
    /** The menu items the question was built from. */
    sources: z.array(SourceRefSchema).min(1).max(QUESTION_SOURCES_MAX),
  })
  .superRefine((question, context) => {
    if (question.answer >= question.options.length) {
      context.addIssue({ code: "custom", path: ["answer"], message: "The answer names a choice that does not exist." });
    }
    if (new Set(question.options.map(folded)).size !== question.options.length) {
      context.addIssue({ code: "custom", path: ["options"], message: "Every choice must be different." });
    }
  });

/** Every question built for one menu. */
export const QuestionsSchema = z.array(QuestionSchema).max(QUESTIONS_MAX);

export type QuestionTopic = z.infer<typeof QuestionTopicSchema>;
export type Question = z.infer<typeof QuestionSchema>;