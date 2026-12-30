/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/role-play/page.tsx
 *
 * The Role play tab of the Program screen (decision 109), at
 * /admin/{group}/{outlet}/role-play: the scenarios a link shows the team.
 * The list itself is src/components/formats/RolePlayList.tsx.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. This page only reads. Scenarios are
 * grouped under the lesson each one practices, in the order the lessons
 * are taught.
 */

import type { Metadata } from "next";

import { RolePlayList, type ScenarioGroup } from "@/components/formats/RolePlayList";
import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Role play",
};

export default async function RolePlayPage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "/role-play");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Role play" state={loaded.state} />;
  }
  const { program } = loaded;

  const groups: ScenarioGroup[] = program.lessons.flatMap((lesson) => {
    const scenarios = program.rolePlay.filter((scenario) => scenario.lessonId === lesson.lessonId);
    return scenarios.length === 0
      ? []
      : [
          {
            lessonId: lesson.lessonId,
            lessonTitle: lesson.title,
            scenarios: scenarios.map((scenario) => ({
              scenarioId: scenario.scenarioId,
              guestQuestion: scenario.guestQuestion,
              modelAnswer: scenario.modelAnswer,
              rubric: scenario.rubric,
            })),
          },
        ];
  });

  return (
    <ProgramFrame outlet={outlet} current="role-play" title="Role play">
      <p className={styles.lead}>A guest asks a question. Say your answer out loud, then open a good answer and compare.</p>
      {groups.length === 0 ? <p className={styles.lead}>This program has no role play.</p> : <RolePlayList groups={groups} />}
    </ProgramFrame>
  );
}
