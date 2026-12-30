/*
 * Location: menu-standards-app/src/lib/links/open-link.ts
 *
 * Opens a secret link for a page under /learn or /share (decision 107).
 * Those addresses are on the open list (src/lib/auth/access.ts), so the
 * password gate lets them through and this file is their only lock. Every
 * link page starts here, so they all make the same checks in the same
 * order:
 * 1. The code has the right shape. A code that does not is refused before
 *    storage is read, so junk addresses cost nothing.
 * 2. The index holds a link with that code's fingerprint
 *    (src/lib/links/tokens.ts). The code itself is stored nowhere.
 * 3. The link was made for this kind of page: an employee's code opens
 *    nothing under /share, and a manager's opens nothing under /learn.
 * 4. The link has not been canceled and has not expired.
 * 5. Its group and outlet exist and are not archived, and the outlet's
 *    program is still the one the link was made for.
 * 6. That program can be shown: the checker has read it, and no blocker is
 *    open (decision 3). A link always shows the newest version, so opening
 *    a blocker again, or building again, closes every link to the outlet
 *    until its blockers are settled.
 *
 * What a visitor can learn from a refusal:
 * - Checks 1 to 5 all fail the same way, "inactive". A wrong code, a
 *   canceled link, and an expired one cannot be told apart, so a guess
 *   teaches nothing.
 * - Check 6 fails as "updating", which only the holder of a working code
 *   can see.
 *
 * What comes back is the reader's copy of the program
 * (src/lib/links/reader.ts), never the program itself, so a link page
 * holds no flags, no cost, no history, and no admin address.
 *
 * Always fresh: the request's headers are read first, which makes Next.js
 * build the page again on every visit and send it with "no-store". A
 * canceled link stops at once, and no copy of a page with someone's code
 * in its address is kept in a shared cache.
 *
 * Nothing is recorded. A link's use is not counted (decision 88), so an
 * open page can never cause a write to storage.
 *
 * The code is never logged. Server only.
 */

import { headers } from "next/headers";
import { cache } from "react";

import { isWellFormedCode, linkPath, linkStatus } from "@/lib/schemas/links";
import { isShareable } from "@/lib/schemas/program";
import { findGroup, findOutlet, readIndex } from "@/lib/storage/index-store";
import { findProgramEntry, readProgramVersion } from "@/lib/storage/program-store";

import { type ReaderAudience, type ReaderProgram, readerProgram } from "./reader";
import { findLinkByCode } from "./tokens";

/** The address part every link page receives from its folder name. */
export type LinkParams = Promise<{ token: string }>;

/** A link that opened. */
export type OpenLink = {
  readonly state: "open";
  readonly audience: ReaderAudience;
  /** The link's own address, "/learn/{code}" or "/share/{code}". Every page beneath it starts with this. */
  readonly base: string;
  /** The program's title, as the property's edition (decision 86): "Bourbon Steak Edition". */
  readonly edition: string;
  /** The outlet and its group, such as "Lido, The Surf Club". Null for a single restaurant, whose edition already names it. */
  readonly place: string | null;
  readonly program: ReaderProgram;
};

/**
 * A link that did not open:
 * - inactive: no working link has this code,
 * - updating: the link works, and its program cannot be shown right now,
 * - failed: storage could not be read.
 */
export type ClosedLink = { readonly state: "inactive" | "updating" | "failed" };

export type OpenedLink = OpenLink | ClosedLink;

const INACTIVE: ClosedLink = { state: "inactive" };

/** The checks at the top of this file, in order. Never throws: a storage failure comes back as "failed". */
async function resolveLink(audience: ReaderAudience, code: string): Promise<OpenedLink> {
  if (!isWellFormedCode(code)) {
    return INACTIVE;
  }
  try {
    const index = await readIndex();
    const link = findLinkByCode(index.links, code);
    if (link === null || link.audience !== audience || linkStatus(link) !== "active") {
      return INACTIVE;
    }
    if (link.outletSlug === null || link.programId === null) {
      return INACTIVE;
    }

    const group = findGroup(index, link.groupSlug);
    const outlet = findOutlet(index, link.groupSlug, link.outletSlug);
    if (group === null || outlet === null || group.archivedAt !== null || outlet.archivedAt !== null) {
      return INACTIVE;
    }
    const entry = findProgramEntry(index, link.groupSlug, link.outletSlug);
    if (entry === null || entry.programId !== link.programId || entry.status === "archived") {
      return INACTIVE;
    }

    const program = await readProgramVersion(link.groupSlug, link.outletSlug, entry.programId, entry.currentVersion);
    if (program === null) {
      console.error("The index lists a program version that is not in storage.", { programId: entry.programId, version: entry.currentVersion });
      return { state: "failed" };
    }
    if (program.status === "archived") {
      return INACTIVE;
    }
    if (!isShareable(program)) {
      return { state: "updating" };
    }

    return {
      state: "open",
      audience,
      base: linkPath(audience, code),
      edition: `${outlet.name} Edition`,
      place: group.kind === "single" ? null : `${outlet.name}, ${group.name}`,
      program: readerProgram(program, audience),
    };
  } catch (error) {
    console.error("Opening a link failed.", error);
    return { state: "failed" };
  }
}

/**
 * Opens the link a page was reached by. "audience" is set by the page's
 * own folder: "student" under /learn, "manager" under /share.
 *
 * A page and its title both ask for the same link, and React's cache
 * gives them one answer, so storage is read once for each visit.
 */
export const openLink = cache(async (audience: ReaderAudience, code: string): Promise<OpenedLink> => {
  // Reading the request keeps this page out of every cache. See "Always fresh" above.
  await headers();
  return resolveLink(audience, code);
});
