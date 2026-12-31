/*
 * Location: menu-standards-app/src/components/reader/ReaderFrame.tsx
 *
 * The frame every secret link page sits in (decisions 107 and 113): the
 * tabs across the top, then the page. An employee's link (/learn) and a
 * manager's link (/share) use the same frame, so they look and move the
 * same way.
 *
 * These pages are read on a phone first:
 * - The tabs are one line, each the same width, right under the site's
 *   header. They never wrap onto a second line, so their words are short.
 * - On a phone the page runs edge to edge. On a wide screen it becomes a
 *   card in the middle.
 *
 * The tabs:
 * - An employee: Start, Lessons, Cards, Role play, Exam. "Start" is always
 *   the first tab and never goes away (decision 85).
 * - A manager: Overview, Cards, Role play, Exam. The overview lists every
 *   lesson, so it has no separate Lessons tab.
 *
 * Two shapes of page:
 * - ReaderShell: the tabs and nothing else. An employee's welcome draws
 *   its own page under them (ReaderPages.tsx).
 * - ReaderFrame: the tabs, then a small label, the page's title, and the
 *   page itself on a white panel. Every other page uses it.
 *
 * Brand (decisions 37 and 86): the site's header and footer still say
 * Menu Standards on every link page. The property's name appears here
 * only as content: the program is titled as its edition, such as
 * "Bourbon Steak Edition".
 *
 * The frame holds nothing but ways around the link's own pages. It has no
 * way back to an admin screen, because a visitor has none.
 *
 * It also holds the message shown in place of a page when a link does not
 * open. A wrong code, a canceled link, and an expired one get the same
 * words, so a guess teaches nothing.
 *
 * A tab is fetched only when it is tapped, never ahead of time, so an
 * open page asks nothing of the server until someone moves.
 *
 * No hooks and no browser code, so it renders on the server.
 */

import Link from "next/link";
import type { ReactNode } from "react";

import type { ClosedLink, OpenLink } from "@/lib/links/open-link";

import programStyles from "@/components/program/Program.module.css";

import styles from "./Reader.module.css";

/** The tabs a link can show. Each screen says which one it sits under. */
export type ReaderTab = "home" | "lessons" | "flashcards" | "role-play" | "exam";

type TabEntry = { readonly tab: ReaderTab; readonly label: string; readonly path: string };

/**
 * Each path is added to the link's own address, and matches a folder under
 * src/app/learn/[token]/ or src/app/share/[token]/. The words are short so
 * five fit on one line on a phone (decision 113).
 */
const TABS: Readonly<Record<OpenLink["audience"], readonly TabEntry[]>> = {
  student: [
    { tab: "home", label: "Start", path: "" },
    { tab: "lessons", label: "Lessons", path: "/lessons" },
    { tab: "flashcards", label: "Cards", path: "/flashcards" },
    { tab: "role-play", label: "Role play", path: "/role-play" },
    { tab: "exam", label: "Exam", path: "/exam" },
  ],
  manager: [
    { tab: "home", label: "Overview", path: "" },
    { tab: "flashcards", label: "Cards", path: "/flashcards" },
    { tab: "role-play", label: "Role play", path: "/role-play" },
    { tab: "exam", label: "Exam", path: "/exam" },
  ],
};

/** Where a link lists its lessons: an employee's Lessons tab, or a manager's overview. */
export function lessonsPath(link: OpenLink): string {
  return link.audience === "student" ? `${link.base}/lessons` : link.base;
}

/** The tab a lesson sits under: the one that lists the lessons. */
export function lessonsTab(link: OpenLink): ReaderTab {
  return link.audience === "student" ? "lessons" : "home";
}

type ReaderShellProps = {
  readonly link: OpenLink;
  /** The tab this screen sits under. */
  readonly current: ReaderTab;
  readonly children: ReactNode;
};

/** The tabs, then whatever the page draws under them. */
export function ReaderShell({ link, current, children }: ReaderShellProps) {
  return (
    <div className={styles.reader}>
      <nav aria-label="Training" className={styles.tabsBar}>
        <ul className={styles.tabs}>
          {TABS[link.audience].map(({ tab, label, path }) => (
            <li key={tab} className={styles.tabItem}>
              <Link href={`${link.base}${path}`} prefetch={false} className={styles.tab} aria-current={tab === current ? "page" : undefined}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}

type ReaderFrameProps = ReaderShellProps & {
  readonly title: string;
  /** The small label over the title. The program's edition unless the screen gives another. */
  readonly eyebrow?: string;
  /** A line under the title, such as the outlet and its group. */
  readonly detail?: string | null;
};

export function ReaderFrame({ link, current, title, eyebrow, detail = null, children }: ReaderFrameProps) {
  return (
    <ReaderShell link={link} current={current}>
      <section className={styles.panel}>
        <p className={programStyles.eyebrow}>{eyebrow ?? link.edition}</p>
        <h1 className={programStyles.title}>{title}</h1>
        {detail !== null && <p className={programStyles.place}>{detail}</p>}
        {children}
      </section>
    </ReaderShell>
  );
}

const CLOSED_WORDS: Readonly<Record<ClosedLink["state"], { readonly title: string; readonly lead: string }>> = {
  inactive: { title: "This link is not active", lead: "Ask the person who sent it for a new one." },
  updating: { title: "This program is being updated", lead: "Please check back soon." },
  failed: { title: "This page could not be loaded", lead: "Refresh the page to try again." },
};

/** Shown in place of a page when a link does not open. It names no property and offers no way in. */
export function ReaderClosed({ state }: { readonly state: ClosedLink["state"] }) {
  const words = CLOSED_WORDS[state];
  return (
    <section className={programStyles.page}>
      <div className={programStyles.card}>
        <h1 className={programStyles.title}>{words.title}</h1>
        <p className={programStyles.lead}>{words.lead}</p>
      </div>
    </section>
  );
}
