/*
 * Location: menu-standards-app/src/lib/tenants/open-outlet.ts
 *
 * Opens one outlet for a locked screen, and reads its program. Every
 * program screen under src/app/admin/[group]/[outlet]/ starts here, so
 * they all make the same checks in the same order:
 * 1. The address is two valid slugs.
 * 2. This browser holds a valid pass. The password gate (src/proxy.ts)
 *    checks first, and this checks again (decision 18a). The gate is a door
 *    and a cost control, not user accounts.
 * 3. The group and the outlet exist in the index and are not archived.
 * The pass is checked before anything about the address is revealed, so a
 * locked visitor cannot learn which outlets exist.
 *
 * A locked visitor is sent to the password page and comes back to the
 * screen they asked for. An address that fails check 1 or 3 gets the
 * standard "not found" page.
 *
 * Server only. Browser code never imports this file.
 */

import { notFound } from "next/navigation";

import { requireUnlocked } from "@/lib/auth/guard";
import { SlugSchema } from "@/lib/schemas/common";
import type { Program } from "@/lib/schemas/program";
import { findGroup, findOutlet, readIndex, type StoreIndex } from "@/lib/storage/index-store";
import { readCurrentProgram } from "@/lib/storage/program-store";

/** The address parts every outlet screen receives from its folder names. */
export type OutletParams = Promise<{ group: string; outlet: string }>;

export type OpenOutlet = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The outlet's name, as every outlet screen shows it. */
  readonly place: string;
  /** The program's title, as the property's edition (decision 86): "Bourbon Steak Edition". The links use the same words. */
  readonly edition: string;
  /** The outlet's own address under Admin: "/admin/{group}/{outlet}". */
  readonly outletPath: string;
  readonly index: StoreIndex;
};

/**
 * Checks the pass and the address, and returns the outlet. "screen" is the
 * part of the address after the outlet, such as "/flashcards", or "" for
 * the program home. It is where a locked visitor returns after unlocking.
 */
export async function openOutlet(params: OutletParams, screen: string): Promise<OpenOutlet> {
  const { group: groupSlug, outlet: outletSlug } = await params;
  const isValidAddress = SlugSchema.safeParse(groupSlug).success && SlugSchema.safeParse(outletSlug).success;
  const outletPath = `/admin/${groupSlug}/${outletSlug}`;

  // The pass is checked before anything about the address is revealed.
  await requireUnlocked(isValidAddress ? `${outletPath}${screen}` : undefined);
  if (!isValidAddress) {
    notFound();
  }

  const index = await readIndex();
  const group = findGroup(index, groupSlug);
  const outlet = findOutlet(index, groupSlug, outletSlug);
  if (group === null || outlet === null || group.archivedAt !== null || outlet.archivedAt !== null) {
    notFound();
  }

  const place = group.kind === "single" ? outlet.name : `${outlet.name}, ${group.name}`;
  return { groupSlug, outletSlug, place, edition: `${outlet.name} Edition`, outletPath, index };
}

/** What a program screen finds when it looks for the outlet's program. */
export type LoadedProgram =
  | { readonly state: "ready"; readonly program: Program }
  /** Nothing has been built for this outlet yet. */
  | { readonly state: "none" }
  /** Storage could not be read. The screen says so instead of failing. */
  | { readonly state: "failed" };

/** Reads the outlet's newest program. Never throws: a storage failure comes back as "failed". */
export async function loadProgram(open: OpenOutlet): Promise<LoadedProgram> {
  try {
    const program = await readCurrentProgram(open.index, open.groupSlug, open.outletSlug);
    return program === null ? { state: "none" } : { state: "ready", program };
  } catch (error) {
    console.error("Loading a program failed.", error);
    return { state: "failed" };
  }
}
