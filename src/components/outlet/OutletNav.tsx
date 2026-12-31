/*
 * Location: menu-standards-app/src/components/outlet/OutletNav.tsx
 *
 * The bar above every outlet screen (decisions 77 and 109):
 * - a trail back to the command screen: All groups, then the outlet's
 *   name,
 * - the line of steps, in the order the work happens: Menus, then Plan,
 *   then Build, then Program. It shows where the outlet is. The step being
 *   shown says "you are here", and a step the outlet has passed says
 *   "done".
 *
 * Every step is a link, so no one has to copy and paste an address to get
 * around. The step being shown is marked as the current step for screen
 * readers as well as by sight. Each state is said in words, so the colored
 * line over a step is never the only signal.
 *
 * Each step has a tooltip that says what it is for (decision 113,
 * src/components/ui/Tip.tsx). The bar also includes TipKeys once, which
 * lets the Escape key put a tooltip away on any outlet screen, the
 * Program screen's tabs included.
 *
 * Each screen says which step is current and which steps are done, from
 * what it has already read, so this renders on the server, with no hooks
 * of its own. Program is the outlet's own address, and
 * every tab of the Program screen shows Program as the current step.
 *
 * The bar sits above a screen's card, on the page itself, and is as wide
 * as that card: 760 pixels, or 1080 on the Program screen ("wide").
 */

import Link from "next/link";

import { Tip, withTip } from "@/components/ui/Tip";
import { TipKeys } from "@/components/ui/TipKeys";

import styles from "./OutletNav.module.css";

/** The command screen, where every group and outlet is listed (decision 63). */
const ADMIN_PATH = "/admin";

/**
 * The outlet's steps, in the order the work happens. Each path is added to
 * the outlet's address, and matches a folder under
 * src/app/admin/[group]/[outlet]/. Program is the outlet's own address.
 * The "All groups" screen (src/app/admin/page.tsx) draws the same steps
 * under each outlet, so it reads them from here.
 *
 * "tip" is what a step's tooltip says (decision 113): what the step is
 * for, in one or two short sentences. The last step's tooltip lines up
 * with the right edge, so it stays on the screen.
 */
export const OUTLET_STEPS = [
  { screen: "upload", label: "Menus", path: "/upload", tip: "The menus this outlet's program is built from. Upload a PDF, a photo, or a screenshot.", tipAlign: "start" },
  { screen: "plan", label: "Plan", path: "/plan", tip: "The one page plan for this outlet. Nothing is built until you approve it.", tipAlign: "start" },
  { screen: "build", label: "Build", path: "/build", tip: "Builds the program from the approved plan. A second AI then reads it against the menus.", tipAlign: "start" },
  { screen: "program", label: "Program", path: "", tip: "The finished program. Settle its flags, share it, and see what your team sees.", tipAlign: "end" },
] as const;

export type OutletScreen = (typeof OUTLET_STEPS)[number]["screen"];

/**
 * What a screen knows about how far the outlet has come. A screen leaves
 * out what it has not read.
 */
export type OutletProgress = {
  /** True when at least one menu has been read. */
  readonly menusRead?: boolean;
  /** Whether the latest plan is approved, on a screen that read the plan. */
  readonly planApproved?: boolean;
  /** True when the outlet has a built program. */
  readonly programBuilt?: boolean;
};

/**
 * The steps an outlet has passed. A program is built only from an approved
 * plan, and a plan only from menus that were read, so a later step stands
 * for the ones before it. A screen that read the plan itself has the last
 * word on the Plan step: a plan changed after a build is not done until it
 * is approved again.
 */
export function stepsDone(progress: OutletProgress): OutletScreen[] {
  const built = progress.programBuilt === true;
  const planned = progress.planApproved ?? built;
  const read = progress.menusRead === true || planned || built;
  const done: OutletScreen[] = [];
  if (read) {
    done.push("upload");
  }
  if (planned) {
    done.push("plan");
  }
  if (built) {
    done.push("build");
  }
  return done;
}

type OutletNavProps = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The outlet's name, as the screen shows it. */
  readonly place: string;
  /** The step being shown. */
  readonly current: OutletScreen;
  /** The steps the outlet has passed, from stepsDone. None when the screen does not know. */
  readonly done?: readonly OutletScreen[];
  /** True on the Program screen, whose card is wider. */
  readonly wide?: boolean;
};

export function OutletNav({ groupSlug, outletSlug, place, current, done = [], wide = false }: OutletNavProps) {
  const outletPath = `${ADMIN_PATH}/${groupSlug}/${outletSlug}`;
  return (
    <div className={wide ? `${styles.bar} ${styles.barWide ?? ""}` : styles.bar}>
      <nav aria-label="Where you are">
        <ol className={styles.trail}>
          <li className={styles.trailStep}>
            <Link href={ADMIN_PATH} className={styles.trailLink}>
              All groups
            </Link>
          </li>
          <li className={styles.trailStep}>
            <span aria-hidden="true" className={styles.separator}>
              /
            </span>
            <span className={styles.trailPlace}>{place}</span>
          </li>
        </ol>
      </nav>
      <nav aria-label="Steps for this outlet">
        <ol className={styles.steps}>
          {OUTLET_STEPS.map(({ screen, label, path, tip, tipAlign }, index) => {
            const isCurrent = screen === current;
            const isDone = !isCurrent && done.includes(screen);
            const state = isCurrent ? ", you are here" : isDone ? ", done" : "";
            const tipId = `tip-step-${screen}`;
            return (
              <li key={screen} className={withTip(styles.stepItem)}>
                <Link
                  href={`${outletPath}${path}`}
                  className={isDone ? `${styles.step} ${styles.stepDone ?? ""}` : styles.step}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-describedby={tipId}
                >
                  <span className={styles.stepState}>
                    Step {index + 1}
                    {state}
                  </span>
                  <span className={styles.stepName}>{label}</span>
                </Link>
                <Tip id={tipId} title={label} align={tipAlign}>
                  {tip}
                </Tip>
              </li>
            );
          })}
        </ol>
      </nav>
      <TipKeys />
    </div>
  );
}
