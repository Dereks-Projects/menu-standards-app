/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/course/[lesson]/page.tsx
 *
 * One lesson of an outlet's program, at
 * /admin/{group}/{outlet}/course/{lesson}, under the Lessons tab of the
 * Program screen (decision 109). The lesson itself is laid out
 * by src/components/formats/LessonView.tsx: a written piece with practice
 * between its parts, then a check and the lesson's quiz.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. This page only reads. A lesson that is
 * not in the program gets the standard "not found" page.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LessonView } from "@/components/formats/LessonView";
import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { IdSchema, type Track } from "@/lib/schemas/common";
import { loadProgram, openOutlet } from "@/lib/tenants/open-outlet";

export const metadata: Metadata = {
  title: "Lesson",
};

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food lesson",
  beverage: "Beverage lesson",
};

type LessonPageProps = {
  params: Promise<{ group: string; outlet: string; lesson: string }>;
};

export default async function LessonPage({ params }: LessonPageProps) {
  const { lesson: lessonId } = await params;
  const isValidLesson = IdSchema.safeParse(lessonId).success;
  const outlet = await openOutlet(params, isValidLesson ? `/course/${lessonId}` : "");
  if (!isValidLesson) {
    notFound();
  }

  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Lesson" state={loaded.state} />;
  }
  const { program } = loaded;

  // Lessons follow one another within a track.
  const lesson = program.lessons.find((entry) => entry.lessonId === lessonId);
  if (lesson === undefined) {
    notFound();
  }
  const inTrack = program.lessons.filter((entry) => entry.track === lesson.track);
  const following = inTrack[inTrack.indexOf(lesson) + 1];
  const quiz = program.quizzes.find((entry) => entry.quizId === lesson.quizId);

  return (
    <ProgramFrame outlet={outlet} current="lessons" title={lesson.title} detail={TRACK_LABELS[lesson.track]}>
      <LessonView
        lesson={lesson}
        quiz={quiz?.questions ?? []}
        next={following === undefined ? null : { href: `${outlet.outletPath}/course/${following.lessonId}`, title: following.title }}
        homePath={`${outlet.outletPath}/lessons`}
      />
    </ProgramFrame>
  );
}
