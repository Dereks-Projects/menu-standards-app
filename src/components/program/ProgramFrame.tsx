/*
 * Location: menu-standards-app/src/components/program/ProgramFrame.tsx
 *
 * The frame every tab of the Program screen sits in (decision 109). From
 * the top: the outlet's bar with its line of steps
 * (src/components/outlet/OutletNav.tsx), then one card that holds the
 * program's edition, the tab's title, the tabs, and the tab itself.
 *
 * The tabs, in two groups:
 * - Overview, Review, and Share are the Admin's alone. Overview says where
 *   the program stands. Review holds the checker's flags. Share holds the
 *   links.
 * - Lessons, Flashcards, Role play, and Exam are what the team sees
 *   through a link, drawn by the same pieces (src/components/formats/).
 * The tab being shown is marked as the current page, for screen readers as
 * well as by sight. Maroon marks where you are, and nothing else on the
 * frame is colored (decision 109).
 *
 * Each tab has a tooltip that says what it is for (decision 113,
 * src/components/ui/Tip.tsx). It shows to a resting pointer and to the Tab
 * key, on a wide screen. A tooltip never holds the only copy of anything:
 * every tab also opens with a sentence that says what it is for.
 *
 * The small label over the title is the program's edition. The Overview
 * turns the two around: its title is the edition, and its label says
 * "Program", so the restaurant's name is the largest thing on the screen
 * the Admin sees first.
 *
 * Brand (decisions 37 and 86): the property's name appears here only as
 * content, as its edition. Menu Standards stays the product's name in the
 * site's header.
 *
 * The frame also holds the message shown in place of the screen when there
 * is no program to show: nothing has been built yet, or storage could not
 * be read. That message has no tabs, because there is nothing behind them.
 *
 * No hooks and no browser code, so it renders on the server.
 */

import Link from "next/link";
import type { ReactNode } from "react";

import { OutletNav, type OutletScreen, stepsDone } from "@/components/outlet/OutletNav";
import { Tip, withTip } from "@/components/ui/Tip";

import styles from "./Program.module.css";

/** The outlet a program screen belongs to, as src/lib/tenants/open-outlet.ts returns it. */
export type FrameOutlet = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  readonly place: string;
  /** The program's title, as the property's edition: "Bourbon Steak Edition". */
  readonly edition: string;
  readonly outletPath: string;
};

/** The tabs of the Program screen. Each screen says which one it sits under. */
export type ProgramTab = "overview" | "review" | "share" | "lessons" | "flashcards" | "role-play" | "exam";

type TabEntry = {
  readonly tab: ProgramTab;
  readonly label: string;
  readonly path: string;
  /** What the tab's tooltip says (decision 113): what the tab is for, in one or two short sentences. */
  readonly tip: string;
  /** "end" for the last tabs in the row, so the tooltip stays on the screen. */
  readonly tipAlign: "start" | "end";
};

/** Each path is added to the outlet's address, and matches a folder under src/app/admin/[group]/[outlet]/. */
const ADMIN_TABS: readonly TabEntry[] = [
  { tab: "overview", label: "Overview", path: "", tip: "Where this program stands, and its one next step.", tipAlign: "start" },
  { tab: "review", label: "Review", path: "/review", tip: "What the checker flagged. Nothing is shared until every blocker is settled.", tipAlign: "start" },
  { tab: "share", label: "Share", path: "/share", tip: "Make a link for your team or for a manager. Shut one off at any time.", tipAlign: "start" },
];

const TEAM_TABS: readonly TabEntry[] = [
  { tab: "lessons", label: "Lessons", path: "/lessons", tip: "Every lesson, exactly as your team reads it.", tipAlign: "start" },
  { tab: "flashcards", label: "Flashcards", path: "/flashcards", tip: "One card for each key word on the menus.", tipAlign: "start" },
  { tab: "role-play", label: "Role play", path: "/role-play", tip: "Guest questions to answer out loud.", tipAlign: "end" },
  { tab: "exam", label: "Exam", path: "/exam", tip: "The gate at the end of each track.", tipAlign: "end" },
];

/** A built program stands for the three steps before it: menus read, a plan approved, and a build. */
const STEPS_WITH_A_PROGRAM: readonly OutletScreen[] = stepsDone({ programBuilt: true });

type ProgramFrameProps = {
  readonly outlet: FrameOutlet;
  /** The tab this screen sits under. */
  readonly current: ProgramTab;
  readonly title: string;
  /** The small label over the title. The program's edition unless the screen gives another. */
  readonly eyebrow?: string;
  /** A line under the title, such as "Food lesson". */
  readonly detail?: string | null;
  /** A short line beside the title, such as the version. */
  readonly aside?: ReactNode;
  readonly children: ReactNode;
};

export function ProgramFrame({ outlet, current, title, eyebrow, detail = null, aside = null, children }: ProgramFrameProps) {
  const tab = ({ tab: name, label, path, tip, tipAlign }: TabEntry) => {
    const tipId = `tip-tab-${name}`;
    return (
      <li key={name} className={withTip()}>
        <Link href={`${outlet.outletPath}${path}`} className={styles.tab} aria-current={name === current ? "page" : undefined} aria-describedby={tipId}>
          {label}
        </Link>
        <Tip id={tipId} title={label} align={tipAlign}>
          {tip}
        </Tip>
      </li>
    );
  };
  return (
    <section className={styles.page}>
      <OutletNav groupSlug={outlet.groupSlug} outletSlug={outlet.outletSlug} place={outlet.place} current="program" done={STEPS_WITH_A_PROGRAM} wide />
      <div className={`${styles.card} ${styles.cardWide ?? ""}`}>
        <div className={styles.head}>
          <div className={styles.headText}>
            <p className={styles.edition}>{eyebrow ?? outlet.edition}</p>
            <h1 className={`${styles.title} ${styles.titleLarge ?? ""}`}>{title}</h1>
            {detail !== null && <p className={styles.detail}>{detail}</p>}
          </div>
          {aside !== null && <p className={styles.aside}>{aside}</p>}
        </div>
        <nav aria-label="Program" className={styles.tabsNav}>
          <ul className={styles.tabs}>
            {ADMIN_TABS.map(tab)}
            <li aria-hidden="true" className={styles.tabsDivider} />
            {TEAM_TABS.map(tab)}
          </ul>
        </nav>
        {current === "overview" && <p className={styles.tabsNote}>Review and Share are yours alone. The last four tabs are exactly what your team sees.</p>}
        <div className={current === "overview" ? undefined : styles.body}>{children}</div>
      </div>
    </section>
  );
}

type ProgramMissingProps = {
  readonly outlet: FrameOutlet;
  readonly title: string;
  /** "none" when nothing has been built yet, "failed" when storage could not be read. */
  readonly state: "none" | "failed";
};

/** Shown in place of a program screen when there is no program to show. It has no tabs, and no step is marked done. */
export function ProgramMissing({ outlet, title, state }: ProgramMissingProps) {
  return (
    <section className={styles.page}>
      <OutletNav groupSlug={outlet.groupSlug} outletSlug={outlet.outletSlug} place={outlet.place} current="program" wide />
      <div className={`${styles.card} ${styles.cardWide ?? ""}`}>
        <p className={styles.edition}>{outlet.edition}</p>
        <h1 className={`${styles.title} ${styles.titleLarge ?? ""}`}>{title}</h1>
        {state === "none" ? (
          <>
            <p className={styles.lead}>No program has been built for this outlet yet. Build it from an approved plan.</p>
            <div className={styles.actions}>
              <Link href={`${outlet.outletPath}/build`} className={styles.primaryButton}>
                Go to Build
              </Link>
            </div>
          </>
        ) : (
          <p className={styles.lead}>The program could not be loaded right now. Refresh the page to try again.</p>
        )}
      </div>
    </section>
  );
}
