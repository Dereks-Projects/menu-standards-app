/*
 * Location: menu-standards-app/src/lib/tenants/manage-view.ts
 *
 * What the Manage screen and the "Archived" list on "All groups" show
 * (decision 116), worked out from the index. The screens draw what this
 * file says and decide nothing, the way "All groups" draws what
 * src/lib/tenants/outlet-stand.ts says. Code does the counting.
 *
 * - manageView: one group as the Manage screen shows it
 *   (src/app/admin/[group]/manage/page.tsx).
 * - archivedRows: everything archived, for the list at the bottom of
 *   "All groups" (src/app/admin/page.tsx).
 *
 * The rules themselves are in src/lib/tenants/manage-group.ts, and the
 * route checks every request against them again. Nothing here is trusted
 * by the server.
 *
 * This file reads no storage. The page hands it the one figure that comes
 * from storage: how many menus were read for each outlet.
 */

import { linkStatus } from "@/lib/schemas/links";
import type { GroupKind, Outlet } from "@/lib/schemas/tenant";
import { findGroup, type StoreIndex } from "@/lib/storage/index-store";

import { isProtectedGroup } from "./manage-group";

export const KIND_LABELS: Readonly<Record<GroupKind, string>> = {
  single: "Single restaurant",
  hotel: "Hotel",
  restaurant_group: "Restaurant group",
};

/** "1 link", "3 links". */
function count(amount: number, word: string): string {
  return `${amount} ${word}${amount === 1 ? "" : "s"}`;
}

/** Where a group or an outlet stands: in use, archived, or part way through a delete. */
export type ManageState = "active" | "archived" | "deleting";

function stateOf(record: { readonly archivedAt: string | null; readonly deletingAt: string | null }): ManageState {
  if (record.deletingAt !== null) {
    return "deleting";
  }
  return record.archivedAt !== null ? "archived" : "active";
}

/** An outlet in use, as the Names and Archive boxes show it. */
export type ManageOutlet = {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  /** Links that open today and would stop if it were archived, in words: "1 link in use", "No links in use". */
  readonly linksNote: string;
};

/** An archived outlet inside a group that is in use. */
export type ArchivedOutlet = {
  readonly slug: string;
  readonly name: string;
  /** "archived", or "deleting" when its delete was cut short. */
  readonly state: Exclude<ManageState, "active">;
  readonly archivedAt: string | null;
  /** What a delete erases, one line each. */
  readonly erase: readonly string[];
};

export type ManageView = {
  readonly groupSlug: string;
  readonly name: string;
  readonly kind: GroupKind;
  readonly kindLabel: string;
  /** A single restaurant: one name, and no outlets of its own to manage. */
  readonly isSingle: boolean;
  readonly state: ManageState;
  readonly archivedAt: string | null;
  /** False for the standing test record, which is never deleted. */
  readonly canDelete: boolean;
  /** The outlets in use. Empty for a single restaurant. */
  readonly outlets: readonly ManageOutlet[];
  /** The archived outlets. Empty for a single restaurant. */
  readonly archivedOutlets: readonly ArchivedOutlet[];
  /** What archiving the whole group covers: "Zed Hotel and its 3 outlets". */
  readonly wholeNote: string;
  /** Links that would stop if the whole group were archived, in words. */
  readonly wholeLinksNote: string;
  /** What deleting the whole group erases, one line each. */
  readonly erase: readonly string[];
};

/** How many menus were read for each outlet of one group, by outlet slug. Null when storage could not be listed. */
export type MenusRead = ReadonlyMap<string, number> | null;

function linksInUse(index: StoreIndex, groupSlug: string, outletSlug: string | null, now: Date): number {
  return index.links.filter(
    (link) => link.groupSlug === groupSlug && (outletSlug === null || link.outletSlug === outletSlug) && linkStatus(link, now) === "active",
  ).length;
}

function linksNote(inUse: number): string {
  return inUse === 0 ? "No links in use" : `${count(inUse, "link")} in use`;
}

/** The lines every delete shares, after any line that is the group's alone. */
function eraseLines(menus: number | null, inUse: number): string[] {
  const read = menus !== null && menus > 0 ? ` (${menus} read)` : "";
  const lines = [
    `Every menu uploaded for it, and everything read from them${read}`,
    "Every version of its plan",
    "Every version of its program, and the record of each build",
  ];
  if (inUse > 0) {
    lines.push(`${count(inUse, "link")} in use, which ${inUse === 1 ? "stops" : "stop"} working for good`);
  }
  return lines;
}

/**
 * One group as the Manage screen shows it, or null when the index holds
 * no such group. An archived group is found too: the Manage screen is
 * where it is restored or deleted.
 */
export function manageView(index: StoreIndex, groupSlug: string, menusRead: MenusRead, now: Date = new Date()): ManageView | null {
  const group = findGroup(index, groupSlug);
  if (group === null) {
    return null;
  }
  const own: Outlet[] = index.outlets.filter((outlet) => outlet.groupSlug === group.slug);
  const isSingle = group.kind === "single";
  const inUse = own.filter((outlet) => stateOf(outlet) === "active");
  const menusFor = (outletSlug: string): number | null => (menusRead === null ? null : (menusRead.get(outletSlug) ?? 0));
  const allMenus = menusRead === null ? null : own.reduce((total, outlet) => total + (menusRead.get(outlet.slug) ?? 0), 0);

  const groupErase = eraseLines(allMenus, linksInUse(index, group.slug, null, now));
  if (!isSingle && own.length > 0) {
    groupErase.unshift(`Its ${count(own.length, "outlet")}: ${own.map((outlet) => outlet.name).join(", ")}`);
  }

  return {
    groupSlug: group.slug,
    name: group.name,
    kind: group.kind,
    kindLabel: KIND_LABELS[group.kind],
    isSingle,
    state: stateOf(group),
    archivedAt: group.archivedAt,
    canDelete: !isProtectedGroup(group.slug),
    outlets: isSingle
      ? []
      : inUse.map((outlet) => ({
          slug: outlet.slug,
          name: outlet.name,
          description: outlet.description,
          linksNote: linksNote(linksInUse(index, group.slug, outlet.slug, now)),
        })),
    archivedOutlets: isSingle
      ? []
      : own.flatMap((outlet): ArchivedOutlet[] => {
          const state = stateOf(outlet);
          return state === "active"
            ? []
            : [
                {
                  slug: outlet.slug,
                  name: outlet.name,
                  state,
                  archivedAt: outlet.archivedAt,
                  erase: eraseLines(menusFor(outlet.slug), linksInUse(index, group.slug, outlet.slug, now)),
                },
              ];
        }),
    wholeNote: isSingle || inUse.length === 0 ? group.name : `${group.name} and its ${count(inUse.length, "outlet")}`,
    wholeLinksNote: linksNote(linksInUse(index, group.slug, null, now)),
    erase: groupErase,
  };
}

/** One archived group or outlet, as the list at the bottom of "All groups" shows it. */
export type ArchivedRow = {
  readonly key: string;
  readonly name: string;
  /** What it is: "Single restaurant", "Hotel", or "An outlet of Zed Hotel". */
  readonly what: string;
  readonly state: Exclude<ManageState, "active">;
  readonly archivedAt: string | null;
  /** The Manage screen of its group, where it is restored or deleted. */
  readonly managePath: string;
  readonly groupSlug: string;
  /** Null for a whole group. */
  readonly outletSlug: string | null;
};

/** The Manage screen's address for a group. */
export function managePath(groupSlug: string): string {
  return `/admin/${groupSlug}/manage`;
}

/**
 * Everything archived, by name: each archived group, and each archived
 * outlet inside a group that is still in use. The outlets of an archived
 * group are not listed by themselves: the group's row covers them.
 */
export function archivedRows(index: StoreIndex): ArchivedRow[] {
  const rows: ArchivedRow[] = [];
  for (const group of index.groups) {
    const groupState = stateOf(group);
    if (groupState !== "active") {
      rows.push({
        key: group.groupId,
        name: group.name,
        what: KIND_LABELS[group.kind],
        state: groupState,
        archivedAt: group.archivedAt,
        managePath: managePath(group.slug),
        groupSlug: group.slug,
        outletSlug: null,
      });
      continue;
    }
    if (group.kind === "single") {
      continue;
    }
    for (const outlet of index.outlets) {
      const outletState = stateOf(outlet);
      if (outlet.groupSlug === group.slug && outletState !== "active") {
        rows.push({
          key: outlet.outletId,
          name: outlet.name,
          what: `An outlet of ${group.name}`,
          state: outletState,
          archivedAt: outlet.archivedAt,
          managePath: managePath(group.slug),
          groupSlug: group.slug,
          outletSlug: outlet.slug,
        });
      }
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}
