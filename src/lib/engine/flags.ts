/*
 * Location: menu-standards-app/src/lib/engine/flags.ts
 *
 * Clearing the checker's flags (decision 105). The checker flags what it
 * cannot stand behind (check.ts). A person then settles each flag: the
 * chef, the manager, or the Admin says the flagged words are right, and
 * the flag closes. This file works out what a program looks like after
 * that.
 *
 * What clearing is, and is not:
 * - Clearing confirms words. It never changes them. Words that are wrong
 *   are fixed by editing the card, or by building again.
 * - In version 1 only the Admin clears a flag, on his own screens
 *   (decision 88). Each cleared flag records whose word it was cleared on,
 *   and when.
 * - A cleared flag can be opened again, so a wrong tap is never permanent.
 * - Three kinds of flag cannot be confirmed by anyone: an allergen or diet
 *   claim, text that reads like a planted instruction, and a sheet the
 *   checker never read (canConfirm in check.ts).
 *
 * The rules are held here, on the server, and never trusted to the screen:
 * a request names flags by their identifiers, and every one is looked up
 * in the saved program before anything changes. One bad change refuses the
 * whole request, so a program is never half changed.
 *
 * Every save is a new version (decision 5). All the changes in one request
 * are saved together as one version, and nothing saved before is touched.
 * The program's status follows its flags: with no open blocker it is
 * ready, and with one it is not.
 *
 * Like the rest of the engine, this file calls no AI and touches no
 * storage. The route (src/app/api/program/flags/route.ts) reads and saves.
 */

import { z } from "zod";

import { canConfirm, openBlockers, REPORT_FLAGS_MAX } from "@/lib/engine/check";
import { nextVersion } from "@/lib/engine/versions";
import { IdSchema } from "@/lib/schemas/common";
import { type CheckFlag, FlagClearedBySchema, type Program, ProgramSchema } from "@/lib/schemas/program";

/** The most changes one request carries: one for every flag a report can hold. */
export const FLAG_CHANGES_MAX = REPORT_FLAGS_MAX;

/** One change to one flag: clear it on someone's word, or open it again. */
export const FlagChangeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("clear"), flagId: IdSchema, by: FlagClearedBySchema }),
  z.strictObject({ action: z.literal("reopen"), flagId: IdSchema }),
]);

export const FlagChangesSchema = z.array(FlagChangeSchema).min(1).max(FLAG_CHANGES_MAX);

export type FlagChange = z.infer<typeof FlagChangeSchema>;

/** A change the rules refuse. Its message is written for the person at the screen. */
export class FlagRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FlagRuleError";
  }
}

export type FlagChangeResult = {
  /** The program as its next version, checked against every rule in program.ts. */
  readonly program: Program;
  readonly cleared: number;
  readonly reopened: number;
};

/** What the version stamp says about this save: "Flags: 2 cleared, 1 reopened." */
function stampNote(cleared: number, reopened: number): string {
  const parts = [cleared > 0 ? `${cleared} cleared` : "", reopened > 0 ? `${reopened} reopened` : ""].filter((part) => part.length > 0);
  return `Flags: ${parts.join(", ")}.`;
}

/**
 * Where a program stands once its flags have changed. A shared program
 * stays shared only while no blocker is open. Opening a blocker again
 * takes it back to "flags to clear", which is what locks its links.
 */
function statusAfter(program: Program, flags: readonly CheckFlag[]): Program["status"] {
  if (openBlockers(flags).length > 0) {
    return "flags_open";
  }
  return program.status === "shared" ? "shared" : "ready";
}

/**
 * Applies a set of changes to a program's flags and returns the program as
 * its next version. Nothing is saved here.
 *
 * Throws FlagRuleError, with a plain message, when the program has no
 * flags to change, when a flag is named twice or is not in the program,
 * when a flag is not in the state the change expects, or when a flag is of
 * a kind no one may confirm.
 */
export function changeFlags(program: Program, changes: readonly FlagChange[], now: Date): FlagChangeResult {
  if (program.status === "archived") {
    throw new FlagRuleError("This program is archived. Its flags can no longer be changed.");
  }
  const report = program.checkReport;
  if (report === null) {
    throw new FlagRuleError("The checker has not read this program yet, so it has no flags.");
  }
  if (changes.length === 0) {
    throw new FlagRuleError("There is nothing to save.");
  }

  const wanted = new Map<string, FlagChange>();
  for (const change of changes) {
    if (wanted.has(change.flagId)) {
      throw new FlagRuleError("A flag was changed twice in one save. Reload the page and try again.");
    }
    wanted.set(change.flagId, change);
  }

  const at = now.toISOString();
  let cleared = 0;
  let reopened = 0;
  const flags = report.flags.map((flag): CheckFlag => {
    const change = wanted.get(flag.flagId);
    if (change === undefined) {
      return flag;
    }
    wanted.delete(flag.flagId);
    if (change.action === "clear") {
      if (flag.status !== "open") {
        throw new FlagRuleError("One of these flags is already cleared. Reload the page to see where things stand.");
      }
      if (!canConfirm(flag)) {
        throw new FlagRuleError("One of these flags cannot be confirmed. It needs new words, or a new build.");
      }
      cleared += 1;
      return { ...flag, status: "cleared", clearedBy: change.by, clearedAt: at };
    }
    if (flag.status !== "cleared") {
      throw new FlagRuleError("One of these flags is already open. Reload the page to see where things stand.");
    }
    reopened += 1;
    return { ...flag, status: "open", clearedBy: null, clearedAt: null };
  });
  if (wanted.size > 0) {
    throw new FlagRuleError("One of these flags is not in this program. Reload the page and try again.");
  }

  const stamp = nextVersion(program, "admin", stampNote(cleared, reopened), now);
  const next = ProgramSchema.parse({
    ...program,
    status: statusAfter(program, flags),
    checkReport: { ...report, flags },
    versions: stamp.versions,
    createdAt: stamp.createdAt,
    updatedAt: at,
  });
  return { program: next, cleared, reopened };
}

/**
 * True when two saved versions of a program hold the same flags in the
 * same state. The route uses it to tell its own save, sent twice, from a
 * different save that took the same version number first.
 */
export function sameFlagStates(a: Program, b: Program): boolean {
  const state = (program: Program): string =>
    (program.checkReport?.flags ?? []).map((flag) => `${flag.flagId}|${flag.status}|${flag.clearedBy ?? ""}`).join("\n");
  return a.programId === b.programId && a.status === b.status && state(a) === state(b);
}
