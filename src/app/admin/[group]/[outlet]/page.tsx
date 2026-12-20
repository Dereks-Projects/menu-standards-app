/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/page.tsx
 *
 * The program home for one outlet, at /admin/{group}/{outlet}. It is the
 * way into everything the build made: the lessons, by track, and the
 * flashcards, role play, and exam.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. This page only reads. It shows the
 * newest saved version of the outlet's program, with its version number
 * and where it stands with the checker.
 *
 * Only the Admin sees these screens in version 1 (decision 88). The
 * read-only links for managers and staff come after the checker, since
 * nothing is shared until its blockers are cleared.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import type { Track } from "@/lib/schemas/common";
import { currentVersion, lessonRows, type Program } from "@/lib/schemas/program";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Program",
};

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food",
  beverage: "Beverage",
};

/** Where a program stands, in words. Each pairs with a color, never color alone. */
const STATUS_LABELS: Readonly<Record<Program["status"], string>> = {
  unchecked: "Not checked yet",
  flags_open: "Flags to clear",
  ready: "Ready to share",
  shared: "Shared",
  archived: "Archived",
};

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export default async function ProgramHomePage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Program" state={loaded.state} />;
  }
  const { program } = loaded;
  const examQuestions = program.exams.reduce((total, exam) => total + exam.questions.length, 0);
  const isSettled = program.status === "ready" || program.status === "shared";

  const tiles = [
    { href: `${outlet.outletPath}/flashcards`, name: "Flashcards", detail: plural(program.flashcards.length, "card", "cards") },
    { href: `${outlet.outletPath}/role-play`, name: "Role play", detail: plural(program.rolePlay.length, "scenario", "scenarios") },
    { href: `${outlet.outletPath}/exam`, name: "Exam", detail: plural(examQuestions, "question", "questions") },
  ];

  return (
    <ProgramFrame outlet={outlet} title="Program">
      <p className={styles.status}>
        <span className={styles.chip}>Version {currentVersion(program)}</span>
        <span className={`${styles.chip} ${isSettled ? styles.chipDone : styles.chipWaiting}`}>{STATUS_LABELS[program.status]}</span>
      </p>
      <p className={styles.synopsis}>{program.synopsis}</p>

      <ul className={styles.tiles}>
        {tiles.map((tile) => (
          <li key={tile.name}>
            <Link href={tile.href} className={styles.tile}>
              <span className={styles.tileName}>{tile.name}</span>
              <span className={styles.tileDetail}>{tile.detail}</span>
            </Link>
          </li>
        ))}
      </ul>

      {program.tracks.map((track) => {
        const lessons = program.lessons.filter((lesson) => lesson.track === track);
        return (
          <section key={track} className={styles.track} aria-labelledby={`track-${track}`}>
            <h2 id={`track-${track}`} className={styles.trackTitle}>
              {TRACK_LABELS[track]} lessons
            </h2>
            <ol className={styles.lessons}>
              {lessons.map((lesson, index) => {
                const tools = lesson.parts.filter((part) => part.tool !== null).length;
                return (
                  <li key={lesson.lessonId}>
                    <Link href={`${outlet.outletPath}/course/${lesson.lessonId}`} className={styles.lesson}>
                      <span className={styles.lessonNumber}>{index + 1}</span>
                      <span className={styles.lessonText}>
                        <span className={styles.lessonTitle}>{lesson.title}</span>
                        <span className={styles.lessonFacts}>
                          {plural(lessonRows(lesson).length, "menu item", "menu items")}, {plural(tools, "practice tool", "practice tools")}, and a quiz
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </ProgramFrame>
  );
}
