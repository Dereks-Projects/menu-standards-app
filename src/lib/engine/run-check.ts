/*
 * Location: menu-standards-app/src/lib/engine/run-check.ts
 *
 * Sends the checker its sheets and brings back the flags (decision 104).
 * Code builds each sheet and judges what comes back (check.ts). This file
 * only makes the requests, a few at a time, to the checker's own model
 * (src/lib/ai/models.ts) with the checker's own instructions
 * (src/lib/ai/prompts/check.md).
 *
 * Every sheet ends one of three ways:
 * - read: the checker answered, and its flags stand. An answer that names
 *   a piece that is not there, or quotes words that are not in a piece, is
 *   sent back once with the reasons. After that no flag is dropped
 *   (judgeFlags in check.ts).
 * - unread: the checker answered, but the answer could not be used: it
 *   declined, it was cut short, or it broke the answer shape twice. The
 *   sheet gets one blocker saying it was not checked. Nothing passes
 *   unread.
 * - unreached: no answer came back at all. The caller fails the step, so
 *   the step can be run again. The reason OpenAI or the network gave is
 *   kept, in a few safe words, because the checker's model failed on a
 *   large request once before and the cause was never captured
 *   (decision 54). Once one sheet cannot be reached, the sheets not yet
 *   sent are held back, so an outage is not paid for sheet by sheet.
 *
 * A sheet that was answered is never paid for twice. The checker's model
 * costs five times what the writers' model does, so each answered sheet is
 * handed to the caller to keep as soon as it comes back (SheetKeeper).
 * When a step is run again after a failure, only the sheets with no kept
 * answer are sent.
 *
 * The cost of every request is returned, including requests that failed.
 *
 * This file calls the AI, so it runs on the server only. It never touches
 * storage: the caller supplies the keeper.
 */

import { AiStepError, askForJson } from "@/lib/ai/client";
import { loadPrompt } from "@/lib/ai/prompts";
import { inTurn, wasAnswered } from "@/lib/engine/ask-list";
import { CheckAnswerSchema, type CheckSheet, judgeFlags, sheetBrief, unreadFlag } from "@/lib/engine/check";
import type { AiUsage } from "@/lib/schemas/common";
import type { CheckFlag } from "@/lib/schemas/program";

/** Sheets sent to the checker at the same time. Kept low so one build cannot flood the OpenAI account. */
const SHEETS_AT_ONCE = 3;

/** One attempt, plus one corrected attempt (MAX_ATTEMPTS in client.ts). */
const LAST_ATTEMPT = 2;

export type SheetOutcome = {
  readonly sheet: CheckSheet;
  readonly state: "read" | "unread" | "unreached";
  /** The checker's flags when read, and the one "not checked" blocker when unread. */
  readonly flags: readonly CheckFlag[];
  /** Why the sheet is unread or unreached, in words for the person running the build. Null when read. */
  readonly why: string | null;
  /** Why the first answer was sent back. Empty when it passed the first time. */
  readonly sentBack: readonly string[];
};

export type CheckResult = {
  /** One for each sheet, in the order given. */
  readonly outcomes: readonly SheetOutcome[];
  readonly usage: readonly AiUsage[];
};

/** An answered sheet as the caller keeps it: how it ended, its flags, and what it cost. */
export type KeptSheet = {
  readonly state: "read" | "unread";
  readonly flags: readonly CheckFlag[];
  readonly why: string | null;
  readonly usage: readonly AiUsage[];
};

/**
 * Where answered sheets are kept between tries of one step. "find" returns
 * a sheet's kept answer, or null when it has none. "keep" stores one.
 * Left out, every sheet is sent, as a test command does.
 */
export type SheetKeeper = {
  readonly find: (sheet: CheckSheet) => Promise<KeptSheet | null>;
  readonly keep: (sheet: CheckSheet, kept: KeptSheet) => Promise<void>;
};

/** A short word from an error, or null when it is not one: letters, numbers, and a few marks only, so no menu text can ride along. */
function safeWord(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(value) ? value : null;
}

/** Why no answer came back, in a few words taken from the error's own code and status. Never the error's message, which could carry text from the request. */
export function whyUnreached(error: unknown): string {
  if (error instanceof AiStepError && error.kind === "not_configured") {
    return "The OpenAI key is not set.";
  }
  const cause: unknown = error instanceof Error ? error.cause : undefined;
  if (typeof cause === "object" && cause !== null) {
    const fields = cause as { status?: unknown; code?: unknown; type?: unknown; name?: unknown };
    const code = safeWord(fields.code) ?? safeWord(fields.type);
    if (typeof fields.status === "number" && Number.isInteger(fields.status)) {
      return `OpenAI answered with error ${fields.status}${code === null ? "" : ` (${code})`}.`;
    }
    const name = safeWord(fields.name);
    if (name !== null && /timeout/i.test(name)) {
      return "The request timed out.";
    }
    if (name !== null && name !== "Error") {
      return `No answer came back (${name}).`;
    }
  }
  return "No answer came back.";
}

/** Why an answer that did arrive could not be used. Fixed words, never the model's own. */
function whyUnread(error: unknown): string {
  if (!(error instanceof AiStepError)) {
    return "Its answer could not be used.";
  }
  switch (error.kind) {
    case "refused":
      return "The checker declined to read it.";
    case "incomplete": {
      const reason = safeWord(/\(([^)]+)\)\.?$/.exec(error.message)?.[1]);
      return reason === null ? "The checker's answer was cut short." : `The checker's answer was cut short (${reason}).`;
    }
    default:
      return "The checker's answer could not be used.";
  }
}

type Checked = { readonly outcome: SheetOutcome; readonly usage: readonly AiUsage[] };

async function askChecker(instructions: string, sheet: CheckSheet): Promise<Checked> {
  let attempts = 0;
  let sentBack: readonly string[] = [];
  try {
    const answer = await askForJson({
      step: "checker",
      instructions,
      content: [{ kind: "text", text: sheetBrief(sheet) }],
      answerShape: CheckAnswerSchema,
      answerName: "check_flags",
      check: (raw) => {
        attempts += 1;
        const last = attempts >= LAST_ATTEMPT;
        const judged = judgeFlags(sheet, raw, last);
        if (judged.problems.length > 0 && !last) {
          sentBack = judged.problems;
          return { ok: false, problems: [...judged.problems] };
        }
        return { ok: true, value: judged.flags };
      },
    });
    return { outcome: { sheet, state: "read", flags: answer.value, why: null, sentBack }, usage: answer.usage };
  } catch (error) {
    const usage = error instanceof AiStepError ? error.usage : [];
    if (!wasAnswered(error)) {
      return { outcome: { sheet, state: "unreached", flags: [], why: whyUnreached(error), sentBack }, usage };
    }
    const why = whyUnread(error);
    return { outcome: { sheet, state: "unread", flags: [unreadFlag(sheet, why)], why, sentBack }, usage };
  }
}

/**
 * Sends every sheet to the checker, a few at a time, skipping any the
 * keeper already holds an answer for. Never throws for a failed request:
 * each sheet says how it ended.
 */
export async function checkSheets(sheets: readonly CheckSheet[], keeper?: SheetKeeper): Promise<CheckResult> {
  if (sheets.length === 0) {
    return { outcomes: [], usage: [] };
  }
  const instructions = await loadPrompt("check");
  // Set when one sheet could not be reached. The sheets not yet sent are held back.
  let down = false;

  const results = await inTurn(sheets, SHEETS_AT_ONCE, async (sheet): Promise<Checked> => {
    const kept = keeper === undefined ? null : await keeper.find(sheet);
    if (kept !== null) {
      return { outcome: { sheet, state: kept.state, flags: kept.flags, why: kept.why, sentBack: [] }, usage: kept.usage };
    }
    if (down) {
      return { outcome: { sheet, state: "unreached", flags: [], why: "Not sent, because the checker could not be reached.", sentBack: [] }, usage: [] };
    }
    const checked = await askChecker(instructions, sheet);
    if (checked.outcome.state === "unreached") {
      down = true;
    } else if (keeper !== undefined) {
      await keeper.keep(sheet, { state: checked.outcome.state, flags: checked.outcome.flags, why: checked.outcome.why, usage: checked.usage });
    }
    return checked;
  });
  return { outcomes: results.map((result) => result.outcome), usage: results.flatMap((result) => result.usage) };
}
