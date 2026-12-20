/*
 * Location: menu-standards-app/src/components/formats/asked.ts
 *
 * Cuts a question down to what a screen shows: its prompt, its choices,
 * the right one, and the sentence of why. A question's record also holds
 * the menu items it was built from and other notes for the checker. Those
 * stay on the server, so a page carries no more than it draws.
 *
 * A plain file with no hooks, so the server pages and the lesson layout
 * can both use it.
 */

import type { Question } from "@/lib/schemas/quiz";

import type { AskedQuestion } from "./QuestionSet";

export function asked(questions: readonly Question[]): AskedQuestion[] {
  return questions.map((question) => ({
    questionId: question.questionId,
    prompt: question.prompt,
    options: question.options,
    answer: question.answer,
    explanation: question.explanation,
  }));
}
