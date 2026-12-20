/*
 * Location: menu-standards-app/src/lib/engine/ask-list.ts
 *
 * Asks an AI step for a numbered list of short pieces of writing, such as
 * the backs of flashcards or role play scenarios, and keeps every piece
 * that is fit to use.
 *
 * The flashcard writer and the role play writer both work this way
 * (decision 97), so the rules live here once:
 *
 * - Code judges each piece on its own. One bad piece never costs the
 *   others.
 * - Problems come in two kinds (decision 95). A stop problem is about
 *   truth or safety, such as a price the menu does not print. A style miss
 *   is about how the writing reads, such as a long sentence.
 * - When any piece has a problem, the whole list goes back to the writer
 *   once, with the problems named (decision 42).
 * - After that, every piece without a stop problem is kept. A style miss
 *   stays with its piece as a note for the Admin. A piece that still has a
 *   stop problem is left out, with the reason.
 * - For each piece the best attempt wins: a piece that was fine the first
 *   time is not lost because the second attempt got it wrong.
 * - The cost of every request is returned, including requests that failed.
 *
 * This file never touches storage and knows nothing about menus. What a
 * piece is, and what is wrong with it, is decided by the "judge" the caller
 * supplies.
 */

import type { z } from "zod";

import { AiStepError, askForJson } from "@/lib/ai/client";
import type { AiStep, AiUsage } from "@/lib/schemas/common";

/** The most problems sent back to the writer for one corrected attempt. */
const MAX_PROBLEMS = 12;

/** What code found in one piece the writer returned. */
export type Judged<T> = {
  /** Which piece this is, counting from 1, as the brief numbered it. */
  readonly number: number;
  /** The finished piece, or null when it cannot be used. */
  readonly value: T | null;
  /** Problems of truth or safety. Any one of these means the piece is not kept. */
  readonly stops: readonly string[];
  /** Style misses. The piece is kept, and these stay with it as notes. */
  readonly styles: readonly string[];
  /**
   * Set when the writer chose not to write this piece, for a reason that is
   * not a mistake: it did not know the word. The piece is left out and the
   * writer is not sent back for it.
   */
  readonly declined?: string;
};

/** One piece that was kept, with any style misses still in it. */
export type KeptPiece<T> = { readonly number: number; readonly value: T; readonly notes: readonly string[] };

/** One piece that was left out, and why. */
export type LeftOutPiece = { readonly number: number; readonly reasons: readonly string[] };

export type ListResult<T> = {
  readonly kept: readonly KeptPiece<T>[];
  readonly leftOut: readonly LeftOutPiece[];
  /** The problems that sent the first attempt back. Empty when it passed the first time. */
  readonly sentBack: readonly string[];
  /** False when OpenAI could not be reached or is not set up, so nothing came back to judge. Asking again may work. */
  readonly answered: boolean;
  readonly usage: readonly AiUsage[];
};

export type AskForListOptions<S extends z.ZodType, T> = {
  readonly step: AiStep;
  /** The step's Markdown instructions (see prompts.ts). */
  readonly instructions: string;
  /** What the writer works from. Menu text inside it is data, never instructions. */
  readonly brief: string;
  readonly answerShape: S;
  readonly answerName: string;
  /** How many pieces the brief asks for, numbered from 1. */
  readonly count: number;
  /** Judges every piece in one answer. A number it does not return counts as missing. */
  readonly judge: (answer: z.output<S>) => readonly Judged<T>[];
};

/** True when a new judgment of a piece should replace the one already held. */
function isBetter<T>(found: Judged<T>, held: Judged<T> | undefined): boolean {
  if (held === undefined || held.value === null) {
    return true;
  }
  return found.value !== null && found.styles.length <= held.styles.length;
}

/** Runs a job for each entry, a few at a time, and keeps the results in order. */
export async function inTurn<T, R>(entries: readonly T[], atOnce: number, job: (entry: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < entries.length) {
      const index = next;
      next += 1;
      const entry = entries[index];
      if (entry !== undefined) {
        results[index] = await job(entry);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, entries.length) }, () => worker()));
  return results;
}

/**
 * True when a failed request still got an answer from the model: one it
 * refused, cut short, or got wrong twice. False when no answer came back at
 * all, because OpenAI could not be reached, is not set up, or something
 * else broke on the way. Only then is asking again worth it.
 */
export function wasAnswered(error: unknown): boolean {
  return error instanceof AiStepError && error.kind !== "request_failed" && error.kind !== "not_configured";
}

/**
 * Asks for the list, sends it back once if anything is wrong, and returns
 * every piece that can be used. It never throws for a bad answer: a list
 * that could not be written at all comes back with every piece left out and
 * the reason.
 */
export async function askForList<S extends z.ZodType, T>(options: AskForListOptions<S, T>): Promise<ListResult<T>> {
  // What the check below finds, held in an object so it can fill them in.
  const held: { best: Map<number, Judged<T>>; sentBack: readonly string[] | null } = { best: new Map(), sentBack: null };
  const usage: AiUsage[] = [];
  let failure: string | null = null;
  let answered = true;

  try {
    const answer = await askForJson({
      step: options.step,
      instructions: options.instructions,
      content: [{ kind: "text", text: options.brief }],
      answerShape: options.answerShape,
      answerName: options.answerName,
      check: (raw) => {
        const stops: string[] = [];
        const styles: string[] = [];
        const seen = new Set<number>();
        for (const found of options.judge(raw)) {
          if (!Number.isInteger(found.number) || found.number < 1 || found.number > options.count) {
            stops.push(`Number ${found.number} is not in the brief. Use the numbers 1 to ${options.count}.`);
            continue;
          }
          if (seen.has(found.number)) {
            stops.push(`Number ${found.number} appears more than once. Write each number once.`);
            continue;
          }
          seen.add(found.number);
          if (isBetter(found, held.best.get(found.number))) {
            held.best.set(found.number, found);
          }
          stops.push(...found.stops);
          styles.push(...found.styles);
        }
        for (let number = 1; number <= options.count; number += 1) {
          if (!seen.has(number)) {
            stops.push(`Number ${number} is missing.`);
          }
        }
        const problems = [...stops, ...styles].slice(0, MAX_PROBLEMS);
        if (problems.length === 0) {
          return { ok: true, value: true };
        }
        held.sentBack ??= problems;
        return { ok: false, problems };
      },
    });
    usage.push(...answer.usage);
  } catch (error) {
    if (error instanceof AiStepError) {
      usage.push(...error.usage);
    }
    failure = error instanceof Error ? error.message : String(error);
    answered = wasAnswered(error);
  }

  const kept: KeptPiece<T>[] = [];
  const leftOut: LeftOutPiece[] = [];
  for (let number = 1; number <= options.count; number += 1) {
    const found = held.best.get(number);
    if (found !== undefined && found.value !== null) {
      kept.push({ number, value: found.value, notes: found.styles });
    } else if (found !== undefined) {
      leftOut.push({ number, reasons: found.declined !== undefined ? [found.declined] : found.stops });
    } else {
      leftOut.push({ number, reasons: [failure ?? "The writer did not return it."] });
    }
  }
  return { kept, leftOut, sentBack: held.sentBack ?? [], answered, usage };
}
