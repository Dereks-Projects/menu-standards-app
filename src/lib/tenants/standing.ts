/*
 * Location: menu-standards-app/src/lib/tenants/standing.ts
 *
 * Where one outlet's program stands, worked out once for the three tabs
 * of the Program screen that are the Admin's own (decision 109): Overview,
 * Review, and Share. They all read it from here, so they can never
 * disagree about how many blockers are open or whether a link is working.
 *
 * Nothing here is a new rule. It only gathers what the rules already say:
 * - which flags are open, and which block sharing (src/lib/engine/check.ts),
 * - whether the program can be shared (src/lib/schemas/program.ts),
 * - where each link stands (src/lib/links/links.ts).
 *
 * "Shared" is worked out, never saved (decision 107): the program can be
 * shown, and at least one link to it is working. Making or shutting off a
 * link never makes a new program version.
 *
 * Server only: it reads the index a locked screen has already opened.
 */

import { openBlockers, openReviews } from "@/lib/engine/check";
import { type LinkRow, linkRows, outletLinks } from "@/lib/links/links";
import { type CheckFlag, isShareable, type Program } from "@/lib/schemas/program";

import type { OpenOutlet } from "./open-outlet";

export type ProgramStanding = {
  /** True once the checker has read this program. A program it has not read cannot be shared (decision 99). */
  readonly checked: boolean;
  /** Open flags that stop sharing. */
  readonly blockers: readonly CheckFlag[];
  /** Open flags that stop nothing. */
  readonly reviews: readonly CheckFlag[];
  /** Flags a person has settled: cleared as right, or fixed with new words. */
  readonly settled: readonly CheckFlag[];
  /** True when the program can be shown through a link right now. */
  readonly shareable: boolean;
  /** Every link to this outlet, the ones in use first. No code and no fingerprint. */
  readonly links: readonly LinkRow[];
  /** Links that open the program now. */
  readonly working: number;
  /** Links that would work, but wait on a blocker (decision 3). */
  readonly paused: number;
  /** True when a working link is an employee's. */
  readonly teamHasLink: boolean;
};

export function programStanding(outlet: OpenOutlet, program: Program, now: Date = new Date()): ProgramStanding {
  const report = program.checkReport;
  const flags = report === null ? [] : report.flags;
  const shareable = program.status !== "archived" && isShareable(program);
  const links = linkRows(outletLinks(outlet.index, outlet.groupSlug, outlet.outletSlug), shareable, now);
  const working = links.filter((link) => link.standing === "working");
  return {
    checked: report !== null,
    blockers: openBlockers(flags),
    reviews: openReviews(flags),
    settled: flags.filter((flag) => flag.status !== "open"),
    shareable,
    links,
    working: working.length,
    paused: links.filter((link) => link.standing === "paused").length,
    teamHasLink: working.some((link) => link.audience === "student"),
  };
}

/** "1 blocker" or "3 blockers". Code counts, never the AI. */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
