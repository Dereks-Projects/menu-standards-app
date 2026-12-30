/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/exam/page.tsx
 *
 * The Exam tab of the Program screen (decision 109), at
 * /admin/{group}/{outlet}/exam: the exams a link shows the team, one for
 * each track. The screen itself is src/components/formats/ExamView.tsx.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. This page only reads. The answers travel
 * to the browser with the questions and are checked there, and nothing is
 * recorded (decision 88). That suits a practice gate with one viewer. An
 * exam whose result is kept would be checked on the server instead.
 */

import type { Metadata } from "next";

import { asked } from "@/components/formats/asked";
import { ExamView, type ShownExam } from "@/components/formats/ExamView";
import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Exam",
};

export default async function ExamPage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "/exam");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Exam" state={loaded.state} />;
  }
  const exams: ShownExam[] = loaded.program.exams.map((exam) => ({
    track: exam.track,
    passThreshold: exam.passThreshold,
    questions: asked(exam.questions),
  }));

  return (
    <ProgramFrame outlet={outlet} current="exam" title="Exam">
      <p className={styles.lead}>The exam is a gate. It draws on every lesson of a track, and says passed or not passed yet.</p>
      <ExamView exams={exams} />
    </ProgramFrame>
  );
}
