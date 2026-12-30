/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/lessons/page.tsx
 *
 * The Lessons tab of the Program screen for one outlet, at
 * /admin/{group}/{outlet}/lessons (decision 109): every lesson of the
 * program, by track, in the order it is taught. Each opens the lesson
 * itself, at course/[lesson]/page.tsx, drawn by the same piece a link
 * uses (src/components/formats/LessonView.tsx).
 *
 * Under each title is what the lesson holds, as a manager's link shows
 * it: its menu items, its practice tools, and its quiz. Code counts them.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. This page only reads.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import type { Track } from "@/lib/schemas/common";
import { lessonRows } from "@/lib/schemas/program";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";
import { plural } from "@/lib/tenants/standing";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Lessons",
};

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food",
  beverage: "Beverage",
};

export default async function ProgramLessonsPage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "/lessons");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Lessons" state={loaded.state} />;
  }
  const { program } = loaded;

  return (
    <ProgramFrame outlet={outlet} current="lessons" title="Lessons">
      <p className={styles.lead}>Every lesson, in the order it is taught. Open one to read it the way your team does.</p>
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
