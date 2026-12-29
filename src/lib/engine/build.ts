/*
 * Location: menu-standards-app/src/lib/engine/build.ts
 *
 * The build: turns an approved plan into one program. Nothing is built
 * until a plan is approved (product rule), so every function here starts
 * from one.
 *
 * A build is too long for one request. Six menus take about nine minutes,
 * and a program may hold twelve. So it runs in steps, and the build route
 * (src/app/api/build/route.ts) saves each step before the next starts:
 * 1. Lessons and quizzes, one menu at a time, in teaching order
 *    (write-lessons.ts).
 * 2. Flashcards (write-flashcards.ts) and role play (write-role-play.ts),
 *    both written from the finished lessons.
 * 3. The checker (check.ts and run-check.ts, decision 104): a separate AI
 *    step on its own model reads what the writers wrote, one menu's
 *    lessons and role play at a time, then the flashcards and the
 *    synopsis. It runs only after code has confirmed the program fits its
 *    own rules (decision 12), so nothing is spent checking a program that
 *    could not be saved.
 * 4. The finish: exams built by code (exam.ts), everything put together as
 *    one program with the checker's report, checked against the program's
 *    own rules (src/lib/schemas/program.ts), and stamped as a new version
 *    (versions.ts).
 *
 * What the plan decides, and this file carries into every step:
 * - which menus are taught: the plan's included menus, and no others,
 * - the house words: the manager's answers, and the words the manager
 *   left out (decision 83),
 * - how many role play scenarios and exam questions each track gets, and
 *   the exam's pass mark (decision 68).
 *
 * A step is saved only when every request it sent got an answer. When
 * OpenAI could not be reached for any part of a step, the step fails with
 * BuildStepError and nothing is saved, so it can be run again. When every
 * request was answered and some pieces were stopped or left out, the step
 * stands, and each piece is reported with its reason. One bad lesson, card,
 * or scenario never costs the others.
 *
 * A finished program carries the checker's report. It is saved as "ready"
 * when the checker left no blocker, and as "flags_open" when it left one,
 * so a program with a blocker can never count as ready to share
 * (decisions 99 and 104). A review note stops nothing. Code decides which
 * is which (KIND_RULES in check.ts), and a part the checker could not read
 * is a blocker, so nothing passes unread.
 *
 * Like the rest of the engine, this file never touches storage. It is
 * given the plan, the menus, and the saved steps, and it returns what to
 * save.
 */

import { STEP_SETTINGS } from "@/lib/ai/models";
import { flagLine, flashcardSheets, gatherFlags, lessonSheet, openBlockers, openReviews, synopsisSheet } from "@/lib/engine/check";
import { buildExams } from "@/lib/engine/exam";
import { gatherMaterial, type HouseWord, houseWordsOf } from "@/lib/engine/lessons";
import { type CheckResult, checkSheets, type SheetKeeper } from "@/lib/engine/run-check";
import { nextVersion } from "@/lib/engine/versions";
import { writeFlashcards } from "@/lib/engine/write-flashcards";
import { writeLessons } from "@/lib/engine/write-lessons";
import { writeRolePlay } from "@/lib/engine/write-role-play";
import {
  type BuildMenu,
  type BuildRecord,
  type BuildReport,
  BuildReportSchema,
  clipLine,
  REPORT_LINES_MAX,
  reportList,
} from "@/lib/schemas/build-record";
import { type CheckStep, type FlashcardsStep, type LessonsStep, type RolePlayStep, STEP_LINES_MAX } from "@/lib/schemas/build-steps";
import { type AiUsage, SCHEMA_VERSION, type Track } from "@/lib/schemas/common";
import { itemCount, type Menu, type MenuType } from "@/lib/schemas/menu";
import { includedMenus, type Plan, repeatedMenuFile } from "@/lib/schemas/plan";
import { type CheckReport, type Lesson, lessonRows, type Program, PROGRAM_USAGE_MAX, ProgramSchema } from "@/lib/schemas/program";

/* Errors */

/** A build that cannot start or finish as asked, in words for the screen. Nothing was spent on it. */
export class BuildRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildRuleError";
  }
}

/**
 * A step that could not be completed, because OpenAI could not be reached
 * for part of it. Nothing is saved, so running the step again is safe. It
 * carries the cost of every request that was sent, so no cost is lost.
 */
export class BuildStepError extends Error {
  readonly usage: readonly AiUsage[];

  constructor(message: string, usage: readonly AiUsage[] = []) {
    super(message);
    this.name = "BuildStepError";
    this.usage = usage;
  }
}

/* Setting up */

/** The order menus are taught in: food first, then wine, then the bar. */
const MENU_TYPE_ORDER: readonly MenuType[] = ["food", "specials", "bar", "by_the_glass", "wine_list", "cocktail", "non_alcoholic", "other"];

const TRACKS: readonly Track[] = ["food", "beverage"];

/** How many of something each track gets, as the approved plan says. */
export type TrackTargets = Readonly<Partial<Record<Track, number>>>;

/** Everything the plan decides for a build, worked out once and used by every step. */
export type BuildSetup = {
  readonly plan: Plan;
  /** The plan's menus, in the order they are taught. */
  readonly menus: readonly Menu[];
  /** Every house word on those menus, with the manager's answer when the plan holds one. */
  readonly houseWords: readonly HouseWord[];
  /** House words the manager chose to leave out of the program, as printed. */
  readonly managerLeftOut: readonly string[];
  readonly rolePlayTargets: TrackTargets;
  readonly examTargets: TrackTargets;
};

/**
 * A word in matching form: lowercase, accents removed, punctuation to
 * single spaces. The same rule the plan uses to list each house word once
 * (forMatching in plan.ts), so a word here finds its answer there.
 */
function wordKey(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .slice(0, 120);
}

/** Food first, then wine, then the bar. Menus of one type go by file name. */
function inTeachingOrder(menus: readonly Menu[]): Menu[] {
  return [...menus].sort(
    (a, b) =>
      MENU_TYPE_ORDER.indexOf(a.menuType) - MENU_TYPE_ORDER.indexOf(b.menuType) ||
      a.sourceFile.fileName.localeCompare(b.sourceFile.fileName) ||
      a.menuId.localeCompare(b.menuId),
  );
}

/** The house words on the menus, each with the manager's answer from the plan. A word the plan left out has no answer. */
function houseWordsFor(plan: Plan, menus: readonly Menu[]): HouseWord[] {
  const byPlace = new Map(plan.houseTerms.map((term) => [`${term.menuId}|${term.termId}`, term]));
  const byKey = new Map(plan.houseTerms.map((term) => [term.termKey, term]));
  return houseWordsOf(menus).map((word) => {
    const term = byPlace.get(`${word.menuId}|${word.termId}`) ?? byKey.get(wordKey(word.text));
    if (term === undefined) {
      // Not on the plan: the reader's own record stands.
      return word;
    }
    return { ...word, answer: term.status === "answered" && term.answer.length > 0 ? term.answer : null };
  });
}

function targetsFrom(plan: Plan, pick: (track: Plan["tracks"][number]) => number): TrackTargets {
  const targets: Partial<Record<Track, number>> = {};
  for (const track of plan.tracks) {
    targets[track.track] = pick(track);
  }
  return targets;
}

/**
 * Checks that a build may run, and works out what the plan decides for it.
 * "menus" is every menu read the caller found for the plan's included
 * menus. Throws BuildRuleError, in words for the screen, when the plan is
 * not approved or a menu it names is missing.
 */
export function setUpBuild(plan: Plan, menus: readonly Menu[]): BuildSetup {
  if (plan.status !== "approved") {
    throw new BuildRuleError("This plan is not approved yet. Approve the plan, then build.");
  }
  const wanted = includedMenus(plan);
  const repeated = repeatedMenuFile(wanted);
  if (repeated !== null) {
    throw new BuildRuleError(`This plan uses two reads of ${repeated.fileName}. Start a new plan that keeps one.`);
  }
  const found = new Map<string, Menu>();
  for (const menu of menus) {
    if (menu.groupSlug !== plan.groupSlug || menu.outletSlug !== plan.outletSlug) {
      throw new BuildRuleError("A menu belongs to another outlet.");
    }
    found.set(menu.menuId, menu);
  }
  const chosen: Menu[] = [];
  for (const entry of wanted) {
    const menu = found.get(entry.menuId);
    if (menu === undefined) {
      throw new BuildRuleError(`The read of ${entry.fileName} this plan was made from could not be found. Start a new plan.`);
    }
    chosen.push(menu);
  }

  const ordered = inTeachingOrder(chosen);
  return {
    plan,
    menus: ordered,
    houseWords: houseWordsFor(plan, ordered),
    managerLeftOut: plan.houseTerms.filter((term) => term.status === "left_out").map((term) => term.text),
    rolePlayTargets: targetsFrom(plan, (track) => track.rolePlay),
    examTargets: targetsFrom(plan, (track) => track.examQuestions),
  };
}

/** The menus a build teaches, in order, as its record lists them. */
export function buildMenus(setup: BuildSetup): BuildMenu[] {
  return setup.menus.map((menu) => ({
    menuId: menu.menuId,
    menuType: menu.menuType,
    fileName: menu.sourceFile.fileName,
    items: itemCount(menu),
  }));
}

/* The steps */

/** Every identifier the saved lessons already use, so the next menu's lessons never repeat one. */
export function idsTaken(steps: readonly Pick<LessonsStep, "lessons" | "quizzes">[]): string[] {
  return steps.flatMap((step) => [
    ...step.lessons.flatMap((lesson) => [lesson.lessonId, ...lesson.parts.map((part) => part.partId)]),
    ...step.quizzes.map((quiz) => quiz.quizId),
  ]);
}

/** Every lesson the saved steps hold, in teaching order. */
export function lessonsOf(steps: readonly Pick<LessonsStep, "lessons">[]): Lesson[] {
  return steps.flatMap((step) => step.lessons);
}

/**
 * Writes the lessons and quizzes for one menu. "takenIds" is every
 * identifier the earlier menus' lessons use (idsTaken).
 */
export async function writeMenuLessons(
  setup: BuildSetup,
  menuId: string,
  takenIds: readonly string[],
): Promise<Omit<LessonsStep, "seconds">> {
  const menu = setup.menus.find((entry) => entry.menuId === menuId);
  if (menu === undefined) {
    throw new BuildRuleError("That menu is not part of this build.");
  }
  const fileName = menu.sourceFile.fileName;
  const result = await writeLessons({ menus: [menu], houseWords: setup.houseWords, takenIds });
  const report = result.menus[0];
  const failures = report?.failures ?? [];

  // OpenAI was not reached for part of this menu. Saving now would leave a lesson out for no good reason, so the step is run again.
  const unreached = failures.find((failure) => failure.unreached);
  if (unreached !== undefined) {
    throw new BuildStepError(`The lessons for ${fileName} could not all be written. ${unreached.reason}`, result.usage);
  }

  const titles = new Map(result.lessons.map((lesson) => [lesson.lessonId, lesson.title]));
  const leftOut = (report?.leftOut ?? []).map((reason) => clipLine(`${fileName}: ${reason}`));
  const toolsLeftOut = report?.toolsLeftOut ?? 0;
  if (toolsLeftOut > 0) {
    const tools = toolsLeftOut === 1 ? "1 practice tool was" : `${toolsLeftOut} practice tools were`;
    leftOut.push(clipLine(`${fileName}: ${tools} left out, with no room in a lesson.`));
  }
  return {
    menuId,
    lessons: result.lessons,
    quizzes: result.quizzes,
    stopped: failures.map((failure) =>
      clipLine(`${fileName}${failure.sections.length > 0 ? `, ${failure.sections.join(", ")}` : ""}: ${failure.reason}`),
    ),
    leftOut,
    styleNotes: (report?.styleNotes ?? []).flatMap((entry) =>
      entry.notes.map((note) => clipLine(`Lesson "${titles.get(entry.lessonId) ?? entry.lessonId}": ${note}`)),
    ),
    usage: result.usage,
  };
}

/** Writes the program's flashcards from its finished lessons. */
export async function writeProgramFlashcards(setup: BuildSetup, lessons: readonly Lesson[]): Promise<Omit<FlashcardsStep, "seconds">> {
  const result = await writeFlashcards({ menus: setup.menus, lessons, houseWords: setup.houseWords });
  if (result.unanswered > 0) {
    throw new BuildStepError("The flashcards could not all be written: the writer could not be reached.", result.usage);
  }
  return {
    flashcards: [...result.flashcards],
    waiting: result.waiting.map((entry) => ({
      word: clipLine(entry.word).slice(0, 120),
      question: entry.question === null || entry.question.trim().length === 0 ? null : clipLine(entry.question).slice(0, 300),
    })),
    leftOut: result.leftOut.map(clipLine),
    styleNotes: result.styleNotes.flatMap((entry) => entry.notes.map((note) => clipLine(`Flashcard "${entry.word}": ${note}`))),
    usage: [...result.usage],
  };
}

/** Writes the program's role play scenarios from its finished lessons, as many as the plan approved. */
export async function writeProgramRolePlay(setup: BuildSetup, lessons: readonly Lesson[]): Promise<Omit<RolePlayStep, "seconds">> {
  const result = await writeRolePlay({ lessons, targets: setup.rolePlayTargets });
  if (result.unanswered > 0) {
    throw new BuildStepError("The role play could not all be written: the writer could not be reached.", result.usage);
  }
  return {
    rolePlay: [...result.rolePlay],
    leftOut: result.leftOut.map((reason) => clipLine(`Role play, ${reason}`)),
    styleNotes: result.styleNotes.flatMap((entry) => entry.notes.map((note) => clipLine(`Role play for "${entry.lesson}": ${note}`))),
    usage: [...result.usage],
  };
}

/* Putting a program together */

/** What the builders made for one build, before the checker reads it. */
export type BuiltParts = {
  readonly setup: BuildSetup;
  readonly record: BuildRecord;
  /** One saved step for each menu on the record, in the record's order. */
  readonly lessons: readonly LessonsStep[];
  readonly flashcards: FlashcardsStep;
  readonly rolePlay: RolePlayStep;
};

/** The total of a list of costs, in US dollars. */
function costOf(usage: readonly AiUsage[]): number {
  return usage.reduce((total, entry) => total + entry.costUsd, 0);
}

type Assembled = {
  readonly program: Program;
  readonly lessons: readonly Lesson[];
  /** Exams that could not be built, each with its reason. */
  readonly examsLeftOut: readonly string[];
  readonly version: number;
};

/**
 * Puts the saved steps together as one program and checks it against every
 * rule in program.ts. The exams are built here, by code. "checked" is the
 * checker's report and the usage of its requests, or null for a program the
 * checker has not read. Throws BuildRuleError when there is nothing to
 * save or the program does not fit its shape.
 */
function assemble(
  parts: BuiltParts,
  checked: { readonly report: CheckReport; readonly usage: readonly AiUsage[] } | null,
  previous: Program | null,
  now: Date,
): Assembled {
  const { setup, record } = parts;
  const { plan } = setup;

  const expected = record.menus.map((menu) => menu.menuId);
  const given = parts.lessons.map((step) => step.menuId);
  if (expected.length !== given.length || expected.some((menuId, index) => menuId !== given[index])) {
    throw new BuildRuleError("The lessons are not all written yet.");
  }
  if (previous !== null && previous.programId !== record.programId) {
    throw new BuildRuleError("This build belongs to another program.");
  }

  const lessons = lessonsOf(parts.lessons);
  if (lessons.length === 0) {
    throw new BuildRuleError("No lesson could be written from these menus, so there is no program to save.");
  }
  const quizzes = parts.lessons.flatMap((step) => step.quizzes);
  const questions = setup.menus.flatMap((menu) => gatherMaterial(menu).questions);
  const exams = buildExams(lessons, questions, plan.examPassThreshold, setup.examTargets);

  // The whole cost of the program: reading each menu, writing the plan, this build's writing, then its check.
  const usage = [
    ...setup.menus.flatMap((menu) => menu.usage),
    ...plan.usage,
    ...parts.lessons.flatMap((step) => step.usage),
    ...parts.flashcards.usage,
    ...parts.rolePlay.usage,
    ...(checked?.usage ?? []),
  ];
  if (usage.length > PROGRAM_USAGE_MAX) {
    throw new BuildRuleError(`This build made more AI requests than one program records (${PROGRAM_USAGE_MAX}).`);
  }

  const stamp = nextVersion(previous, "engine", `Built from plan version ${plan.version}.`, now);
  const taughtTracks = new Set(lessons.map((lesson) => lesson.track));
  const parsed = ProgramSchema.safeParse({
    programId: record.programId,
    schemaVersion: SCHEMA_VERSION,
    groupSlug: plan.groupSlug,
    outletSlug: plan.outletSlug,
    menuIds: setup.menus.map((menu) => menu.menuId),
    // A blocker the checker left open keeps the program from counting as ready (decision 99).
    status: checked === null ? "unchecked" : openBlockers(checked.report.flags).length > 0 ? "flags_open" : "ready",
    synopsis: plan.synopsis,
    tracks: TRACKS.filter((track) => taughtTracks.has(track)),
    lessons,
    flashcards: parts.flashcards.flashcards,
    rolePlay: parts.rolePlay.rolePlay,
    quizzes,
    exams: exams.exams,
    serviceNotes: [],
    checkReport: checked?.report ?? null,
    versions: stamp.versions,
    usage,
    createdAt: stamp.createdAt,
    updatedAt: now.toISOString(),
    note: "",
  });
  if (!parsed.success) {
    const first = parsed.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(" ");
    throw new BuildRuleError(clipLine(`The program does not fit together, so it was not saved. ${first}`));
  }
  return { program: parsed.data, lessons, examsLeftOut: exams.leftOut, version: stamp.version };
}

/* The checker's steps (decision 104) */

/**
 * Confirms that what the builders made fits together as one program,
 * before the checker is paid to read any of it: every card, question, and
 * scenario points at a real menu item a lesson teaches (decision 12).
 * Throws BuildRuleError, in words for the screen, when it does not.
 */
function confirmFits(parts: BuiltParts): void {
  assemble(parts, null, null, new Date(parts.record.startedAt));
}

/** Turns what the checker returned for a set of sheets into a step to save. Fails the step when a sheet could not be reached. */
function checkStepFrom(menuId: string | null, result: CheckResult): Omit<CheckStep, "seconds"> {
  const unreached = result.outcomes.find((outcome) => outcome.state === "unreached");
  if (unreached !== undefined) {
    throw new BuildStepError(`The checker could not be reached for ${unreached.sheet.title}. ${unreached.why ?? ""}`.trim(), result.usage);
  }
  const read = result.outcomes.filter((outcome) => outcome.state === "read").map((outcome) => outcome.sheet.holds);
  const total = (pick: (holds: (typeof read)[number]) => number) => read.reduce((sum, holds) => sum + pick(holds), 0);
  const flags = result.outcomes.flatMap((outcome) => outcome.flags);
  return {
    menuId,
    flags: [...flags.filter((flag) => flag.severity === "blocker"), ...flags.filter((flag) => flag.severity !== "blocker")].slice(0, STEP_LINES_MAX),
    read: { lessons: total((holds) => holds.lessons), flashcards: total((holds) => holds.flashcards), rolePlay: total((holds) => holds.rolePlay) },
    unread: result.outcomes
      .filter((outcome) => outcome.state === "unread")
      .map((outcome) => clipLine(`${outcome.sheet.title}: ${outcome.why ?? "The checker could not read it."}`)),
    usage: [...result.usage],
  };
}

/**
 * The checker reads one menu's lessons, each with the role play that
 * practices it. "keeper" holds the sheets already answered in an earlier
 * try of this step, so none is paid for twice.
 */
export async function checkMenuLessons(parts: BuiltParts, menuId: string, keeper?: SheetKeeper): Promise<Omit<CheckStep, "seconds">> {
  const menu = parts.setup.menus.find((entry) => entry.menuId === menuId);
  const step = parts.lessons.find((entry) => entry.menuId === menuId);
  if (menu === undefined || step === undefined) {
    throw new BuildRuleError("That menu is not part of this build.");
  }
  confirmFits(parts);
  const sheets = step.lessons.map((lesson) => lessonSheet(menu, lesson, parts.rolePlay.rolePlay, parts.setup.houseWords));
  return checkStepFrom(menuId, await checkSheets(sheets, keeper));
}

/** The checker reads the flashcards an AI wrote, and the synopsis. */
export async function checkProgramCards(parts: BuiltParts, keeper?: SheetKeeper): Promise<Omit<CheckStep, "seconds">> {
  confirmFits(parts);
  const lessons = lessonsOf(parts.lessons);
  const sheets = [
    ...flashcardSheets(parts.flashcards.flashcards, lessons),
    synopsisSheet(parts.record.programId, parts.setup.plan.synopsis, parts.setup.menus),
  ];
  return checkStepFrom(null, await checkSheets(sheets, keeper));
}

/* The finish */

export type FinishInput = BuiltParts & {
  /** The checker's saved steps: one for each menu on the record, in the record's order, then the one for the flashcards and the synopsis. */
  readonly checks: readonly CheckStep[];
  /** The program's newest saved version, or null for a first build. */
  readonly previous: Program | null;
  readonly now: Date;
};

export type FinishedBuild = {
  readonly program: Program;
  readonly report: BuildReport;
};

/**
 * Puts the saved steps together as one program, with the checker's
 * report, and writes the build's report. The program is checked against
 * every rule in program.ts before it is returned, so a program that breaks
 * one is never saved. Throws BuildRuleError when there is nothing to save,
 * the checker has not read every part, or the program does not fit its
 * shape.
 */
export function finishBuild(input: FinishInput): FinishedBuild {
  const { setup, record, previous, now } = input;
  const { plan } = setup;

  const expectedChecks: (string | null)[] = [...record.menus.map((menu) => menu.menuId), null];
  if (input.checks.length !== expectedChecks.length || expectedChecks.some((menuId, index) => input.checks[index]?.menuId !== menuId)) {
    throw new BuildRuleError("The checker has not read the whole program yet.");
  }

  const checkUsage = input.checks.flatMap((step) => step.usage);
  const gathered = gatherFlags(input.checks.map((step) => step.flags));
  const checkerModel = checkUsage.find((entry) => entry.step === "checker")?.model ?? STEP_SETTINGS.checker.model;
  const checkReport: CheckReport = { ranAt: now.toISOString(), model: checkerModel, flags: gathered.flags };

  const { program, lessons, examsLeftOut, version } = assemble(input, { report: checkReport, usage: checkUsage }, previous, now);

  const buildUsage = [...input.lessons.flatMap((step) => step.usage), ...input.flashcards.usage, ...input.rolePlay.usage, ...checkUsage];

  // A house word the manager left out is not "waiting": the manager has decided.
  const decided = new Set(setup.managerLeftOut.map(wordKey));
  const waiting = input.flashcards.waiting.filter((entry) => !decided.has(wordKey(entry.word)));

  const content = { lessons, flashcards: program.flashcards, rolePlay: program.rolePlay };
  const readTotal = (pick: (read: CheckStep["read"]) => number) => input.checks.reduce((total, step) => total + pick(step.read), 0);
  const tooMany =
    gathered.dropped > 0 ? [`The checker raised ${gathered.dropped} more review notes than one program records. They were left out.`] : [];

  const report = BuildReportSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    buildId: record.buildId,
    groupSlug: record.groupSlug,
    outletSlug: record.outletSlug,
    programId: program.programId,
    programVersion: version,
    planVersion: plan.version,
    startedAt: record.startedAt,
    finishedAt: now.toISOString(),
    workSeconds: [...input.lessons, input.flashcards, input.rolePlay, ...input.checks].reduce((total, step) => total + step.seconds, 0),
    counts: {
      menus: setup.menus.length,
      items: lessons.reduce((total, lesson) => total + lessonRows(lesson).length, 0),
      lessons: program.lessons.length,
      quizzes: program.quizzes.length,
      flashcards: program.flashcards.length,
      rolePlay: program.rolePlay.length,
      exams: program.exams.map((exam) => ({ track: exam.track, questions: exam.questions.length, passThreshold: exam.passThreshold })),
    },
    costUsd: costOf(buildUsage),
    requests: buildUsage.length,
    stopped: reportList(input.lessons.flatMap((step) => step.stopped)),
    leftOut: reportList([
      ...input.lessons.flatMap((step) => step.leftOut),
      ...input.flashcards.leftOut,
      ...input.rolePlay.leftOut,
      ...examsLeftOut,
      ...tooMany,
    ]),
    waiting: waiting.slice(0, REPORT_LINES_MAX),
    managerLeftOut: reportList(setup.managerLeftOut),
    styleNotes: reportList([...input.lessons.flatMap((step) => step.styleNotes), ...input.flashcards.styleNotes, ...input.rolePlay.styleNotes]),
    checker: {
      model: checkerModel,
      lessons: readTotal((read) => read.lessons),
      flashcards: readTotal((read) => read.flashcards),
      rolePlay: readTotal((read) => read.rolePlay),
      blockers: reportList(openBlockers(gathered.flags).map((flag) => flagLine(content, flag))),
      reviews: reportList(openReviews(gathered.flags).map((flag) => flagLine(content, flag))),
      unread: reportList(input.checks.flatMap((step) => step.unread)),
      costUsd: costOf(checkUsage),
      requests: checkUsage.length,
      seconds: input.checks.reduce((total, step) => total + step.seconds, 0),
    },
  });

  return { program, report };
}
