/*
 * Location: menu-standards-app/src/lib/tenants/manage-group.ts
 *
 * The rules for changing a group or an outlet after it was created
 * (decision 116): changing a name, archiving, restoring, and deleting.
 * The Manage route (src/app/api/groups/manage/route.ts) calls these, the
 * same way the new group route calls src/lib/tenants/create-group.ts.
 *
 * This file only works out the next state of the index. It reads no
 * storage and erases nothing, so every rule can be tested without storage
 * and the rules stay the same when the index moves to a database.
 *
 * What each change does:
 * - Rename: a group's name and type, and each outlet's name and
 *   description. An address (slug) never changes (decision 19), so every
 *   link already handed out keeps working.
 * - Archive: the group or outlet leaves "All groups", its screens close,
 *   and its links stop opening. Nothing is erased. Every screen and route
 *   already refuses an archived group or outlet, so archiving is one date
 *   on one record. Archiving a group covers every outlet in it without
 *   touching the outlets' own records.
 * - Restore: the date is cleared, and everything is as it was.
 * - Delete: offered only for something already archived, and only after
 *   its name is typed. It cannot be undone. It runs in three steps, so a
 *   failure part way can never leave a group that looks whole and is not:
 *     1. beginDelete marks the record with deletingAt. From here it can
 *        only be finished, never restored.
 *     2. The route erases its files (src/lib/storage/blob.ts).
 *     3. finishDelete removes its records: the group or outlet, its
 *        programs, and its links.
 *   A delete that was cut short shows on the Manage screen, where one
 *   press finishes it.
 *
 * Test Kitchen is the standing test record (decision 66). It can be
 * renamed and archived like any other group, and never deleted.
 *
 * Server only.
 */

import { cleanWords } from "@/lib/engine/flags";
import type { Group, GroupKind, Outlet } from "@/lib/schemas/tenant";
import { findGroup, findOutlet, type StoreIndex } from "@/lib/storage/index-store";

/** The longest name, as src/lib/schemas/tenant.ts holds it. */
export const NAME_MAX = 120;

/** The longest description of an outlet, as src/lib/schemas/tenant.ts holds it. */
export const DESCRIPTION_MAX = 200;

/** Groups that can never be deleted. Test Kitchen is the standing test record (decision 66). */
const PROTECTED_GROUP_SLUGS: ReadonlySet<string> = new Set(["test-kitchen"]);

/** True for a group that can never be deleted. */
export function isProtectedGroup(groupSlug: string): boolean {
  return PROTECTED_GROUP_SLUGS.has(groupSlug);
}

/** A rule a request broke. Its message is written for the screen. */
export class ManageRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ManageRuleError";
  }
}

/** A whole group, or one outlet inside it. */
export type ManageTarget = {
  readonly groupSlug: string;
  /** Null means the whole group. */
  readonly outletSlug: string | null;
};

const NO_GROUP = "That group does not exist.";
const NO_OUTLET = "That outlet does not exist.";
const DELETE_STARTED = "Its delete has already started. It can only be finished, not changed or restored.";
const GROUP_ARCHIVED = "This group is archived. Restore the group first.";
const SINGLE_AS_A_WHOLE = "A single restaurant is archived, restored, and deleted as a whole.";

/** The group a request names, or a refusal in words for the screen. */
function requireGroup(index: StoreIndex, groupSlug: string): Group {
  const group = findGroup(index, groupSlug);
  if (group === null) {
    throw new ManageRuleError(NO_GROUP);
  }
  return group;
}

/**
 * The outlet a request names, inside a group that is in use. An outlet is
 * archived, restored, and deleted by itself only inside a hotel or a
 * restaurant group that is not archived: a single restaurant is handled as
 * a whole, and so is an archived group.
 */
function requireOutletInActiveGroup(index: StoreIndex, groupSlug: string, outletSlug: string): Outlet {
  const group = requireGroup(index, groupSlug);
  const outlet = findOutlet(index, groupSlug, outletSlug);
  if (outlet === null) {
    throw new ManageRuleError(NO_OUTLET);
  }
  if (group.kind === "single") {
    throw new ManageRuleError(SINGLE_AS_A_WHOLE);
  }
  if (group.deletingAt !== null) {
    throw new ManageRuleError(DELETE_STARTED);
  }
  if (group.archivedAt !== null) {
    throw new ManageRuleError(GROUP_ARCHIVED);
  }
  return outlet;
}

function withGroup(index: StoreIndex, groupSlug: string, change: (group: Group) => Group): StoreIndex {
  return { ...index, groups: index.groups.map((group) => (group.slug === groupSlug ? change(group) : group)) };
}

function withOutlet(index: StoreIndex, groupSlug: string, outletSlug: string, change: (outlet: Outlet) => Outlet): StoreIndex {
  return {
    ...index,
    outlets: index.outlets.map((outlet) => (outlet.groupSlug === groupSlug && outlet.slug === outletSlug ? change(outlet) : outlet)),
  };
}

/* Names */

/** A name as it is stored: no hidden marks, no control characters, single spaces. It is only ever shown as text. */
function cleanName(text: string, label: string): string {
  const name = cleanWords(text);
  if (name.length === 0) {
    throw new ManageRuleError(`${label}: this is required.`);
  }
  if (name.length > NAME_MAX) {
    throw new ManageRuleError(`${label}: use at most ${NAME_MAX} characters.`);
  }
  return name;
}

function cleanDescription(text: string, label: string): string {
  const description = cleanWords(text);
  if (description.length > DESCRIPTION_MAX) {
    throw new ManageRuleError(`${label}: use at most ${DESCRIPTION_MAX} characters.`);
  }
  return description;
}

/** The types a hotel or a restaurant group can change between. A single restaurant stays one. */
export type MultiOutletKind = Exclude<GroupKind, "single">;

export type RenameRequest = {
  readonly groupSlug: string;
  /** The group's name. For a single restaurant it is the restaurant's name, and its one outlet takes it too. */
  readonly name: string;
  /** Left out for a single restaurant, and when the type is not changing. */
  readonly kind?: MultiOutletKind | undefined;
  /** The outlets whose names are being saved. Left empty for a single restaurant. */
  readonly outlets: readonly { readonly slug: string; readonly name: string; readonly description: string }[];
};

/**
 * The index with new names saved. Only a group and outlets that are in
 * use can be renamed. An outlet the request leaves out keeps its name.
 */
export function renameInIndex(index: StoreIndex, request: RenameRequest): StoreIndex {
  const group = requireGroup(index, request.groupSlug);
  if (group.deletingAt !== null) {
    throw new ManageRuleError(DELETE_STARTED);
  }
  if (group.archivedAt !== null) {
    throw new ManageRuleError("This group is archived. Restore it before changing its names.");
  }
  const groupName = cleanName(request.name, group.kind === "single" ? "Restaurant name" : "Group name");

  if (group.kind === "single") {
    if (request.kind !== undefined || request.outlets.length > 0) {
      throw new ManageRuleError("A single restaurant has one name and no outlets of its own to rename.");
    }
    // A single restaurant is a group of one, and its outlet shares its name (src/lib/schemas/tenant.ts).
    const renamed = withGroup(index, group.slug, (current) => ({ ...current, name: groupName }));
    const own = index.outlets.filter((outlet) => outlet.groupSlug === group.slug);
    const only = own.length === 1 ? own[0] : undefined;
    return only === undefined ? renamed : withOutlet(renamed, group.slug, only.slug, (outlet) => ({ ...outlet, name: groupName }));
  }

  const seen = new Set<string>();
  const changes = new Map<string, { readonly name: string; readonly description: string }>();
  request.outlets.forEach((input, position) => {
    const label = `Outlet ${position + 1}`;
    const outlet = findOutlet(index, group.slug, input.slug);
    if (outlet === null || outlet.archivedAt !== null || outlet.deletingAt !== null) {
      throw new ManageRuleError(`${label}: that outlet is not in use in this group. Reload the page.`);
    }
    if (seen.has(input.slug)) {
      throw new ManageRuleError(`${label}: that outlet is listed twice.`);
    }
    seen.add(input.slug);
    changes.set(input.slug, {
      name: cleanName(input.name, `${label} name`),
      description: cleanDescription(input.description, `${label} description`),
    });
  });

  const kind = request.kind ?? group.kind;
  return {
    ...index,
    groups: index.groups.map((current) => (current.slug === group.slug ? { ...current, name: groupName, kind } : current)),
    outlets: index.outlets.map((outlet) => {
      const change = outlet.groupSlug === group.slug ? changes.get(outlet.slug) : undefined;
      return change === undefined ? outlet : { ...outlet, name: change.name, description: change.description };
    }),
  };
}

/* Archive and restore */

/**
 * The index with a group or an outlet archived. Archiving something that
 * is already archived changes nothing, so pressing twice is safe.
 */
export function archiveInIndex(index: StoreIndex, target: ManageTarget, now: Date): StoreIndex {
  const stamp = now.toISOString();
  if (target.outletSlug === null) {
    const group = requireGroup(index, target.groupSlug);
    if (group.deletingAt !== null) {
      throw new ManageRuleError(DELETE_STARTED);
    }
    return group.archivedAt !== null ? index : withGroup(index, group.slug, (current) => ({ ...current, archivedAt: stamp }));
  }
  const outlet = requireOutletInActiveGroup(index, target.groupSlug, target.outletSlug);
  if (outlet.deletingAt !== null) {
    throw new ManageRuleError(DELETE_STARTED);
  }
  return outlet.archivedAt !== null ? index : withOutlet(index, outlet.groupSlug, outlet.slug, (current) => ({ ...current, archivedAt: stamp }));
}

/**
 * The index with a group or an outlet restored. Restoring something that
 * is in use changes nothing. Once a delete has begun, nothing is restored:
 * some of its files may already be gone.
 */
export function restoreInIndex(index: StoreIndex, target: ManageTarget): StoreIndex {
  if (target.outletSlug === null) {
    const group = requireGroup(index, target.groupSlug);
    if (group.deletingAt !== null) {
      throw new ManageRuleError(DELETE_STARTED);
    }
    return group.archivedAt === null ? index : withGroup(index, group.slug, (current) => ({ ...current, archivedAt: null }));
  }
  const outlet = requireOutletInActiveGroup(index, target.groupSlug, target.outletSlug);
  if (outlet.deletingAt !== null) {
    throw new ManageRuleError(DELETE_STARTED);
  }
  return outlet.archivedAt === null ? index : withOutlet(index, outlet.groupSlug, outlet.slug, (current) => ({ ...current, archivedAt: null }));
}

/* Delete */

/**
 * Step 1 of a delete: the index with the group or outlet marked as being
 * deleted. Refuses unless it is archived and "confirmName" is its name,
 * typed exactly. A delete that has already begun needs no name again, so
 * it can be finished with one press.
 */
export function beginDelete(index: StoreIndex, target: ManageTarget, confirmName: string, now: Date): StoreIndex {
  const stamp = now.toISOString();
  if (target.outletSlug === null) {
    const group = requireGroup(index, target.groupSlug);
    if (isProtectedGroup(group.slug)) {
      throw new ManageRuleError(`${group.name} is the standing test record. It can be archived, and it cannot be deleted.`);
    }
    if (group.deletingAt !== null) {
      return index;
    }
    if (group.archivedAt === null) {
      throw new ManageRuleError("Archive this group first. Only something archived can be deleted.");
    }
    if (cleanWords(confirmName) !== group.name) {
      throw new ManageRuleError("The name you typed does not match. Nothing was deleted.");
    }
    return withGroup(index, group.slug, (current) => ({ ...current, deletingAt: stamp }));
  }
  const outlet = requireOutletInActiveGroup(index, target.groupSlug, target.outletSlug);
  if (outlet.deletingAt !== null) {
    return index;
  }
  if (outlet.archivedAt === null) {
    throw new ManageRuleError("Archive this outlet first. Only something archived can be deleted.");
  }
  if (cleanWords(confirmName) !== outlet.name) {
    throw new ManageRuleError("The name you typed does not match. Nothing was deleted.");
  }
  return withOutlet(index, outlet.groupSlug, outlet.slug, (current) => ({ ...current, deletingAt: stamp }));
}

/**
 * Step 3 of a delete, after the files are erased: the index without the
 * group or outlet, its programs, and its links. Refuses unless step 1
 * marked it, so nothing is removed that was not confirmed. Finishing a
 * delete that already finished changes nothing.
 */
export function finishDelete(index: StoreIndex, target: ManageTarget): StoreIndex {
  const group = findGroup(index, target.groupSlug);
  if (group === null) {
    return index;
  }
  if (target.outletSlug === null) {
    if (group.deletingAt === null) {
      throw new ManageRuleError("This group is not being deleted.");
    }
    return {
      ...index,
      groups: index.groups.filter((current) => current.slug !== group.slug),
      outlets: index.outlets.filter((outlet) => outlet.groupSlug !== group.slug),
      programs: index.programs.filter((program) => program.groupSlug !== group.slug),
      links: index.links.filter((link) => link.groupSlug !== group.slug),
    };
  }
  const outletSlug = target.outletSlug;
  const outlet = findOutlet(index, group.slug, outletSlug);
  if (outlet === null) {
    return index;
  }
  if (outlet.deletingAt === null) {
    throw new ManageRuleError("This outlet is not being deleted.");
  }
  const isThisOutlet = (entry: { readonly groupSlug: string; readonly outletSlug: string | null }): boolean =>
    entry.groupSlug === group.slug && entry.outletSlug === outletSlug;
  return {
    ...index,
    outlets: index.outlets.filter((current) => !(current.groupSlug === group.slug && current.slug === outletSlug)),
    programs: index.programs.filter((program) => !isThisOutlet(program)),
    links: index.links.filter((link) => !isThisOutlet(link)),
  };
}
