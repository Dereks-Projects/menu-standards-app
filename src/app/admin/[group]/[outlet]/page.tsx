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
 * What the checker found is listed under the synopsis (decision 104):
 * blockers first, then review notes, each with where it is, the exact
 * words, and why. Flags are shown, not cleared. A program with a blocker
 * stays that way until it is built again. A flag's words were written from
 * an uploaded menu, so they are only ever shown as text.
 *
 * Only the Admin sees these screens in version 1 (decision 88). The
 * read-only links for managers and staff come later, and nothing is shared
 * while a blocker is open.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { flagPlace, isUnreadFlag, openBlockers, openReviews } from "@/lib/engine/check";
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
  const statusClass = isSettled ? styles.chipDone : program.status === "flags_open" ? styles.chipBlocked : styles.chipWaiting;

  const checked = program.checkReport;
  const blockers = checked === null ? [] : openBlockers(checked.flags);
  const reviews = checked === null ? [] : openReviews(checked.flags);
  const notes = plural(reviews.length, "review note", "review notes");
  const checkerLead =
    blockers.length > 0
      ? `${plural(blockers.length, "blocker", "blockers")} and ${notes}. No link to this program can be shared while a blocker is open. Flags cannot be cleared on screen yet. Build again to write a new version, and the checker reads that one.`
      : reviews.length > 0
        ? `Nothing blocks sharing. ${notes} to look at. A review note stops nothing.`
        : "The checker read this program and found nothing to flag.";

  const tiles = [
    { href: `${outlet.outletPath}/flashcards`, name: "Flashcards", detail: plural(program.flashcards.length, "card", "cards") },
    { href: `${outlet.outletPath}/role-play`, name: "Role play", detail: plural(program.rolePlay.length, "scenario", "scenarios") },
    { href: `${outlet.outletPath}/exam`, name: "Exam", detail: plural(examQuestions, "question", "questions") },
  ];

  return (
    <ProgramFrame outlet={outlet} title="Program">
      <p className={styles.status}>
        <span className={styles.chip}>Version {currentVersion(program)}</span>
        <span className={`${styles.chip} ${statusClass ?? ""}`}>{STATUS_LABELS[program.status]}</span>
      </p>
      <p className={styles.synopsis}>{program.synopsis}</p>

      {checked !== null && (
        <section className={styles.checker} aria-labelledby="checker-title">
          <h2 id="checker-title" className={styles.trackTitle}>
            Checker
          </h2>
          <p className={styles.checkerLead}>{checkerLead}</p>
          {blockers.length + reviews.length > 0 && (
            <ul className={styles.flags}>
              {[...blockers, ...reviews].map((flag) => {
                const place = flagPlace(program, flag);
                const isBlocker = flag.severity === "blocker";
                return (
                  <li key={flag.flagId} className={`${styles.flag} ${isBlocker ? styles.flagBlocker : ""}`}>
                    <p className={styles.flagTop}>
                      <span className={`${styles.chip} ${(isBlocker ? styles.chipBlocked : styles.chipWaiting) ?? ""}`}>
                        {isBlocker ? "Blocker" : "Review"}
                      </span>
                      {place.page === null ? (
                        <span className={styles.flagPlace}>{place.label}</span>
                      ) : (
                        <Link href={`${outlet.outletPath}/${place.page}`} className={styles.flagPlace}>
                          {place.label}
                        </Link>
                      )}
                    </p>
                    {!isUnreadFlag(flag) && <p className={styles.flagWords}>&ldquo;{flag.flaggedText}&rdquo;</p>}
                    <p className={styles.flagReason}>{flag.reason}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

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
