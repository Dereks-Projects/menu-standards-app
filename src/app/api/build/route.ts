/*
 * Location: menu-standards-app/src/app/api/build/route.ts
 *
 * Builds an outlet's program from its approved plan. This is the Build
 * button. Nothing is built until a plan is approved (product rule).
 *
 * A build takes several minutes, longer than one request should run, so
 * the build screen asks for it one step at a time and this route saves
 * each step before answering:
 * - start: checks the plan and opens a new build. Spends nothing.
 * - resume: picks up a build that did not finish. Spends nothing.
 * - lessons: writes one menu's lessons and quizzes. Asked once for each
 *   menu, in teaching order.
 * - flashcards and role_play: written from the finished lessons.
 * - check_lessons: the checker, a separate AI step on its own model, reads
 *   one menu's lessons and the role play that practices them. Asked once
 *   for each menu (decision 104).
 * - check_cards: the checker reads the flashcards an AI wrote, and the
 *   synopsis.
 * - finish: builds the exams by code, puts the checker's report with the
 *   program, checks the whole program against its rules, and saves it as a
 *   new version. Spends nothing.
 *
 * Asking for a step that is already saved returns the saved result and
 * spends nothing, so a dropped connection or a second click never pays
 * twice, and a build that stopped can carry on where it left off. The
 * checker's steps go further: each sheet the checker answers is kept as it
 * comes back, so a check that stops partway pays only for what is left.
 *
 * Checks, in order, before anything is saved or spent:
 * 1. This browser holds a valid pass (the second lock, decision 18a). The
 *    pass is a door and a cost control, not user accounts.
 * 2. The request came from a page on this site.
 * 3. The request is JSON, small, and in the expected shape.
 * 4. The outlet exists in the index and is not archived.
 * 5. For start: the plan on screen is the latest version and is approved.
 *    For every other step: the build exists for this outlet, and the steps
 *    before it are saved.
 *
 * The checker runs only after code confirms the program fits its own rules
 * (decision 12). The program is saved with the checker's report: "ready"
 * when no blocker is open, "flags_open" when one is. A part the checker
 * could not read is a blocker, so nothing passes unread (decisions 99 and
 * 104).
 *
 * What is logged when a step fails: the kind of failure and its cost.
 * Never menu text, and never what the AI wrote.
 *
 * Answers: 200 with the build, a step's line, or the report; 400 with a
 * plain message for the screen; 401 locked; 403 another site; 404 no such
 * build; 409 out of step or out of date; 413 too large; 415 not JSON; 502
 * when OpenAI could not be reached, which is safe to try again.
 */

import { NextResponse } from "next/server";
import { z } from "zod";

import { isUnlocked, lockedResponse } from "@/lib/auth/guard";
import {
  type BuiltParts,
  buildMenus,
  BuildRuleError,
  type BuildSetup,
  BuildStepError,
  checkMenuLessons,
  checkProgramCards,
  finishBuild,
  idsTaken,
  lessonsOf,
  setUpBuild,
  writeMenuLessons,
  writeProgramFlashcards,
  writeProgramRolePlay,
} from "@/lib/engine/build";
import type { CheckSheet } from "@/lib/engine/check";
import type { SheetKeeper } from "@/lib/engine/run-check";
import type { BuildRecord } from "@/lib/schemas/build-record";
import type { CheckStep, FlashcardsStep, LessonsStep, RolePlayStep } from "@/lib/schemas/build-steps";
import { IdSchema, SCHEMA_VERSION, SlugSchema } from "@/lib/schemas/common";
import { type Menu, MenuSchema } from "@/lib/schemas/menu";
import { includedMenus, type Plan } from "@/lib/schemas/plan";
import { menuRecordPathname, readJson } from "@/lib/storage/blob";
import { findGroup, findOutlet, readIndex, type StoreIndex } from "@/lib/storage/index-store";
import { readLatestPlan, readPlanVersion } from "@/lib/storage/plan-store";
import {
  type BuildAddress,
  claimFinish,
  newBuildId,
  newProgramId,
  readBuildRecord,
  readCheckSheet,
  readCheckStep,
  readFlashcardsStep,
  readLessonsStep,
  readProgramVersion,
  readReport,
  readRolePlayStep,
  recordProgram,
  saveBuildRecord,
  saveCheckSheet,
  saveCheckStep,
  saveFlashcardsStep,
  saveLessonsStep,
  saveProgramVersion,
  saveReport,
  saveRolePlayStep,
} from "@/lib/storage/program-store";

/** One step may write or check a large menu's lessons, which takes a few minutes. 800 seconds is the most Vercel's Pro plan allows. */
export const maxDuration = 800;

const NO_STORE = { "cache-control": "no-store" } as const;

/** Every request is a few short fields. */
const MAX_BODY_CHARACTERS = 2000;

const outletFields = { groupSlug: SlugSchema, outletSlug: SlugSchema };
const buildFields = { ...outletFields, buildId: IdSchema };

const RequestSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("start"),
    ...outletFields,
    /** The plan version the screen shows. It must be the latest, and approved. */
    planVersion: z.number().int().min(1).max(10000),
  }),
  z.strictObject({ action: z.literal("resume"), ...buildFields }),
  z.strictObject({ action: z.literal("lessons"), ...buildFields, menuId: IdSchema }),
  z.strictObject({ action: z.literal("flashcards"), ...buildFields }),
  z.strictObject({ action: z.literal("role_play"), ...buildFields }),
  z.strictObject({ action: z.literal("check_lessons"), ...buildFields, menuId: IdSchema }),
  z.strictObject({ action: z.literal("check_cards"), ...buildFields }),
  z.strictObject({ action: z.literal("finish"), ...buildFields }),
]);

type BuildRequest = z.infer<typeof RequestSchema>;

/** A request this route turns down, with the status and the words for the screen. */
class Refusal extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "Refusal";
    this.status = status;
  }
}

function refuse(status: number, message: string): NextResponse {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

function reply(body: unknown): NextResponse {
  return NextResponse.json(body, { headers: NO_STORE });
}

/** True when the browser says the request came from this site (as in the plan route). */
function isFromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin === null || host === null) {
    return false;
  }
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function isJson(request: Request): boolean {
  const type = request.headers.get("content-type") ?? "";
  return type.split(";")[0]?.trim().toLowerCase() === "application/json";
}

const STALE_PLAN = "The plan changed since the page was opened. Reload the page to see the latest version.";
const OUT_OF_STEP = "This build is not ready for that step yet. Reload the page and continue the build.";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/* Loading what a step needs */

/** The reads a plan was made from. A read that is missing is left out, and setUpBuild says which. */
async function readPlanMenus(plan: Plan): Promise<Menu[]> {
  const stored = await Promise.all(
    includedMenus(plan).map((entry) => readJson(menuRecordPathname(plan.groupSlug, plan.outletSlug, entry.menuId), MenuSchema)),
  );
  return stored.flatMap((entry) => (entry === null ? [] : [entry.data]));
}

/** Everything the plan decides for a build, from the plan version the build follows. */
async function loadSetup(record: BuildRecord): Promise<BuildSetup> {
  const plan = await readPlanVersion(record.groupSlug, record.outletSlug, record.planVersion);
  if (plan === null) {
    throw new BuildRuleError("The plan this build follows could not be found. Start a new build.");
  }
  return setUpBuild(plan, await readPlanMenus(plan));
}

async function requireRecord(at: BuildAddress): Promise<BuildRecord> {
  const record = await readBuildRecord(at);
  if (record === null) {
    throw new Refusal(404, "That build was not found. Reload the page.");
  }
  return record;
}

/** Every menu's saved lessons, in teaching order. Refuses when any menu is not written yet. */
async function requireLessons(record: BuildRecord, at: BuildAddress, menus = record.menus): Promise<LessonsStep[]> {
  const steps = await Promise.all(menus.map((menu) => readLessonsStep(at, menu.menuId)));
  const saved = steps.flatMap((step) => (step === null ? [] : [step]));
  if (saved.length !== menus.length) {
    throw new Refusal(409, OUT_OF_STEP);
  }
  return saved;
}

/** Everything the builders saved for a build: every menu's lessons, the flashcards, and the role play. Refuses when any is not written yet. */
async function requireBuilt(record: BuildRecord, at: BuildAddress): Promise<BuiltParts> {
  const [lessonSteps, cards, scenarios] = await Promise.all([requireLessons(record, at), readFlashcardsStep(at), readRolePlayStep(at)]);
  if (cards === null || scenarios === null) {
    throw new Refusal(409, OUT_OF_STEP);
  }
  return { setup: await loadSetup(record), record, lessons: lessonSteps, flashcards: cards, rolePlay: scenarios };
}

/** Keeps each sheet the checker answers, in this build's folder, so a check that is run again sends only what is left. */
function sheetKeeper(at: BuildAddress): SheetKeeper {
  const place = (sheet: CheckSheet) => ({ area: sheet.unread.area, targetId: sheet.unread.targetId });
  return {
    find: async (sheet) => {
      const { area, targetId } = place(sheet);
      return readCheckSheet(at, area, targetId);
    },
    keep: async (sheet, kept) => {
      await saveCheckSheet(at, { ...place(sheet), state: kept.state, flags: [...kept.flags], why: kept.why, usage: [...kept.usage] });
    },
  };
}

/* What each step tells the screen */

function lessonsLine(step: LessonsStep): string {
  const written = `${plural(step.lessons.length, "lesson", "lessons")} written.`;
  return step.stopped.length > 0 ? `${written} ${step.stopped.length} stopped.` : written;
}

function flashcardsLine(step: FlashcardsStep): string {
  const written = `${plural(step.flashcards.length, "flashcard", "flashcards")} written.`;
  return step.leftOut.length > 0 ? `${written} ${plural(step.leftOut.length, "word", "words")} left out.` : written;
}

function rolePlayLine(step: RolePlayStep): string {
  const written = `${plural(step.rolePlay.length, "role play scenario", "role play scenarios")} written.`;
  return step.leftOut.length > 0 ? `${written} ${step.leftOut.length} left out.` : written;
}

/** What the checker found in one step, as one line: "2 blockers, 1 to review." */
function foundLine(step: CheckStep): string {
  const blockers = step.flags.filter((flag) => flag.severity === "blocker").length;
  const reviews = step.flags.length - blockers;
  const found = step.flags.length === 0 ? "Nothing flagged." : `${plural(blockers, "blocker", "blockers")}, ${reviews} to review.`;
  return step.unread.length > 0 ? `${found} ${step.unread.length} could not be read.` : found;
}

function checkLessonsLine(step: CheckStep): string {
  const scenarios = step.read.rolePlay > 0 ? ` and ${plural(step.read.rolePlay, "role play scenario", "role play scenarios")}` : "";
  return `${plural(step.read.lessons, "lesson", "lessons")}${scenarios} read. ${foundLine(step)}`;
}

function checkCardsLine(step: CheckStep): string {
  return `${plural(step.read.flashcards, "flashcard", "flashcards")} and the synopsis read. ${foundLine(step)}`;
}

/** Whole seconds since a step began. */
function secondsSince(startedAt: number): number {
  return Math.max(0, Math.round((Date.now() - startedAt) / 1000));
}

/* The steps */

async function start(body: Extract<BuildRequest, { action: "start" }>, index: StoreIndex): Promise<NextResponse> {
  const { version: latestVersion, plan } = await readLatestPlan(body.groupSlug, body.outletSlug);
  if (plan === null || latestVersion !== body.planVersion) {
    throw new Refusal(409, STALE_PLAN);
  }
  const setup = setUpBuild(plan, await readPlanMenus(plan));
  const outlet = findOutlet(index, body.groupSlug, body.outletSlug);
  const record = await saveBuildRecord({
    schemaVersion: SCHEMA_VERSION,
    buildId: newBuildId(),
    groupSlug: body.groupSlug,
    outletSlug: body.outletSlug,
    programId: outlet?.currentProgramId ?? newProgramId(),
    planVersion: plan.version,
    menus: buildMenus(setup),
    startedAt: new Date().toISOString(),
  });
  return reply({ build: record });
}

async function resume(at: BuildAddress): Promise<NextResponse> {
  const record = await requireRecord(at);
  if ((await readReport(at)) !== null) {
    throw new Refusal(409, "That build already finished. Reload the page to see it.");
  }
  // A build follows one plan. If a newer plan was saved since, this build would make the older plan's program.
  const { version: latestVersion } = await readLatestPlan(at.groupSlug, at.outletSlug);
  if (latestVersion !== record.planVersion) {
    throw new Refusal(409, "The plan changed since this build started. Start a new build.");
  }
  return reply({ build: record });
}

async function lessons(at: BuildAddress, menuId: string): Promise<NextResponse> {
  const record = await requireRecord(at);
  const position = record.menus.findIndex((menu) => menu.menuId === menuId);
  if (position < 0) {
    throw new Refusal(400, "That menu is not part of this build.");
  }
  const saved = await readLessonsStep(at, menuId);
  if (saved !== null) {
    return reply({ line: lessonsLine(saved) });
  }
  // Lessons are written in teaching order, so each menu knows the identifiers the earlier menus used.
  const earlier = await requireLessons(record, at, record.menus.slice(0, position));
  const setup = await loadSetup(record);
  const startedAt = Date.now();
  const written = await writeMenuLessons(setup, menuId, idsTaken(earlier));
  const step = await saveLessonsStep(at, { ...written, seconds: secondsSince(startedAt) });
  return reply({ line: lessonsLine(step) });
}

async function flashcards(at: BuildAddress): Promise<NextResponse> {
  const record = await requireRecord(at);
  const saved = await readFlashcardsStep(at);
  if (saved !== null) {
    return reply({ line: flashcardsLine(saved) });
  }
  const written = lessonsOf(await requireLessons(record, at));
  const setup = await loadSetup(record);
  const startedAt = Date.now();
  const cards = await writeProgramFlashcards(setup, written);
  const step = await saveFlashcardsStep(at, { ...cards, seconds: secondsSince(startedAt) });
  return reply({ line: flashcardsLine(step) });
}

async function rolePlay(at: BuildAddress): Promise<NextResponse> {
  const record = await requireRecord(at);
  const saved = await readRolePlayStep(at);
  if (saved !== null) {
    return reply({ line: rolePlayLine(saved) });
  }
  const written = lessonsOf(await requireLessons(record, at));
  const setup = await loadSetup(record);
  const startedAt = Date.now();
  const scenarios = await writeProgramRolePlay(setup, written);
  const step = await saveRolePlayStep(at, { ...scenarios, seconds: secondsSince(startedAt) });
  return reply({ line: rolePlayLine(step) });
}

async function checkLessons(at: BuildAddress, menuId: string): Promise<NextResponse> {
  const record = await requireRecord(at);
  if (!record.menus.some((menu) => menu.menuId === menuId)) {
    throw new Refusal(400, "That menu is not part of this build.");
  }
  const saved = await readCheckStep(at, menuId);
  if (saved !== null) {
    return reply({ line: checkLessonsLine(saved) });
  }
  // The checker reads a finished program: every lesson, card, and scenario is written before it starts.
  const built = await requireBuilt(record, at);
  const startedAt = Date.now();
  const checked = await checkMenuLessons(built, menuId, sheetKeeper(at));
  const step = await saveCheckStep(at, { ...checked, seconds: secondsSince(startedAt) });
  return reply({ line: checkLessonsLine(step) });
}

async function checkCards(at: BuildAddress): Promise<NextResponse> {
  const record = await requireRecord(at);
  const saved = await readCheckStep(at, null);
  if (saved !== null) {
    return reply({ line: checkCardsLine(saved) });
  }
  const built = await requireBuilt(record, at);
  const startedAt = Date.now();
  const checked = await checkProgramCards(built, sheetKeeper(at));
  const step = await saveCheckStep(at, { ...checked, seconds: secondsSince(startedAt) });
  return reply({ line: checkCardsLine(step) });
}

async function finish(at: BuildAddress, index: StoreIndex): Promise<NextResponse> {
  const record = await requireRecord(at);
  const done = await readReport(at);
  if (done !== null) {
    return reply({ report: done });
  }

  const built = await requireBuilt(record, at);
  // Nothing is saved until the checker has read every part (decision 104).
  const checkSteps = await Promise.all([...record.menus.map((menu) => readCheckStep(at, menu.menuId)), readCheckStep(at, null)]);
  const checks = checkSteps.flatMap((step) => (step === null ? [] : [step]));
  if (checks.length !== checkSteps.length) {
    throw new Refusal(409, OUT_OF_STEP);
  }

  // An outlet has one program. If another build made it first, this build's program would be a second one.
  const outlet = findOutlet(index, at.groupSlug, at.outletSlug);
  if (outlet !== null && outlet.currentProgramId !== null && outlet.currentProgramId !== record.programId) {
    throw new Refusal(409, "Another build made this outlet's program first. Start a new build.");
  }
  const listed = index.programs.find((entry) => entry.programId === record.programId);

  // The first claim stands, so a finish that is run again saves the same version with the same time.
  const claim = await claimFinish(at, { programVersion: (listed?.currentVersion ?? 0) + 1, at: new Date().toISOString() });
  const previous =
    claim.programVersion > 1 ? await readProgramVersion(at.groupSlug, at.outletSlug, record.programId, claim.programVersion - 1) : null;
  if (claim.programVersion > 1 && previous === null) {
    throw new BuildRuleError("The program's earlier version could not be found, so this build was not saved. Start a new build.");
  }

  const { program, report } = finishBuild({ ...built, checks, previous, now: new Date(claim.at) });
  if (report.programVersion !== claim.programVersion) {
    throw new Error(`The finish claimed version ${claim.programVersion} and built version ${report.programVersion}.`);
  }

  try {
    await saveProgramVersion(program);
  } catch (error) {
    // Storage refuses to write over a saved version. If the saved one is this build's own, from an earlier try, carry on.
    const stored = await readProgramVersion(at.groupSlug, at.outletSlug, program.programId, claim.programVersion).catch(() => null);
    if (stored === null) {
      throw error;
    }
    if (stored.updatedAt !== claim.at) {
      throw new Refusal(409, "Another build was saved first. Start a new build.");
    }
  }
  await recordProgram(program);
  return reply({ report: await saveReport(report) });
}

/* The route */

export async function POST(request: Request): Promise<NextResponse> {
  if (!(await isUnlocked())) {
    return lockedResponse();
  }
  if (!isFromThisSite(request)) {
    return refuse(403, "This request did not come from this site.");
  }
  if (!isJson(request)) {
    return refuse(415, "Send the request as JSON.");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_CHARACTERS) {
    return refuse(413, "The request is too large.");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return refuse(400, "The request could not be read.");
  }
  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) {
    return refuse(400, "The request is not in the expected shape.");
  }
  const body = parsed.data;

  try {
    const index = await readIndex();
    const group = findGroup(index, body.groupSlug);
    const outlet = findOutlet(index, body.groupSlug, body.outletSlug);
    if (group === null || outlet === null || group.archivedAt !== null || outlet.archivedAt !== null) {
      return refuse(400, "That outlet does not exist.");
    }

    switch (body.action) {
      case "start":
        return await start(body, index);
      case "resume":
        return await resume(body);
      case "lessons":
        return await lessons(body, body.menuId);
      case "flashcards":
        return await flashcards(body);
      case "role_play":
        return await rolePlay(body);
      case "check_lessons":
        return await checkLessons(body, body.menuId);
      case "check_cards":
        return await checkCards(body);
      case "finish":
        return await finish(body, index);
    }
  } catch (error) {
    if (error instanceof Refusal) {
      return refuse(error.status, error.message);
    }
    if (error instanceof BuildRuleError) {
      return refuse(400, error.message);
    }
    if (error instanceof BuildStepError) {
      const costUsd = error.usage.reduce((total, entry) => total + entry.costUsd, 0);
      console.error("A build step could not reach the AI.", { action: body.action, requests: error.usage.length, costUsd });
      const isCheck = body.action === "check_lessons" || body.action === "check_cards";
      const kept = isCheck ? "What the checker already read is kept." : "Nothing was saved for this step.";
      return refuse(502, `${error.message} ${kept} Try again.`);
    }
    console.error("A build step failed unexpectedly.", { action: body.action }, error);
    return refuse(500, "The build stopped at this step. Nothing was lost. Try again.");
  }
}
