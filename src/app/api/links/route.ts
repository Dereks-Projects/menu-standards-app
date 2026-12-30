/*
 * Location: menu-standards-app/src/app/api/links/route.ts
 *
 * Makes and cancels the secret links to an outlet's program
 * (decision 107). The Links section of the Program screen
 * (src/components/program/LinksPanel.tsx) sends one request for each
 * press: make a link, or cancel one.
 *
 * Only the Admin can reach this (decision 88). There are no accounts: the
 * pass below is a door and a cost control, not authentication. The link
 * pages themselves (/learn and /share) never reach this route, and
 * nothing a visitor does can make or cancel a link.
 *
 * Checks, in order, before anything is saved:
 * 1. This browser holds a valid pass (the second lock, decision 18a).
 * 2. The request came from a page on this site.
 * 3. The request is JSON, small, and in the expected shape.
 * 4. The outlet exists in the index and is not archived.
 * To make a link, also:
 * 5. The outlet has a program, and the program on screen is still its
 *    newest version, so a link is never made from a page left open on an
 *    older one.
 * 6. That program can be shared: the checker has read it and no blocker
 *    is open (decision 3).
 *
 * The code:
 * - It is made here, from the system's secure random source
 *   (src/lib/links/tokens.ts), and sent back in this one answer. It is not
 *   stored and not logged. The index keeps only its fingerprint, so the
 *   link cannot be shown a second time. A lost link is canceled and a new
 *   one is made.
 * - The answer is never cached.
 *
 * The index is the only thing saved, with its own version checks
 * (decision 56). The rules run again inside that save, on the newest copy
 * of the index. The program is not changed and no program version is
 * made: whether a program counts as "Shared" is worked out from its links
 * each time a screen is drawn.
 *
 * If the answer to "make" is lost on the way back, the link exists and
 * its address is gone. It shows in the list, where it can be canceled.
 *
 * This route calls no AI and spends nothing.
 *
 * Answers: 200; 400 with a plain message for the screen; 401 locked;
 * 403 another site; 409 the program changed meanwhile; 413 too large;
 * 415 not JSON; 500 storage failed.
 */

import { NextResponse } from "next/server";
import { z } from "zod";

import { isUnlocked, lockedResponse } from "@/lib/auth/guard";
import { addLink, cancelLink, LINK_LABEL_MAX, LinkRuleError, OutletAudienceSchema } from "@/lib/links/links";
import { fingerprintOf, newLinkCode, newLinkId } from "@/lib/links/tokens";
import { IdSchema, SlugSchema } from "@/lib/schemas/common";
import { LinkKindSchema, linkPath } from "@/lib/schemas/links";
import { isShareable, type Program } from "@/lib/schemas/program";
import { findGroup, findOutlet, readIndex, type StoreIndex, updateIndex } from "@/lib/storage/index-store";
import { findProgramEntry, readProgramVersion } from "@/lib/storage/program-store";

/** Reading the index and one program, and saving the index, takes a few seconds at most. */
export const maxDuration = 60;

const NO_STORE = { "cache-control": "no-store" } as const;

/** A request is two addresses, a few short words, and a label. */
const MAX_BODY_CHARACTERS = 2_000;

/** Room for a label that still has spaces to be cleaned away. The rules hold the cleaned label to its own limit. */
const LABEL_INPUT_MAX = LINK_LABEL_MAX * 3;

const RequestSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    groupSlug: SlugSchema,
    outletSlug: SlugSchema,
    /** The program version the screen shows. It must still be the newest. */
    version: z.number().int().min(1).max(1_000_000),
    audience: OutletAudienceSchema,
    kind: LinkKindSchema,
    label: z.string().max(LABEL_INPUT_MAX),
  }),
  z.strictObject({
    action: z.literal("cancel"),
    groupSlug: SlugSchema,
    outletSlug: SlugSchema,
    linkId: IdSchema,
  }),
]);

type LinkRequest = z.infer<typeof RequestSchema>;

const STALE_MESSAGE = "This program changed since the page was opened. Reload the page to see the latest version.";
const LOAD_FAILED = "The program could not be loaded. Try again.";
const NOT_SHAREABLE = "This program cannot be shared yet. Settle every blocker first, then make the link.";
const NO_OUTLET = "That outlet does not exist.";

function refuse(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

/** True when the browser says the request came from this site (as in the flags route). */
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

/** Saves a change to the index, and turns a broken rule into words for the screen. */
async function saveLinks(change: (current: StoreIndex) => StoreIndex, failed: string): Promise<NextResponse | null> {
  try {
    await updateIndex(change);
    return null;
  } catch (error) {
    if (error instanceof LinkRuleError) {
      return refuse(400, error.message);
    }
    console.error("Saving the links failed.", error);
    return refuse(500, failed);
  }
}

async function create(body: Extract<LinkRequest, { action: "create" }>, index: StoreIndex): Promise<NextResponse> {
  const entry = findProgramEntry(index, body.groupSlug, body.outletSlug);
  if (entry === null) {
    return refuse(400, "No program has been built for this outlet yet.");
  }
  if (entry.currentVersion !== body.version) {
    return refuse(409, STALE_MESSAGE);
  }

  let program: Program | null;
  try {
    program = await readProgramVersion(body.groupSlug, body.outletSlug, entry.programId, entry.currentVersion);
  } catch (error) {
    console.error("Loading a program failed.", error);
    return refuse(500, LOAD_FAILED);
  }
  if (program === null) {
    console.error("The index lists a program version that is not in storage.", { programId: entry.programId, version: entry.currentVersion });
    return refuse(500, LOAD_FAILED);
  }
  if (program.status === "archived" || !isShareable(program)) {
    return refuse(400, NOT_SHAREABLE);
  }

  // Made once, outside the save, so a save that starts over adds the same link and never a second one.
  const code = newLinkCode();
  const now = new Date();
  const input = {
    linkId: newLinkId(),
    codeFingerprint: fingerprintOf(code),
    audience: body.audience,
    kind: body.kind,
    groupSlug: body.groupSlug,
    outletSlug: body.outletSlug,
    programId: entry.programId,
    label: body.label,
  };

  const failed = await saveLinks((current) => {
    // The outlet's program must still be the one this link was checked against.
    if (findProgramEntry(current, body.groupSlug, body.outletSlug)?.programId !== entry.programId) {
      throw new LinkRuleError(STALE_MESSAGE);
    }
    return addLink(current, input, now).index;
  }, "The link could not be saved. No link was made. Try again.");
  if (failed !== null) {
    return failed;
  }

  // The one time the code leaves the server.
  return NextResponse.json({ linkId: input.linkId, path: linkPath(body.audience, code) }, { headers: NO_STORE });
}

async function cancel(body: Extract<LinkRequest, { action: "cancel" }>): Promise<NextResponse> {
  const now = new Date();
  const failed = await saveLinks(
    (current) => cancelLink(current, body.groupSlug, body.outletSlug, body.linkId, now),
    "The link could not be canceled. Nothing was changed. Try again.",
  );
  return failed ?? NextResponse.json({ linkId: body.linkId, canceled: true }, { headers: NO_STORE });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!(await isUnlocked())) {
    return lockedResponse();
  }
  if (!isFromThisSite(request)) {
    return refuse(403, "This request did not come from this site.");
  }
  if (!isJson(request)) {
    return refuse(415, "Send the request as JSON.");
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
    return refuse(400, NO_OUTLET);
  }

  return body.action === "create" ? create(body, index) : cancel(body);
}
