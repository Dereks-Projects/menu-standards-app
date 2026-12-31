/*
 * Location: menu-standards-app/src/components/formats/LessonPager.tsx
 *
 * Shows a lesson one part at a time (decision 113). A bar at the top says
 * where the reader is, such as "Part 1 of 3", and a Next button at the
 * bottom names the part it leads to. "Previous part" is beside it from
 * the second part on. It is not called "Back", because a practice tool on
 * the same screen can have a Back button of its own.
 *
 * LessonView.tsx writes every part on the server and hands them to this
 * file as its children, in order. This file only decides which one is
 * showing. The others stay on the page, hidden, so an answer given in a
 * practice tool or a question is still there when the reader comes back
 * to it.
 *
 * Moving to another part brings the bar to the top of the screen and puts
 * the keyboard and a screen reader on it, so the new part is read from
 * its start.
 *
 * Nothing is recorded or sent anywhere. Reloading the page starts the
 * lesson at its first part (decision 88).
 *
 * A browser file: it keeps track of which part is showing.
 */

"use client";

import { Children, type ReactNode, useEffect, useRef, useState } from "react";

import styles from "./Formats.module.css";

/** One part of the lesson, as the bar and the Next button name it. */
export type LessonStep = {
  readonly id: string;
  /** What the bar says while this part is showing: "Part 1 of 3". */
  readonly label: string;
  /** What the Next button that leads here says after "Next:". */
  readonly name: string;
};

type LessonPagerProps = {
  /** One for each child, in the same order. */
  readonly steps: readonly LessonStep[];
  readonly children: ReactNode;
};

export function LessonPager({ steps, children }: LessonPagerProps) {
  const pages = Children.toArray(children);
  const count = Math.min(pages.length, steps.length);
  const [current, setCurrent] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  // The first part is where the page opens, so nothing is moved until the reader presses a button.
  const hasMoved = useRef(false);

  useEffect(() => {
    if (!hasMoved.current || bar.current === null) {
      return;
    }
    bar.current.focus({ preventScroll: true });
    bar.current.scrollIntoView({ block: "start" });
  }, [current]);

  const show = (index: number) => {
    hasMoved.current = true;
    setCurrent(index);
  };

  const step = steps[current];
  const following = current + 1 < count ? steps[current + 1] : undefined;

  return (
    <div className={styles.pager}>
      <div ref={bar} tabIndex={-1} className={styles.progress}>
        <div className={styles.progressBars} aria-hidden="true">
          {steps.slice(0, count).map((entry, index) => (
            <span key={entry.id} className={index <= current ? `${styles.progressBar} ${styles.progressBarOn ?? ""}` : styles.progressBar} />
          ))}
        </div>
        {step !== undefined && <p className={styles.progressLabel}>{step.label}</p>}
      </div>

      {pages.slice(0, count).map((page, index) => (
        <div key={steps[index]?.id ?? index} hidden={index !== current}>
          {page}
        </div>
      ))}

      {(following !== undefined || current > 0) && (
        <div className={styles.pagerNav}>
          {following !== undefined && (
            <button type="button" className={`${styles.primaryButton} ${styles.pagerNext ?? ""}`} onClick={() => show(current + 1)}>
              Next: {following.name}
            </button>
          )}
          {current > 0 && (
            <button type="button" className={styles.textButton} onClick={() => show(current - 1)}>
              Previous part
            </button>
          )}
        </div>
      )}
    </div>
  );
}
