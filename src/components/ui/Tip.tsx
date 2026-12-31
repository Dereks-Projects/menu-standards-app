/*
 * Location: menu-standards-app/src/components/ui/Tip.tsx
 *
 * A tooltip for the Admin's screens (decision 113): rest the pointer on a
 * step or a tab, or reach it with the Tab key, and a small dark box under
 * it says what it is for in one or two short sentences.
 *
 * How it is used. The tooltip sits beside its link, inside one wrapper:
 *
 *   <li className={withTip(styles.stepItem)}>
 *     <Link href="..." aria-describedby="tip-plan">Plan</Link>
 *     <Tip id="tip-plan" title="Plan">Nothing is built until you approve it.</Tip>
 *   </li>
 *
 * - withTip marks the wrapper, so the box is placed under it.
 * - aria-describedby ties the words to the link, so a screen reader reads
 *   them after the link's name, whether or not the box is showing.
 * - The box comes after the link, never inside it, so its words are not
 *   part of the link's name.
 *
 * Rules it keeps:
 * - A tooltip never holds the only copy of anything. A phone has no
 *   pointer to rest, so the box is not shown on a touch screen or a narrow
 *   one, and every screen says what it is for in its own first sentence.
 * - It shows on keyboard focus as well as on a resting pointer.
 * - The pointer can move onto the box without it going away, and the
 *   Escape key puts it away (TipKeys.tsx). Both are asked of content that
 *   appears on hover (WCAG 2.2, 1.4.13).
 *
 * The showing and hiding is CSS alone (Tip.module.css). No hooks and no
 * browser code, so it renders on the server.
 */

import type { ReactNode } from "react";

import styles from "./Tip.module.css";

/** Marks the wrapper a tooltip is placed under. Pass the wrapper's own class, if it has one. */
export function withTip(className?: string): string {
  const host = styles.host ?? "";
  return className === undefined || className === "" ? host : `${className} ${host}`;
}

type TipProps = {
  /** Unique on the page. The link names it in aria-describedby. */
  readonly id: string;
  /** The name of the thing, in bold at the top of the box. */
  readonly title: string;
  /** "end" lines the box up with the right edge of its wrapper, for the last items in a row. */
  readonly align?: "start" | "end";
  /** One or two short sentences. Text only. */
  readonly children: ReactNode;
};

export function Tip({ id, title, align = "start", children }: TipProps) {
  return (
    <span id={id} role="tooltip" className={align === "end" ? `${styles.tip} ${styles.tipEnd ?? ""}` : styles.tip}>
      <span className={styles.box}>
        <span className={styles.title}>{title}</span>
        {children}
      </span>
    </span>
  );
}
