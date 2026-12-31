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
 * The part that is showing is kept in the page's address, after the "#":
 * "#part-2", or "#check" for the last screen. So:
 * - refreshing the page stays on the same part,
 * - the browser's Back, and the back swipe on a phone, go to the part
 *   before, and no longer leave the lesson,
 * - an address with no part, or one this lesson does not have, opens the
 *   first part.
 * The address is the only place it is kept. Nothing is recorded or sent
 * anywhere: a browser never sends what follows the "#" to a server
 * (decision 88). An answer tapped in a practice tool is not in the
 * address, so a refresh still clears those.
 *
 * Moving to another part brings the bar to the top of the screen and puts
 * the keyboard and a screen reader on it, so the new part is read from
 * its start. Opening or refreshing the page moves nothing.
 *
 * A browser file: it reads and sets the page's address.
 */

"use client";

import { Children, type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";

import styles from "./Formats.module.css";

/** One part of the lesson, as the bar, the Next button, and the address name it. */
export type LessonStep = {
  readonly id: string;
  /** What the bar says while this part is showing: "Part 1 of 3". */
  readonly label: string;
  /** What the Next button that leads here says after "Next:". */
  readonly name: string;
  /** What follows the "#" in the address while this part is showing: "part-2". Letters, numbers, and hyphens. */
  readonly anchor: string;
};

type LessonPagerProps = {
  /** One for each child, in the same order. */
  readonly steps: readonly LessonStep[];
  readonly children: ReactNode;
};

/** Tells React when the part of the address after the "#" changes. */
function watchAddress(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function addressNow(): string {
  return window.location.hash;
}

/** The server never sees what follows the "#", so it always draws the first part. */
function addressOnServer(): string {
  return "";
}

export function LessonPager({ steps, children }: LessonPagerProps) {
  const pages = Children.toArray(children);
  const count = Math.min(pages.length, steps.length);
  const address = useSyncExternalStore(watchAddress, addressNow, addressOnServer);
  const named = steps.findIndex((entry) => `#${entry.anchor}` === address);
  const current = named >= 0 && named < count ? named : 0;

  const bar = useRef<HTMLDivElement>(null);

  // When the part changes, by a button or by the browser's Back, bring the bar to the top and put the focus on it.
  // Every change of part is a change of address, so this listens for that and nothing else.
  // Opening or refreshing the page changes no address, so it moves nothing.
  useEffect(() => {
    const anchors = new Set(steps.map((entry) => `#${entry.anchor}`));
    let frame = 0;
    const toTop = () => {
      const now = window.location.hash;
      if (now !== "" && !anchors.has(now)) {
        return;
      }
      // Wait one frame, so the part being moved to is on the screen first.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        bar.current?.focus({ preventScroll: true });
        bar.current?.scrollIntoView({ block: "start" });
      });
    };
    window.addEventListener("hashchange", toTop);
    return () => {
      window.removeEventListener("hashchange", toTop);
      cancelAnimationFrame(frame);
    };
  }, [steps]);

  /** Shows another part by naming it in the address. The browser records the step, so its Back button returns here. */
  const show = (index: number) => {
    const target = steps[index];
    if (target !== undefined) {
      window.location.hash = target.anchor;
    }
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
