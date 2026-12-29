/*
 * Location: menu-standards-app/src/app/api/program/flags/route.ts
 *
 * Settles the checker's flags on an outlet's program: clears a flag whose
 * words are right, opens one again (decision 105), and replaces words
 * that are wrong with the house's own (decision 106). The Program screen
 * sends one request for every press of Save: the program version it
 * shows, and one change for each flag.
 *
 * Only the Admin can reach this (decision 88). There are no accounts: the
 * pass below is a door and a cost control, not authentication. The read
 * only links for managers and staff never reach this route.
 *
 * Checks, in order, before anything is saved:
 * 1. This browser holds a valid pass (the second lock, decision 18a).
 * 2. The request came from a page on this site.
 * 3. The request is JSON, small, and in the expected shape.
 * 4. The outlet exists in the index and is not archived, and it has a
 *    program.
 * 5. The program on screen is still the newest version, so a page left
 *    open never clears a flag on a program that has since been built
 *    again.
 * 6. Every flag named is in the saved program, is in the state the change
 *    expects, and is of a kind a person may confirm
 *    (src/lib/engine/flags.ts). Nothing the screen says about a flag is
 *    trusted: only its identifier is read, and the rest is looked up.
 * 7. New words for a fix are cleaned and checked by code: no allergen or
 *    diet claim, no web address, email address, or phone number, and no
 *    longer than their place holds. They are stored and shown as text.
 *    The checker does not read them: they are the house's own words.
 *
 * A save is a new version of the program and never overwrites one
 * (decision 5). Storage refuses to write a version number that already
 * exists, so two saves at the same moment cannot both win. The index is
 * updated after the program file is saved, so it never points at a
 * version that is not there. If the index update fails, pressing Save
 * again finishes the same save without making another version.
 *
 * This route calls no AI and spends nothing.
 *
 * Answers: 200 with the new version and status; 400 with a plain message
 * for the screen; 401 locked; 403 another site; 409 the program changed
 * meanwhile; 413 too large; 415 not JSON; 500 storage failed.
 */

import { NextResponse } from "next/server";
import { z } from "zod";

import { isUnlocked, lockedResponse } from "@/lib/auth/guard";
import { openBlockers } from "@/lib/engine/check";
import { changeFlags, FlagChangesSchema, FlagRuleError, sameFlagStates } from "@/lib/engine/flags";
import { SlugSchema } from "@/lib/schemas/common";
import { currentVersion, type Program } from "@/lib/schemas/program";
import { findGroup, findOutlet, readIndex, type StoreIndex } from "@/lib/storage/index-store";
import { findProgramEntry, readProgramVersion, recordProgram, saveProgramVersion } from "@/lib/storage/program-store";

/** Reading one program, checking it, and saving it takes a few seconds at most. */
export const maxDuration = 60;

const NO_STORE = { "cache-control": "no-store" } as const;

/** Room for a change to every flag a report can hold, at about 90 characters each, and for a few dozen fixes of a paragraph each. */
const MAX_BODY_CHARACTERS = 100_000;

const RequestSchema = z.strictObject({
  groupSlug: SlugSchema,
  outletSlug: SlugSchema,
  /** The program version the screen shows. It must still be the newest. */
  version: z.number().int().min(1).max(1_000_000),
  changes: FlagChangesSchema,
});

const STALE_MESSAGE = "This program changed since the page was opened. Reload the page to see the latest version.";
const LOAD_FAILED = "The program could not be loaded. Try again.";
const SAVE_FAILED = "The flags could not be saved. Nothing was changed. Try again.";

function refuse(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

/** True when the browser says the request came from this site (as in the plan route). */
function isFromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin === null || host === null) {
    return false;
  }
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function isJson(request: Request): boolean {
  const type = request.headers.get("content-type") ?? "";
  return type.split(";")[0]?.trim().toLowerCase() === "application/json";
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!(await isUnlocked())) {
    return lockedResponse();
  }
  if (!isFromThisSite(request)) {
    return refuse(403, "This request did not come from this site.");
  }
  if (!isJson(request)) {
    return refuse(415, "Send the changes as JSON.");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_CHARACTERS) {
    return refuse(413, "The request is too large.");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return refuse(400, "The request could not be read.");
  }
  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) {
    return refuse(400, "The request is not in the expected shape.");
  }
  const body = parsed.data;

  let index: StoreIndex;
  try {
    index = await readIndex();
  } catch (error) {
    console.error("Loading the index failed.", error);
    return refuse(500, LOAD_FAILED);
  }
  const group = findGroup(index, body.groupSlug);
  const outlet = findOutlet(index, body.groupSlug, body.outletSlug);
  if (group === null || outlet === null || group.archivedAt !== null || outlet.archivedAt !== null) {
    return refuse(400, "That outlet does not exist.");
  }
  const entry = findProgramEntry(index, body.groupSlug, body.outletSlug);
  if (entry === null) {
    return refuse(400, "No program has been built for this outlet yet.");
  }
  if (entry.currentVersion !== body.version) {
    return refuse(409, STALE_MESSAGE);
  }

  let current: Program | null;
  try {
    current = await readProgramVersion(body.groupSlug, body.outletSlug, entry.programId, entry.currentVersion);
  } catch (error) {
    console.error("Loading a program failed.", error);
    return refuse(500, LOAD_FAILED);
  }
  if (current === null) {
    console.error("The index lists a program version that is not in storage.", { programId: entry.programId, version: entry.currentVersion });
    return refuse(500, LOAD_FAILED);
  }

  let next: Program;
  try {
    next = changeFlags(current, body.changes, new Date()).program;
  } catch (error) {
    if (error instanceof FlagRuleError) {
      return refuse(400, error.message);
    }
    console.error("Changing flags failed unexpectedly.", error);
    return refuse(500, SAVE_FAILED);
  }

  try {
    await saveProgramVersion(next);
  } catch (error) {
    // Storage refuses to write over a saved version. Find out whether that is why the save failed.
    const stored = await readProgramVersion(next.groupSlug, next.outletSlug, next.programId, currentVersion(next)).catch(() => null);
    if (stored === null) {
      console.error("Saving a program failed.", error);
      return refuse(500, SAVE_FAILED);
    }
    if (!sameFlagStates(stored, next)) {
      // Another save took this version number first: a build, or a save from another tab. The index follows it, and this page reloads.
      await recordProgram(stored).catch((indexError: unknown) => console.error("Recording a program in the index failed.", indexError));
      return refuse(409, STALE_MESSAGE);
    }
    // This same save was stored on an earlier press, and only its index update was lost. Carry on from the stored copy.
    next = stored;
  }

  try {
    await recordProgram(next);
  } catch (error) {
    console.error("Recording a program in the index failed.", error);
    return refuse(500, "The flags were saved, but the program list could not be updated. Press Save again.");
  }

  return NextResponse.json(
    { version: currentVersion(next), status: next.status, openBlockers: openBlockers(next.checkReport?.flags ?? []).length },
    { headers: NO_STORE },
  );
}
