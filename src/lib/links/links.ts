/*
 * Location: menu-standards-app/src/lib/links/links.ts
 *
 * The rules for the secret links to one outlet's program (decision 107):
 * making one, canceling one, and listing them for the Admin's screen.
 *
 * What a link is (decisions 2 and 88): a read-only view of an outlet's
 * program, for its employees or for its managers. It opens the newest
 * version of that program, and only while no blocker is open (decision 3).
 * Client links never expire. Demo links expire after 30 days. Any link
 * can be canceled, and a new one made in its place.
 *
 * This file only works out the next state of the index. It makes no code,
 * reads no storage, and never sees a code: the route hands it a
 * fingerprint (src/lib/links/tokens.ts), so the rules can be tested
 * without storage and a code cannot leak from here.
 *
 * Not built yet: the director link, which is the group view.
 */

import { z } from "zod";

import { cleanWords } from "@/lib/engine/flags";
import { DEMO_LINK_DAYS, type Link, type LinkKind, LinkSchema, linkStatus } from "@/lib/schemas/links";
import { findGroup, findOutlet, type StoreIndex } from "@/lib/storage/index-store";

/** The links this file makes. A director link covers a whole group and comes later. */
export const OutletAudienceSchema = z.enum(["student", "manager"]);
export type OutletAudience = z.infer<typeof OutletAudienceSchema>;

/** The longest label, as src/lib/schemas/links.ts holds it. */
export const LINK_LABEL_MAX = 120;

/** The most links one outlet can have working at once. One for the team, and one for each manager, is far fewer. */
export const ACTIVE_LINKS_MAX = 30;

/** The most links one outlet keeps on record, canceled and expired ones included. */
export const OUTLET_LINKS_MAX = 200;

const DAY_MILLISECONDS = 86_400_000;

/** A rule a request broke. Its message is written for the screen. */
export class LinkRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LinkRuleError";
  }
}

/** A label as it is stored: no hidden marks, no control characters, single spaces. It is only ever shown as text. */
export function cleanLabel(text: string): string {
  return cleanWords(text);
}

/** Every link to one outlet, newest first. */
export function outletLinks(index: StoreIndex, groupSlug: string, outletSlug: string): Link[] {
  return index.links
    .filter((link) => link.groupSlug === groupSlug && link.outletSlug === outletSlug)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** True when the outlet has a link that has not been canceled and has not expired. */
export function hasActiveLink(index: StoreIndex, groupSlug: string, outletSlug: string, now: Date = new Date()): boolean {
  return outletLinks(index, groupSlug, outletSlug).some((link) => linkStatus(link, now) === "active");
}

export type NewLink = {
  readonly linkId: string;
  /** The fingerprint of the code. The code itself never reaches this file. */
  readonly codeFingerprint: string;
  readonly audience: OutletAudience;
  readonly kind: LinkKind;
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The outlet's program when the link was made. The link opens that program and no other. */
  readonly programId: string;
  /** For the Admin's own list, such as "Lido, GM". Not cleaned yet. */
  readonly label: string;
};

/**
 * The index with one new link added. Refuses, with words for the screen,
 * when the outlet is not there, the label is too long, or the outlet
 * already has as many links as it may hold.
 */
export function addLink(index: StoreIndex, input: NewLink, now: Date): { readonly index: StoreIndex; readonly link: Link } {
  const group = findGroup(index, input.groupSlug);
  const outlet = findOutlet(index, input.groupSlug, input.outletSlug);
  if (group === null || outlet === null || group.archivedAt !== null || outlet.archivedAt !== null) {
    throw new LinkRuleError("That outlet does not exist.");
  }
  const label = cleanLabel(input.label);
  if (label.length > LINK_LABEL_MAX) {
    throw new LinkRuleError(`Shorten the label to ${LINK_LABEL_MAX} characters.`);
  }
  const existing = outletLinks(index, input.groupSlug, input.outletSlug);
  if (existing.filter((link) => linkStatus(link, now) === "active").length >= ACTIVE_LINKS_MAX) {
    throw new LinkRuleError(`This outlet already has ${ACTIVE_LINKS_MAX} working links, the most it can hold. Cancel one first.`);
  }
  if (existing.length >= OUTLET_LINKS_MAX) {
    throw new LinkRuleError(`This outlet has ${OUTLET_LINKS_MAX} links on record, the most it keeps.`);
  }

  const link = LinkSchema.parse({
    linkId: input.linkId,
    audience: input.audience,
    kind: input.kind,
    groupSlug: input.groupSlug,
    outletSlug: input.outletSlug,
    programId: input.programId,
    codeFingerprint: input.codeFingerprint,
    label,
    createdAt: now.toISOString(),
    expiresAt: input.kind === "demo" ? new Date(now.getTime() + DEMO_LINK_DAYS * DAY_MILLISECONDS).toISOString() : null,
  });
  return { index: { ...index, links: [...index.links, link] }, link };
}

/**
 * The index with one link canceled. Canceling a link that is already
 * canceled changes nothing, so pressing twice is safe. A link that is not
 * this outlet's is refused as if it did not exist.
 */
export function cancelLink(index: StoreIndex, groupSlug: string, outletSlug: string, linkId: string, now: Date): StoreIndex {
  const link = index.links.find((entry) => entry.linkId === linkId);
  if (link === undefined || link.groupSlug !== groupSlug || link.outletSlug !== outletSlug) {
    throw new LinkRuleError("That link does not exist.");
  }
  if (link.revokedAt !== null) {
    return index;
  }
  return {
    ...index,
    links: index.links.map((entry) => (entry.linkId === linkId ? { ...entry, revokedAt: now.toISOString() } : entry)),
  };
}

/**
 * Where a link stands, for the Admin's list:
 * - working: it opens the program,
 * - paused: it would work, but a blocker is open, so visitors are told the
 *   program is being updated (decision 3),
 * - expired: a demo link past its 30 days,
 * - canceled.
 */
export type LinkStanding = "working" | "paused" | "expired" | "canceled";

/** One link, as the Admin's list shows it. It holds no code and no fingerprint. */
export type LinkRow = {
  readonly linkId: string;
  readonly audience: Link["audience"];
  readonly kind: LinkKind;
  readonly label: string;
  readonly standing: LinkStanding;
  readonly createdAt: string;
  /** When a demo link expires or expired. Null for a client link. */
  readonly expiresAt: string | null;
  readonly canceledAt: string | null;
  /** Whole days left on a working demo link, counted up. Null for anything else. */
  readonly daysLeft: number | null;
};

/**
 * An outlet's links as rows for the screen: the ones still in use first,
 * then the rest, newest first within each. "shareable" says whether the
 * outlet's program can be shown right now.
 */
export function linkRows(links: readonly Link[], shareable: boolean, now: Date = new Date()): LinkRow[] {
  const rows = links.map((link): LinkRow => {
    const status = linkStatus(link, now);
    const standing: LinkStanding = status === "revoked" ? "canceled" : status === "expired" ? "expired" : shareable ? "working" : "paused";
    const inUse = standing === "working" || standing === "paused";
    return {
      linkId: link.linkId,
      audience: link.audience,
      kind: link.kind,
      label: link.label,
      standing,
      createdAt: link.createdAt,
      expiresAt: link.expiresAt,
      canceledAt: link.revokedAt,
      daysLeft: inUse && link.expiresAt !== null ? Math.max(0, Math.ceil((Date.parse(link.expiresAt) - now.getTime()) / DAY_MILLISECONDS)) : null,
    };
  });
  const inUseFirst = (row: LinkRow): number => (row.standing === "working" || row.standing === "paused" ? 0 : 1);
  return rows.sort((a, b) => inUseFirst(a) - inUseFirst(b) || b.createdAt.localeCompare(a.createdAt));
}
