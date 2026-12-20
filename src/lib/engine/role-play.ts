/*
 * Location: menu-standards-app/src/lib/engine/role-play.ts
 *
 * Role play: a guest asks a question, the server answers, and the answer
 * is scored pass or retry. One format, three exchanges at most
 * (decision 97).
 *
 * Each scenario practices one lesson, and is built only from what that
 * lesson already teaches: its sentences, its items, and their prices. So a
 * scenario never asks about something nobody was taught, and its model
 * answer rests on writing that was already checked.
 *
 * This file does everything that needs no AI:
 * 1. Decides how many scenarios each lesson gets: one for every five items
 *    on a track, from 2 to 12 (decision 68), shared out by lesson size. A
 *    real build passes the numbers the manager approved on the plan, so
 *    the program holds what the plan promised.
 * 2. Writes the brief the role play writer works from
 *    (write-role-play.ts).
 * 3. Judges what comes back, one scenario at a time (ask-list.ts).
 *
 * What a scenario must be: about real items in its lesson, with no price
 * the lesson does not give (a guest may name a budget, and the server may
 * say it back), no allergen or diet claim, and no address.
 * Those stop a scenario. Short sentences and a short answer are the
 * target, and missing them is a style miss that never costs a scenario
 * (decision 95).
 *
 * A guest asking about an allergy is the one question a server must never
 * answer from a training card, so no scenario is written about allergies
 * or diets (decision 11). The check stops any that slips through.
 *
 * Lesson text began as menu text, which is untrusted input. Nothing here
 * runs or obeys it. The brief hands it to the writer as data, under
 * instructions that say so (build-roleplay.md).
 *
 * Like the rest of the engine, this file never touches storage.
 */

import { z } from "zod";

import type { Judged } from "@/lib/engine/ask-list";
import { hash32 } from "@/lib/engine/menu-facts";
import { countedSentences, nameFinder, numbersIn, plainProblems, pricesIn, tidy } from "@/lib/engine/plain";
import type { Track } from "@/lib/schemas/common";
import {
  GUEST_QUESTION_MAX,
  type Lesson,
  lessonRows,
  MODEL_ANSWER_MAX,
  ROLE_PLAY_MAX,
  type RolePlayScenario,
  RolePlayScenarioSchema,
  RUBRIC_POINTS_MAX,
} from "@/lib/schemas/program";

/* Settings */

/** One scenario for every this many items on a track (decision 68). */
const ITEMS_FOR_ONE_SCENARIO = 5;

/** The fewest and the most scenarios on one track (decision 68). */
const TRACK_SCENARIOS_MIN = 2;
const TRACK_SCENARIOS_MAX = 12;

/** The most items one scenario is about. A guest asks about one thing, or compares two or three. */
const SCENARIO_ITEMS_MAX = 3;

/** What the writer aims for. Each is a style rule. */
const GUEST_SENTENCES_TARGET = 2;
const ANSWER_SENTENCES_TARGET = 4;
const RUBRIC_POINTS_TARGET = 4;

/** The longest one point of a rubric, as program.ts holds it. */
const RUBRIC_POINT_MAX = 120;

const TRACKS: readonly Track[] = ["food", "beverage"];

/* How many scenarios each lesson gets */

/** How many scenarios a track gets when no plan says: one for every five items, from 2 to 12, the plan's own rule (plan.ts). */
function scenariosFor(items: number): number {
  const fewest = Math.min(items, TRACK_SCENARIOS_MIN);
  return Math.min(Math.max(Math.ceil(items / ITEMS_FOR_ONE_SCENARIO), fewest), TRACK_SCENARIOS_MAX);
}

/**
 * The number of scenarios to write for each lesson, by lesson identifier.
 * A track gets the number the approved plan gives it ("targets"), or, with
 * no plan, one for every five items it teaches, from 2 to 12. Every lesson
 * gets one when there are enough to go around, and the rest go to the
 * lessons with the most items.
 */
export function scenarioShares(lessons: readonly Lesson[], targets: Readonly<Partial<Record<Track, number>>> = {}): Map<string, number> {
  const shares = new Map<string, number>();
  let room = ROLE_PLAY_MAX;
  for (const track of TRACKS) {
    const onTrack = lessons.filter((lesson) => lesson.track === track).map((lesson) => ({ lesson, items: lessonRows(lesson).length }));
    const items = onTrack.reduce((sum, entry) => sum + entry.items, 0);
    if (items === 0) {
      continue;
    }
    const wanted = Math.min(Math.max(Math.trunc(targets[track] ?? scenariosFor(items)), 0), TRACK_SCENARIOS_MAX);
    let left = Math.min(wanted, room);
    room -= left;

    onTrack.forEach((entry) => shares.set(entry.lesson.lessonId, 0));
    const give = (lessonId: string) => {
      shares.set(lessonId, (shares.get(lessonId) ?? 0) + 1);
      left -= 1;
    };
    // One each while they last, in the order taught. Then the rest, to whichever lesson has the most items for each scenario it holds.
    for (const entry of onTrack) {
      if (left > 0) {
        give(entry.lesson.lessonId);
      }
    }
    while (left > 0) {
      const next = [...onTrack].sort(
        (a, b) => b.items / ((shares.get(b.lesson.lessonId) ?? 0) + 1) - a.items / ((shares.get(a.lesson.lessonId) ?? 0) + 1),
      )[0];
      if (next === undefined) {
        break;
      }
      give(next.lesson.lessonId);
    }
  }
  return shares;
}

/* The brief the role play writer works from */

/** Everything the role play writer is given for one lesson. Items are numbered so the answer can point at them. */
export function rolePlayBrief(lesson: Lesson, count: number): string {
  const lines = [`LESSON: ${lesson.title}`, "", "WHAT THE LESSON TEACHES:", ...lesson.startHere];
  for (const part of lesson.parts) {
    lines.push("", part.heading, ...part.paragraphs);
  }

  lines.push("", "ITEMS IN THIS LESSON:");
  lessonRows(lesson).forEach((row, index) => {
    lines.push("", `[${index + 1}] ${row.name}`);
    lines.push(`    What it is: ${row.plainLine}`);
    lines.push(`    Price: ${row.price}`);
    if (row.printed.description.length > 0) {
      lines.push(`    The menu prints: "${row.printed.description}"`);
    }
    if (row.consumerAdvisory) {
      lines.push("    The menu marks it with the star (*): raw or undercooked");
    }
  });

  lines.push("", `SCENARIOS TO WRITE: ${count}`);
  return lines.join("\n");
}

/** What the role play writer returns. Limits are enforced in code, since strict mode cannot carry them. */
export const RolePlayWritingSchema = z.object({
  scenarios: z.array(
    z.object({
      scenario: z.number(),
      items: z.array(z.number()),
      guest: z.string(),
      answer: z.string(),
      mustSay: z.array(z.string()),
    }),
  ),
});

export type RolePlayWriting = z.infer<typeof RolePlayWritingSchema>;

/** A finished scenario, with where it sits among its lesson's scenarios. */
export type PlacedScenario = { readonly scenario: RolePlayScenario; readonly order: number };

/** Every price the lesson gives: on its rows, and in its sentences. */
function lessonPrices(lesson: Lesson): Set<number> {
  const prices = new Set<number>();
  for (const row of lessonRows(lesson)) {
    [row.price, row.printed.price].flatMap(numbersIn).forEach((value) => prices.add(value));
  }
  const sentences = [...lesson.startHere, ...lesson.parts.flatMap((part) => part.paragraphs)];
  sentences.flatMap(pricesIn).flatMap(numbersIn).forEach((value) => prices.add(value));
  return prices;
}

/** Judges the scenarios the writer returned for one lesson, one scenario at a time. */
export function judgeScenarios(lesson: Lesson, answer: RolePlayWriting): Judged<PlacedScenario>[] {
  const rows = lessonRows(lesson);
  const taught = lessonPrices(lesson);
  const names = nameFinder(rows.map((row) => row.name));

  return answer.scenarios.map((entry) => {
    const where = `Scenario ${entry.scenario}`;
    const stops: string[] = [];
    const styles: string[] = [];
    // A guest may name any amount, such as a budget, and the server may say it back. Every other price must be one the lesson gives.
    const spoken = pricesIn(entry.guest).flatMap(numbersIn);
    const rules = { allowedPrices: new Set([...taught, ...spoken]), names };
    const plain = (text: string, what: string) => {
      for (const problem of plainProblems(text, `${where}, ${what}`, rules)) {
        (problem.kind === "stop" ? stops : styles).push(problem.text);
      }
    };

    const items = [...new Set(entry.items)];
    if (items.length === 0) {
      stops.push(`${where} names no item. Give the number of each item it is about.`);
    }
    for (const number of items) {
      if (!Number.isInteger(number) || number < 1 || number > rows.length) {
        stops.push(`${where} names item ${number}, which is not in the brief.`);
      }
    }
    if (items.length > SCENARIO_ITEMS_MAX) {
      styles.push(`${where} is about ${items.length} items. Keep a scenario to ${SCENARIO_ITEMS_MAX} at most.`);
    }

    const guest = tidy(entry.guest);
    plain(guest, "the guest's question");
    if (guest.length > GUEST_QUESTION_MAX) {
      stops.push(`${where}, the guest's question is ${guest.length} characters. Keep it to ${GUEST_SENTENCES_TARGET} short sentences.`);
    } else if (countedSentences(guest, rules.names).length > GUEST_SENTENCES_TARGET) {
      styles.push(`${where}, the guest's question has more than ${GUEST_SENTENCES_TARGET} sentences. Keep it to ${GUEST_SENTENCES_TARGET}.`);
    }

    const model = tidy(entry.answer);
    plain(model, "the answer");
    if (model.length > MODEL_ANSWER_MAX) {
      stops.push(`${where}, the answer is ${model.length} characters. Keep it to ${ANSWER_SENTENCES_TARGET} short sentences.`);
    } else if (countedSentences(model, rules.names).length > ANSWER_SENTENCES_TARGET) {
      styles.push(`${where}, the answer has more than ${ANSWER_SENTENCES_TARGET} sentences. Keep it to ${ANSWER_SENTENCES_TARGET}.`);
    }

    const points = entry.mustSay.map(tidy).filter((point) => point.length > 0);
    if (points.length === 0) {
      stops.push(`${where} has nothing under mustSay. List what a passing answer must contain.`);
    }
    points.forEach((point, index) => {
      plain(point, `mustSay ${index + 1}`);
      if (point.length > RUBRIC_POINT_MAX) {
        stops.push(`${where}, mustSay ${index + 1} is ${point.length} characters. Keep each point to a few words.`);
      }
    });
    if (points.length > RUBRIC_POINTS_TARGET) {
      styles.push(`${where} has ${points.length} points under mustSay. Keep it to ${RUBRIC_POINTS_TARGET} at most.`);
    }
    if (stops.length > 0) {
      return { number: entry.scenario, value: null, stops, styles };
    }

    const about = items.slice(0, SCENARIO_ITEMS_MAX).flatMap((number) => rows[number - 1] ?? []);
    const scenario = RolePlayScenarioSchema.safeParse({
      scenarioId: `scene-${hash32(`${lesson.lessonId}|${entry.scenario}`).toString(36)}`,
      track: lesson.track,
      lessonId: lesson.lessonId,
      guestQuestion: guest,
      modelAnswer: model,
      rubric: points.slice(0, RUBRIC_POINTS_MAX),
      maxExchanges: 3,
      sources: about.map((row) => ({ kind: "menu_item" as const, id: row.itemId, menuId: row.menuId })),
    });
    if (!scenario.success) {
      const reason = scenario.error.issues[0]?.message ?? "it does not fit a scenario";
      return { number: entry.scenario, value: null, stops: [`${where}: ${reason}.`], styles };
    }
    return { number: entry.scenario, value: { scenario: scenario.data, order: entry.scenario }, stops, styles };
  });
}
