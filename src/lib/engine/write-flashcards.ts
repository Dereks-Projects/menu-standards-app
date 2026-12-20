/*
 * Location: menu-standards-app/src/lib/engine/write-flashcards.ts
 *
 * Builds a program's flashcards (decision 97). Most of the work is code
 * (flashcards.ts): which words get a card, and every card whose back
 * already exists. The AI writes only the backs that are left, a group of
 * words at a time, and code judges each one (ask-list.ts).
 *
 * One bad card never costs the others. A card with a problem of truth or
 * safety is left out, with the reason. A style miss stays with its card as
 * a note. A word the writer did not know gets no card and is listed, so it
 * can become a question for the manager (decision 87).
 *
 * This file calls the AI, so it runs on the server only. It never touches
 * storage: the caller decides where the cards go.
 */

import { loadPrompt } from "@/lib/ai/prompts";
import { askForList, inTurn } from "@/lib/engine/ask-list";
import {
  CARDS_EACH_REQUEST,
  type CardPlan,
  flashcardBrief,
  FlashcardWritingSchema,
  judgeCards,
  type PlacedCard,
  planFlashcards,
  type WaitingWord,
} from "@/lib/engine/flashcards";
import { type HouseWord, houseWordsOf } from "@/lib/engine/lessons";
import type { AiUsage } from "@/lib/schemas/common";
import type { Menu } from "@/lib/schemas/menu";
import type { Flashcard, Lesson } from "@/lib/schemas/program";

/** Groups of words sent to the writer at the same time. Kept low so one build cannot flood the OpenAI account. */
const GROUPS_AT_ONCE = 3;

export type WriteFlashcardsInput = {
  readonly menus: readonly Menu[];
  /** The program's lessons. A word gets a card only when it sits on an item a lesson teaches. */
  readonly lessons: readonly Lesson[];
  /** House words with the manager's answers from the plan. Left out, the reader's own record is used, and unanswered words wait. */
  readonly houseWords?: readonly HouseWord[];
  /** Told what is happening, one plain line at a time. */
  readonly onProgress?: (message: string) => void;
};

/** A card that was kept with style misses in it (decision 95). */
export type CardNotes = { readonly cardId: string; readonly word: string; readonly notes: readonly string[] };

export type WriteFlashcardsResult = {
  /** Every card, in the order the lessons teach their items. */
  readonly flashcards: readonly Flashcard[];
  /** How many backs came from a lesson, from the writer, and from the manager. */
  readonly counts: { readonly lesson: number; readonly writer: number; readonly manager: number };
  /** House words with no answer from the manager yet. They have no card. */
  readonly waiting: readonly WaitingWord[];
  /** Words that got no card, and why, in words for the person running the build. */
  readonly leftOut: readonly string[];
  readonly styleNotes: readonly CardNotes[];
  /** Why any group of words was sent back to the writer: the problems found in its first attempt. */
  readonly sentBack: readonly string[];
  /** How many requests the writer was sent, and how many of them brought back no answer at all, as when OpenAI cannot be reached. */
  readonly requests: number;
  readonly unanswered: number;
  readonly usage: readonly AiUsage[];
};

export async function writeFlashcards(input: WriteFlashcardsInput): Promise<WriteFlashcardsResult> {
  const progress = input.onProgress ?? (() => undefined);
  const plan = planFlashcards(input.menus, input.lessons, input.houseWords ?? houseWordsOf(input.menus));

  const groups: CardPlan[][] = [];
  for (let start = 0; start < plan.toWrite.length; start += CARDS_EACH_REQUEST) {
    groups.push(plan.toWrite.slice(start, start + CARDS_EACH_REQUEST));
  }
  progress(`Flashcards: ${plan.ready.length} need no writing, ${plan.toWrite.length} to write in ${groups.length} requests`);

  const placed: PlacedCard[] = [...plan.ready];
  const leftOut: string[] = [...plan.leftOut];
  const styleNotes: CardNotes[] = [];
  const sentBack: string[] = [];
  const usage: AiUsage[] = [];
  let unanswered = 0;

  if (groups.length > 0) {
    const instructions = await loadPrompt("build-flashcards");
    let finished = 0;
    const written = await inTurn(groups, GROUPS_AT_ONCE, async (group) => {
      const result = await askForList({
        step: "builder",
        instructions,
        brief: flashcardBrief(group),
        answerShape: FlashcardWritingSchema,
        answerName: "flashcard_writing",
        count: group.length,
        judge: (answer) => judgeCards(group, answer),
      });
      finished += 1;
      progress(`Flashcards: ${finished} of ${groups.length} requests done`);
      return result;
    });
    written.forEach((result, index) => {
      const group = groups[index] ?? [];
      usage.push(...result.usage);
      sentBack.push(...result.sentBack);
      unanswered += result.answered ? 0 : 1;
      for (const piece of result.kept) {
        placed.push(piece.value);
        if (piece.notes.length > 0) {
          styleNotes.push({ cardId: piece.value.card.cardId, word: piece.value.card.front, notes: piece.notes });
        }
      }
      for (const piece of result.leftOut) {
        const word = group[piece.number - 1]?.front ?? `word ${piece.number}`;
        leftOut.push(`"${word}" got no card: ${piece.reasons.join(" ")}`);
      }
    });
  }

  const flashcards = placed.sort((a, b) => a.order - b.order).map((entry) => entry.card);
  const count = (basis: Flashcard["basis"]) => flashcards.filter((card) => card.basis === basis).length;
  return {
    flashcards,
    counts: { lesson: count("lesson"), writer: count("writer"), manager: count("manager") },
    waiting: plan.waiting,
    leftOut,
    styleNotes,
    sentBack,
    requests: groups.length,
    unanswered,
    usage,
  };
}
