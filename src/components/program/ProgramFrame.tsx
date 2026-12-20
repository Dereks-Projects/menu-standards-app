/*
 * Location: menu-standards-app/src/components/program/ProgramFrame.tsx
 *
 * The frame every program screen sits in: the outlet's navigation bar, an
 * optional way back, the screen's title, and the outlet's name. The
 * program home, a lesson, the flashcards, role play, and the exam all use
 * it, so they look and move the same way.
 *
 * It also holds the message shown in place of a screen when there is no
 * program to show: nothing has been built yet, or storage could not be
 * read.
 *
 * No hooks and no browser code, so it renders on the server.
 */

import Link from "next/link";
import type { ReactNode } from "react";

import { OutletNav } from "@/components/outlet/OutletNav";

import styles from "./Program.module.css";

/** The outlet a program screen belongs to, as src/lib/tenants/open-outlet.ts returns it. */
export type FrameOutlet = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  readonly place: string;
  readonly outletPath: string;
};

type ProgramFrameProps = {
  readonly outlet: FrameOutlet;
  readonly title: string;
  /** A way back to the program home, shown above the title on every screen below it. */
  readonly back?: boolean;
  /** A small label over the title, such as the track. */
  readonly eyebrow?: string;
  readonly children: ReactNode;
};

export function ProgramFrame({ outlet, title, back = false, eyebrow, children }: ProgramFrameProps) {
  return (
    <section className={styles.page}>
      <div className={styles.card}>
        <OutletNav groupSlug={outlet.groupSlug} outletSlug={outlet.outletSlug} place={outlet.place} current="program" />
        {back && (
          <Link href={outlet.outletPath} className={styles.back}>
            <span aria-hidden="true">‹</span> Program
          </Link>
        )}
        {eyebrow !== undefined && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.place}>{outlet.place}</p>
        {children}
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

/** Shown in place of a program screen when there is no program to show. */
export function ProgramMissing({ outlet, title, state }: ProgramMissingProps) {
  return (
    <ProgramFrame outlet={outlet} title={title}>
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
    </ProgramFrame>
  );
}
