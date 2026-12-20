/*
 * Location: menu-standards-app/src/components/outlet/OutletNav.tsx
 *
 * The navigation bar at the top of every outlet screen (decision 77):
 * - a trail back to the command screen: Admin, then the outlet's name,
 * - tabs between the outlet's screens, in the order the work happens:
 *   Upload menus, then Plan, then Build.
 * The tab for the screen being shown is marked as the current page, for
 * screen readers as well as by sight, so no one has to copy and paste an
 * address to get around.
 *
 * Each screen says which tab is current, so this works the same on the
 * server and in the browser, with no hooks. The program screens join the
 * tabs in Phase 7, and the short guidance notes ("navnotes") planned for
 * Phase 7 attach to this bar.
 */

import Link from "next/link";

import styles from "./OutletNav.module.css";

/** The command screen, where every group and outlet is listed (decision 63). */
const ADMIN_PATH = "/admin";

/** The outlet screens, in the order the work happens. Each segment is the folder under src/app/admin/[group]/[outlet]/. */
const OUTLET_SCREENS = [
  { screen: "upload", label: "Upload menus" },
  { screen: "plan", label: "Plan" },
  { screen: "build", label: "Build" },
] as const;

export type OutletScreen = (typeof OUTLET_SCREENS)[number]["screen"];

type OutletNavProps = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The outlet's name, as the screen shows it. */
  readonly place: string;
  /** The screen being shown. */
  readonly current: OutletScreen;
};

export function OutletNav({ groupSlug, outletSlug, place, current }: OutletNavProps) {
  const outletPath = `${ADMIN_PATH}/${groupSlug}/${outletSlug}`;
  return (
    <div className={styles.bar}>
      <nav aria-label="Breadcrumb">
        <ol className={styles.trail}>
          <li className={styles.trailStep}>
            <Link href={ADMIN_PATH} className={styles.trailLink}>
              Admin
            </Link>
          </li>
          <li className={styles.trailStep}>
            <span aria-hidden="true" className={styles.separator}>
              ›
            </span>
            <span className={styles.trailPlace}>{place}</span>
          </li>
        </ol>
      </nav>
      <nav aria-label="Outlet screens">
        <ul className={styles.tabs}>
          {OUTLET_SCREENS.map(({ screen, label }) => (
            <li key={screen}>
              <Link
                href={`${outletPath}/${screen}`}
                className={styles.tab}
                aria-current={screen === current ? "page" : undefined}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
