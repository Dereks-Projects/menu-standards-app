/*
 * Location: menu-standards-app/src/app/admin/page.tsx
 *
 * "All groups", at /admin: the first screen after unlocking (decision
 * 111). It lists every group and outlet, says where each outlet stands in
 * a few words, and gives each one a single button: its one next step.
 *
 * Top to bottom:
 * 1. The title, and a way to record a new group.
 * 2. One line that says how many outlets need the Admin, and which ones.
 * 3. One card for each group. A single restaurant is a card of its own. A
 *    hotel or a restaurant group is one card with its outlets inside.
 *    Each card has a quiet Manage button, which opens the group's Manage
 *    screen (src/app/admin/[group]/manage/page.tsx, decision 116): change
 *    names, archive, restore, and delete.
 * 4. Under each outlet, the same line of steps the outlet's own screens
 *    show (src/components/outlet/OutletNav.tsx): Menus, Plan, Build,
 *    Program. Each step is a link, and says a word or two about itself.
 *    Resting the pointer on a step, or reaching it with the Tab key,
 *    shows a tooltip that says what the step is for (decision 113).
 * 5. "Archived", when anything is: a list that stays closed until it is
 *    asked for. Each row has Restore, and Manage for anything more. It is
 *    a plain details element, so it opens without any script.
 *
 * This page decides nothing. Where an outlet stands, its next step, and
 * the words for both come from src/lib/tenants/outlet-stand.ts, which is
 * tested by itself. Code does the counting, never the AI.
 *
 * Locked. The password gate (src/proxy.ts) checks first, and this page
 * checks the pass again itself (decision 18a). The gate is a door and a
 * cost control, not user accounts.
 *
 * Where the facts come from. Nothing was added for this screen, so it
 * costs and waits no more than the page it replaced:
 * - Groups, outlets, programs, and links: the index
 *   (src/lib/storage/index-store.ts).
 * - Menus read and the plan: one listing of storage on every visit counts
 *   each outlet's reader records and finds its latest plan version
 *   (src/lib/storage/blob.ts); each latest plan is then read for its
 *   status (src/lib/storage/plan-store.ts). If any of this fails, the
 *   page still shows every outlet, says the figures are unavailable, and
 *   stands each outlet on what the index alone knows.
 * The program files are not opened here. The page can say "Flags to
 * settle" but not how many: the count is on the outlet's Review tab.
 *
 * Group and outlet names were typed by the Admin and are only ever shown
 * as text. Archived groups and outlets are left out of the cards and the
 * top line, and listed under "Archived"
 * (src/lib/tenants/manage-view.ts). Groups are listed by name.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { RestoreButton } from "@/components/manage/RestoreButton";
import { OUTLET_STEPS, stepsDone } from "@/components/outlet/OutletNav";
import { LocalDate } from "@/components/ui/LocalDate";
import { Tip, withTip } from "@/components/ui/Tip";
import { TipKeys } from "@/components/ui/TipKeys";
import { requireUnlocked } from "@/lib/auth/guard";
import { type Group, type Outlet, outletPath } from "@/lib/schemas/tenant";
import { outletCountKey, summarizeOutletFiles } from "@/lib/storage/blob";
import { readIndex } from "@/lib/storage/index-store";
import { readPlanVersion } from "@/lib/storage/plan-store";
import { archivedRows, KIND_LABELS, managePath } from "@/lib/tenants/manage-view";
import {
  type Need,
  needSummary,
  outletFacts,
  type OutletFiles,
  type OutletStand,
  outletStand,
  type StandTone,
} from "@/lib/tenants/outlet-stand";

import styles from "./Admin.module.css";

export const metadata: Metadata = {
  title: "All groups",
};

const PAGE_PATH = "/admin";
const NEW_GROUP_PATH = "/admin/new";

/** "/admin/seagate/pool-bar", as the browser shows an outlet's address. */
function adminOutletPath(groupSlug: string, outletSlug: string): string {
  return `${PAGE_PATH}${outletPath(groupSlug, outletSlug)}`;
}

/** "1 outlet", "3 outlets". */
function count(amount: number, word: string): string {
  return `${amount} ${word}${amount === 1 ? "" : "s"}`;
}

type GroupEntry = {
  readonly group: Group;
  readonly outlets: readonly Outlet[];
};

/** Active groups by name, each with its active outlets in the order they were added. */
function activeGroups(groups: readonly Group[], outlets: readonly Outlet[]): GroupEntry[] {
  const outletsByGroup = new Map<string, Outlet[]>();
  for (const outlet of outlets) {
    if (outlet.archivedAt !== null) {
      continue;
    }
    const groupOutlets = outletsByGroup.get(outlet.groupSlug) ?? [];
    groupOutlets.push(outlet);
    outletsByGroup.set(outlet.groupSlug, groupOutlets);
  }
  return groups
    .filter((group) => group.archivedAt === null)
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
    .map((group) => ({ group, outlets: outletsByGroup.get(group.slug) ?? [] }));
}

/**
 * Menus read and the latest plan for every active outlet, keyed by
 * outletCountKey, or null when storage could not be read.
 */
async function loadOutletFiles(entries: readonly GroupEntry[]): Promise<ReadonlyMap<string, OutletFiles> | null> {
  try {
    const figures = await summarizeOutletFiles();
    const files = new Map<string, OutletFiles>();
    await Promise.all(
      entries.flatMap(({ group, outlets }) =>
        outlets.map(async (outlet) => {
          const key = outletCountKey(group.slug, outlet.slug);
          const found = figures.get(key);
          const version = found?.latestPlanVersion ?? null;
          const plan = version === null ? null : await readPlanVersion(group.slug, outlet.slug, version);
          files.set(key, {
            menusRead: found?.menusRead ?? 0,
            plan: plan === null ? null : { status: plan.status, version: plan.version },
          });
        }),
      ),
    );
    return files;
  } catch (error) {
    console.error("Loading outlet figures failed.", error);
    return null;
  }
}

/** The small mark beside an outlet's standing. It only repeats what the words say. */
const TONE_CLASSES: Readonly<Record<StandTone, string | undefined>> = {
  done: styles.dotDone,
  waiting: styles.dotWaiting,
  idle: undefined,
};

/** One outlet as the page draws it: where it is, what it is called, and where it stands. */
type OutletRow = {
  readonly key: string;
  /** The outlet's own address under Admin. */
  readonly path: string;
  /** The name its card shows. A single restaurant goes by its group's name. */
  readonly name: string;
  /** A line under the name: the kind of group for a single restaurant, or the outlet's own description. */
  readonly detail: string;
  readonly stand: OutletStand;
};

type OutletBlockProps = {
  readonly row: OutletRow;
  /** A single restaurant's name is the card's heading. An outlet inside a group sits one level below the group's name. */
  readonly level: 2 | 3;
  /** The group's Manage screen, for a single restaurant, whose card has no header to hold the button. */
  readonly manage?: string;
};

/** The quiet button that opens a group's Manage screen. */
function ManageLink({ href, name }: { readonly href: string; readonly name: string }) {
  return (
    <Link href={href} className={styles.secondaryButton} aria-label={`Manage ${name}`}>
      Manage
    </Link>
  );
}

/** One outlet: its name, where it stands, its one next step, and its line of steps. */
function OutletBlock({ row, level, manage }: OutletBlockProps) {
  const { stand } = row;
  const done = stepsDone(stand.progress);
  const toneClass = TONE_CLASSES[stand.tone];
  return (
    <>
      <div className={styles.outletTop}>
        <div className={styles.outletText}>
          {level === 2 ? <h2 className={styles.outletTitle}>{row.name}</h2> : <h3 className={styles.outletTitle}>{row.name}</h3>}
          {row.detail !== "" && <p className={styles.outletDetail}>{row.detail}</p>}
          <p className={styles.stand}>
            <span aria-hidden="true" className={toneClass === undefined ? styles.dot : `${styles.dot} ${toneClass}`} />
            <span className={styles.standTitle}>{stand.title}</span>
            <span className={styles.standLine}>{stand.line}</span>
          </p>
        </div>
        <div className={styles.outletButtons}>
          {manage !== undefined && <ManageLink href={manage} name={row.name} />}
          <Link
            href={`${row.path}${stand.action.path}`}
            className={styles.primaryButton}
            aria-label={`${stand.action.label}, ${row.name}`}
          >
            {stand.action.label}
          </Link>
        </div>
      </div>
      <ol className={styles.steps} aria-label={`Steps for ${row.name}`}>
        {OUTLET_STEPS.map(({ screen, label, path, tip, tipAlign }, index) => {
          const tipId = `tip-${row.key}-${screen}`;
          const isNow = stand.now === screen;
          const isDone = !isNow && done.includes(screen);
          const state = isNow ? ", now" : isDone ? ", done" : "";
          const stepClass = isNow ? `${styles.step} ${styles.stepNow ?? ""}` : isDone ? `${styles.step} ${styles.stepDone ?? ""}` : styles.step;
          return (
            <li key={screen} className={withTip(styles.stepItem)}>
              <Link href={`${row.path}${path}`} className={stepClass} aria-describedby={tipId}>
                <span className={styles.stepState}>
                  Step {index + 1}
                  {state}
                </span>
                <span className={styles.stepName}>{label}</span>
                <span className={styles.stepNote}>{stand.notes[screen]}</span>
              </Link>
              <Tip id={tipId} title={label} align={tipAlign}>
                {tip}
              </Tip>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export default async function AllGroupsPage() {
  await requireUnlocked(PAGE_PATH);

  const index = await readIndex();
  const entries = activeGroups(index.groups, index.outlets);
  const files = await loadOutletFiles(entries);
  const now = new Date();

  const cards = entries.map(({ group, outlets }) => {
    // A single restaurant is a group of one, and its card is the outlet itself.
    const isSingle = group.kind === "single" && outlets.length === 1;
    const rows = outlets.map((outlet): OutletRow => {
      const key = outletCountKey(group.slug, outlet.slug);
      const outletFiles = files === null ? null : (files.get(key) ?? { menusRead: 0, plan: null });
      return {
        key: outlet.outletId,
        path: adminOutletPath(group.slug, outlet.slug),
        name: isSingle ? group.name : outlet.name,
        detail: isSingle ? KIND_LABELS[group.kind] : outlet.description,
        stand: outletStand(outletFacts(index, group.slug, outlet.slug, outletFiles, now)),
      };
    });
    return { group, isSingle, rows };
  });

  const archived = archivedRows(index);
  const allRows = cards.flatMap((card) => card.rows);
  const needs = allRows.flatMap((row): Need[] => (row.stand.need === null ? [] : [{ name: row.name, need: row.stand.need }]));
  const summary = needSummary(needs);

  return (
    <section className={styles.page}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.topText}>
            <h1 className={styles.title}>All groups</h1>
            <p className={styles.lead}>Every restaurant you have set up, where each one stands, and its one next step.</p>
          </div>
          <Link href={NEW_GROUP_PATH} className={styles.secondaryButton}>
            New group
          </Link>
        </div>

        {allRows.length > 0 && (
          <p className={styles.needs}>
            <span className={styles.needsLead}>{summary.lead}</span>
            {summary.detail !== "" && <span className={styles.needsDetail}> {summary.detail}</span>}
          </p>
        )}

        {files === null && (
          <p className={styles.notice} role="status">
            Menu counts and plans could not be loaded right now. Refresh the page to try again.
          </p>
        )}

        {cards.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No groups yet</p>
            <p className={styles.emptyText}>Record your first restaurant, hotel, or restaurant group to begin.</p>
            <Link href={NEW_GROUP_PATH} className={styles.primaryButton}>
              Record your first group
            </Link>
          </div>
        ) : (
          <ul className={styles.groups}>
            {cards.map(({ group, isSingle, rows }) => {
              const only = isSingle ? rows[0] : undefined;
              return (
                <li key={group.groupId} className={styles.group}>
                  {only !== undefined ? (
                    <OutletBlock row={only} level={2} manage={managePath(group.slug)} />
                  ) : (
                    <>
                      <div className={styles.groupHeader}>
                        <div className={styles.groupHeaderText}>
                          <h2 className={styles.groupTitle}>{group.name}</h2>
                          <p className={styles.groupKind}>
                            {KIND_LABELS[group.kind]}, {count(rows.length, "outlet")}
                          </p>
                        </div>
                        <ManageLink href={managePath(group.slug)} name={group.name} />
                      </div>
                      {rows.length === 0 ? (
                        <p className={styles.noOutlets}>This group has no active outlets.</p>
                      ) : (
                        <ul className={styles.outlets}>
                          {rows.map((row) => (
                            <li key={row.key} className={styles.outlet}>
                              <OutletBlock row={row} level={3} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {archived.length > 0 && (
          <details className={styles.archived}>
            <summary className={styles.archivedSummary}>
              <h2 className={styles.archivedTitle}>Archived ({archived.length})</h2>
              <span className={styles.archivedToggle}>
                <span className={styles.whenClosed}>Show archived</span>
                <span className={styles.whenOpen}>Hide archived</span>
              </span>
            </summary>
            <p className={styles.archivedNote}>Off the list above, with links paused. Nothing is erased. Restore brings one back as it was.</p>
            <ul className={styles.archivedList}>
              {archived.map((row) => (
                <li key={row.key} className={styles.archivedRow}>
                  <div className={styles.archivedText}>
                    <p className={styles.archivedName}>{row.name}</p>
                    {row.state === "deleting" ? (
                      <p className={styles.archivedFacts}>{row.what}. Its delete did not finish. Open Manage to finish it.</p>
                    ) : (
                      <p className={styles.archivedFacts}>
                        {row.what}. Archived
                        {row.archivedAt !== null && <LocalDate iso={row.archivedAt} before=" " />}. Its links are paused.
                      </p>
                    )}
                  </div>
                  <div className={styles.archivedButtons}>
                    <ManageLink href={row.managePath} name={row.name} />
                    {row.state === "archived" && <RestoreButton groupSlug={row.groupSlug} outletSlug={row.outletSlug} name={row.name} />}
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <TipKeys />
    </section>
  );
}
