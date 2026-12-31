/*
 * Location: menu-standards-app/src/app/admin/[group]/manage/page.tsx
 *
 * The Manage screen for one group, at /admin/{group}/manage (decision
 * 116): change names, archive, restore, and delete. "All groups"
 * (src/app/admin/page.tsx) links here from each group's Manage button and
 * from its "Archived" list.
 *
 * "manage" is a reserved name (src/lib/slugs/reserved.ts), so no outlet
 * can ever take this address.
 *
 * Checks, in the same order as every outlet screen
 * (src/lib/tenants/open-outlet.ts):
 * 1. The address is a valid slug.
 * 2. This browser holds a valid pass. The password gate (src/proxy.ts)
 *    checks first, and this page checks again (decision 18a). The gate is
 *    a door and a cost control, not user accounts.
 * 3. The group exists in the index.
 * The pass is checked before anything about the address is revealed, so a
 * locked visitor cannot learn which groups exist.
 *
 * Unlike an outlet screen, this page opens an archived group: it is where
 * an archived group is restored or deleted.
 *
 * This page decides nothing. What the group offers comes from
 * src/lib/tenants/manage-view.ts, and the panel
 * (src/components/manage/ManagePanel.tsx) draws it. Every press is
 * checked again by the route.
 *
 * Where the facts come from:
 * - The group, its outlets, and its links: the index
 *   (src/lib/storage/index-store.ts).
 * - Menus read, shown only in a delete box: one listing of storage
 *   (src/lib/storage/blob.ts), and only when something here is archived.
 *   If the listing fails, the box still lists what will be erased, without
 *   the count.
 *
 * Group and outlet names were typed by the Admin and are only ever shown
 * as text.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ManagePanel } from "@/components/manage/ManagePanel";
import { requireUnlocked } from "@/lib/auth/guard";
import { SlugSchema } from "@/lib/schemas/common";
import { outletCountKey, summarizeOutletFiles } from "@/lib/storage/blob";
import { readIndex, type StoreIndex } from "@/lib/storage/index-store";
import { managePath, manageView, type MenusRead } from "@/lib/tenants/manage-view";

import styles from "@/components/manage/Manage.module.css";

export const metadata: Metadata = {
  title: "Manage",
};

const ALL_GROUPS_PATH = "/admin";

type ManageParams = Promise<{ group: string }>;

/** Menus read for each outlet of one group, by outlet slug, or null when storage could not be listed. */
async function loadMenusRead(index: StoreIndex, groupSlug: string): Promise<MenusRead> {
  try {
    const figures = await summarizeOutletFiles();
    const menus = new Map<string, number>();
    for (const outlet of index.outlets) {
      if (outlet.groupSlug === groupSlug) {
        menus.set(outlet.slug, figures.get(outletCountKey(groupSlug, outlet.slug))?.menusRead ?? 0);
      }
    }
    return menus;
  } catch (error) {
    console.error("Loading menu counts for the Manage screen failed.", error);
    return null;
  }
}

export default async function ManagePage({ params }: { readonly params: ManageParams }) {
  const { group: groupSlug } = await params;
  const isValidAddress = SlugSchema.safeParse(groupSlug).success;

  // The pass is checked before anything about the address is revealed.
  await requireUnlocked(isValidAddress ? managePath(groupSlug) : undefined);
  if (!isValidAddress) {
    notFound();
  }

  const index = await readIndex();
  const now = new Date();
  const first = manageView(index, groupSlug, null, now);
  if (first === null) {
    notFound();
  }

  // The menu count appears only in a delete box, and a delete box appears only for something archived.
  const showsDeleteBox = first.state === "archived" || first.archivedOutlets.some((outlet) => outlet.state === "archived");
  const view = showsDeleteBox ? (manageView(index, groupSlug, await loadMenusRead(index, groupSlug), now) ?? first) : first;

  return (
    <section className={styles.page}>
      <div className={styles.inner}>
        <nav aria-label="Where you are">
          <ol className={styles.trail}>
            <li className={styles.trailStep}>
              <Link href={ALL_GROUPS_PATH} className={styles.trailLink}>
                All groups
              </Link>
            </li>
            <li className={styles.trailStep}>
              <span aria-hidden="true" className={styles.separator}>
                /
              </span>
              <span className={styles.trailPlace}>Manage</span>
            </li>
          </ol>
        </nav>
        <h1 className={styles.title}>Manage {view.name}</h1>
        {view.state === "active" && <p className={styles.lead}>Change a name, archive what is not in use, or bring it back.</p>}
        <ManagePanel view={view} />
      </div>
    </section>
  );
}
