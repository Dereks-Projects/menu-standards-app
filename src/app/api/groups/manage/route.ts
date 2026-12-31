/*
 * Location: menu-standards-app/src/app/api/groups/manage/route.ts
 *
 * Saves a change to a group or an outlet that already exists (decision
 * 116): new names, archive, restore, and delete. The Manage screen
 * (src/components/manage/ManagePanel.tsx) and the "Archived" list on "All
 * groups" send one request for each press.
 *
 * Only the Admin can reach this (decision 88). There are no accounts: the
 * pass below is a door and a cost control, not authentication.
 *
 * Checks, in order, before anything is saved:
 * 1. This browser holds a valid pass (the second lock, decision 18a).
 * 2. The request came from a page on this site.
 * 3. The request is JSON, small, and in the expected shape.
 * 4. It follows the rules in src/lib/tenants/manage-group.ts. They run
 *    inside the index's safe update, on the newest copy of the index, so
 *    a page left open on an old state cannot save over a newer one.
 *
 * Rename, archive, and restore save the index and nothing else.
 *
 * Delete is the only request that erases, and the only place in the app
 * that does. It cannot be undone. Three steps, in this order:
 * 1. The index marks the group or outlet as being deleted. The rules
 *    refuse unless it is already archived and its name was typed exactly,
 *    and they refuse the standing test record every time.
 * 2. Its folder in storage is erased, and storage is asked to confirm
 *    that nothing is left (src/lib/storage/blob.ts).
 * 3. Its records leave the index: the group or outlet, its programs, and
 *    its links.
 * If step 2 or 3 fails, the mark from step 1 stays. The Manage screen
 * then says the delete did not finish and offers to finish it, and
 * nothing can restore a folder that may be half erased. Sending the
 * request again picks up where it stopped.
 *
 * The files are erased before the records are removed, and never the
 * other way around. Records removed first would leave files that no
 * screen could reach, and a new group given the same address would find
 * the old client's menus in its folder.
 *
 * This route calls no AI and spends nothing.
 *
 * Answers: 200; 400 with a plain message for the screen; 401 locked;
 * 403 another site; 413 too large; 415 not JSON; 500 storage failed.
 */

import { NextResponse } from "next/server";
import { z } from "zod";

import { isUnlocked, lockedResponse } from "@/lib/auth/guard";
import { SlugSchema } from "@/lib/schemas/common";
import { eraseGroupFiles, eraseOutletFiles } from "@/lib/storage/blob";
import { type StoreIndex, updateIndex } from "@/lib/storage/index-store";
import {
  archiveInIndex,
  beginDelete,
  DESCRIPTION_MAX,
  finishDelete,
  ManageRuleError,
  type ManageTarget,
  NAME_MAX,
  renameInIndex,
  restoreInIndex,
} from "@/lib/tenants/manage-group";

/** Erasing one restaurant's files takes a few seconds. A large group gets the full minute, and can be finished with a second press. */
export const maxDuration = 60;

const NO_STORE = { "cache-control": "no-store" } as const;

/** Thirty outlets with long names and descriptions come to about 12,000. */
const MAX_BODY_CHARACTERS = 32_000;

/** The most outlets one rename can list. A group is created with 30 at most. */
const MAX_OUTLETS = 60;

/** Room for text that still has spaces to be cleaned away. The rules hold the cleaned text to its own limit. */
const NAME_INPUT_MAX = NAME_MAX * 3;
const DESCRIPTION_INPUT_MAX = DESCRIPTION_MAX * 3;

const TargetFields = {
  groupSlug: SlugSchema,
  /** Null means the whole group. */
  outletSlug: SlugSchema.nullable(),
};

const RequestSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("rename"),
    groupSlug: SlugSchema,
    name: z.string().max(NAME_INPUT_MAX),
    kind: z.enum(["hotel", "restaurant_group"]).optional(),
    outlets: z
      .array(z.strictObject({ slug: SlugSchema, name: z.string().max(NAME_INPUT_MAX), description: z.string().max(DESCRIPTION_INPUT_MAX) }))
      .max(MAX_OUTLETS),
  }),
  z.strictObject({ action: z.literal("archive"), ...TargetFields }),
  z.strictObject({ action: z.literal("restore"), ...TargetFields }),
  z.strictObject({ action: z.literal("delete"), ...TargetFields, confirmName: z.string().max(NAME_INPUT_MAX) }),
]);

type ManageRequest = z.infer<typeof RequestSchema>;

const SAVE_FAILED = "Saving failed. Nothing was changed. Try again.";
const DELETE_UNFINISHED =
  "The delete started and did not finish. Some of its files may already be erased, so it cannot be restored. Reload the page and press Finish deleting.";

function refuse(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

function done(action: ManageRequest["action"]): NextResponse {
  return NextResponse.json({ ok: true, action }, { headers: NO_STORE });
}

/** True when the browser says the request came from this site (as in the new group route). */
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

/** Saves a change to the index. Returns null when it saved, or the refusal to send back. */
async function save(change: (current: StoreIndex) => StoreIndex, failed: string): Promise<NextResponse | null> {
  try {
    await updateIndex(change);
    return null;
  } catch (error) {
    if (error instanceof ManageRuleError) {
      return refuse(400, error.message);
    }
    console.error("Saving a change to a group failed.", error);
    return refuse(500, failed);
  }
}

/** The three steps of a delete, at the top of this file. */
async function deleteTarget(target: ManageTarget, confirmName: string): Promise<NextResponse> {
  const now = new Date();
  const refused = await save((current) => beginDelete(current, target, confirmName, now), "The delete could not be started. Nothing was deleted. Try again.");
  if (refused !== null) {
    return refused;
  }

  try {
    const erased = target.outletSlug === null ? await eraseGroupFiles(target.groupSlug) : await eraseOutletFiles(target.groupSlug, target.outletSlug);
    // Addresses and a count only. No name and no file's contents are written to the log.
    console.info("Erased a deleted group's or outlet's files.", { groupSlug: target.groupSlug, outletSlug: target.outletSlug, erased });
  } catch (error) {
    console.error("Erasing files for a delete failed.", error);
    return refuse(500, DELETE_UNFINISHED);
  }

  const unfinished = await save((current) => finishDelete(current, target), DELETE_UNFINISHED);
  return unfinished ?? done("delete");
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

  if (body.action === "rename") {
    return (await save((current) => renameInIndex(current, body), SAVE_FAILED)) ?? done("rename");
  }

  const target: ManageTarget = { groupSlug: body.groupSlug, outletSlug: body.outletSlug };
  if (body.action === "archive") {
    const now = new Date();
    return (await save((current) => archiveInIndex(current, target, now), SAVE_FAILED)) ?? done("archive");
  }
  if (body.action === "restore") {
    return (await save((current) => restoreInIndex(current, target), SAVE_FAILED)) ?? done("restore");
  }
  return deleteTarget(target, body.confirmName);
}
