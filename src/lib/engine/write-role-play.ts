/*
 * Location: menu-standards-app/src/lib/engine/write-role-play.ts
 *
 * Builds a program's role play scenarios (decision 97). Code decides how
 * many each lesson gets and writes the brief from the lesson itself
 * (role-play.ts). The AI writes the scenarios for one lesson at a time,
 * and code judges each one (ask-list.ts).
 *
 * One bad scenario never costs the others. A scenario with a problem of
 * truth or safety is left out, with the reason. A style miss stays with
 * its scenario as a note.
 *
 * This file calls the AI, so it runs on the server only. It never touches
 * storage: the caller decides where the scenarios go.
 */

import { loadPrompt } from "@/lib/ai/prompts";
import { askForList, inTurn } from "@/lib/engine/ask-list";
import { judgeScenarios, rolePlayBrief, RolePlayWritingSchema, scenarioShares } from "@/lib/engine/role-play";
import type { AiUsage, Track } from "@/lib/schemas/common";
import type { Lesson, RolePlayScenario } from "@/lib/schemas/program";

/** Lessons sent to the writer at the same time. Kept low so one build cannot flood the OpenAI account. */
const LESSONS_AT_ONCE = 3;

export type WriteRolePlayInput = {
  /** The program's lessons. Each scenario practices one of them. */
  readonly lessons: readonly Lesson[];
  /** How many scenarios each track gets, from the approved plan. Left out, the plan's own rule is used (role-play.ts). */
  readonly targets?: Readonly<Partial<Record<Track, number>>>;
  /** Told what is happening, one plain line at a time. */
  readonly onProgress?: (message: string) => void;
};

/** A scenario that was kept with style misses in it (decision 95). */
export type ScenarioNotes = { readonly scenarioId: string; readonly lesson: string; readonly notes: readonly string[] };

export type WriteRolePlayResult = {
  /** Every scenario, in the order the lessons are taught. */
  readonly rolePlay: readonly RolePlayScenario[];
  /** How many scenarios were asked for in all. */
  readonly asked: number;
  /** Scenarios that were not kept, and why, in words for the person running the build. */
  readonly leftOut: readonly string[];
  readonly styleNotes: readonly ScenarioNotes[];
  /** Why any lesson's scenarios were sent back to the writer: the problems found in the first attempt. */
  readonly sentBack: readonly string[];
  /** How many requests the writer was sent, and how many of them brought back no answer at all, as when OpenAI cannot be reached. */
  readonly requests: number;
  readonly unanswered: number;
  readonly usage: readonly AiUsage[];
};

export async function writeRolePlay(input: WriteRolePlayInput): Promise<WriteRolePlayResult> {
  const progress = input.onProgress ?? (() => undefined);
  const shares = scenarioShares(input.lessons, input.targets);
  const jobs = input.lessons.map((lesson) => ({ lesson, count: shares.get(lesson.lessonId) ?? 0 })).filter((job) => job.count > 0);
  const asked = jobs.reduce((sum, job) => sum + job.count, 0);
  progress(`Role play: ${asked} scenarios to write, for ${jobs.length} lessons`);

  const rolePlay: RolePlayScenario[] = [];
  const leftOut: string[] = [];
  const styleNotes: ScenarioNotes[] = [];
  const sentBack: string[] = [];
  const usage: AiUsage[] = [];
  let unanswered = 0;

  if (jobs.length > 0) {
    const instructions = await loadPrompt("build-roleplay");
    let finished = 0;
    const written = await inTurn(jobs, LESSONS_AT_ONCE, async (job) => {
      const result = await askForList({
        step: "builder",
        instructions,
        brief: rolePlayBrief(job.lesson, job.count),
        answerShape: RolePlayWritingSchema,
        answerName: "role_play_writing",
        count: job.count,
        judge: (answer) => judgeScenarios(job.lesson, answer),
      });
      finished += 1;
      progress(`Role play: ${finished} of ${jobs.length} lessons done`);
      return result;
    });
    written.forEach((result, index) => {
      const title = jobs[index]?.lesson.title ?? "";
      usage.push(...result.usage);
      sentBack.push(...result.sentBack);
      unanswered += result.answered ? 0 : 1;
      for (const piece of [...result.kept].sort((a, b) => a.value.order - b.value.order)) {
        rolePlay.push(piece.value.scenario);
        if (piece.notes.length > 0) {
          styleNotes.push({ scenarioId: piece.value.scenario.scenarioId, lesson: title, notes: piece.notes });
        }
      }
      for (const piece of result.leftOut) {
        leftOut.push(`${title}, scenario ${piece.number}: ${piece.reasons.join(" ")}`);
      }
    });
  }

  return { rolePlay, asked, leftOut, styleNotes, sentBack, requests: jobs.length, unanswered, usage };
}
