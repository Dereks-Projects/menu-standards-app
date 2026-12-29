/*
 * Location: menu-standards-app/src/lib/storage/program-store.ts
 *
 * Saves and reads built programs, and the records of the builds that made
 * them, for one outlet. The build route and the build screen both use
 * these, so they always see the same build and the same program. The
 * program screens read the outlet's newest program here.
 *
 * Programs and build records are customer data. They live in the private
 * store, never in the repository (decision 20), and every record is
 * checked against its schema as it is read (src/lib/storage/blob.ts), so
 * bad data stops here instead of reaching a screen.
 *
 * Layout, under the outlet's folder (see blob.ts for the rest):
 *
 *   programs/{programId}/v{n}.json          one saved version of the program
 *   builds/{buildId}/build.json             the build's record, written at the start
 *   builds/{buildId}/lessons-{menuId}.json  one menu's lessons and quizzes
 *   builds/{buildId}/flashcards.json        the flashcards
 *   builds/{buildId}/role-play.json         the role play scenarios
 *   builds/{buildId}/check-sheet-{key}.json one sheet the checker answered, kept as it came back
 *   builds/{buildId}/check-lessons-{menuId}.json  what the checker found in one menu's lessons and role play
 *   builds/{buildId}/check-cards.json       what the checker found in the flashcards and the synopsis
 *   builds/{buildId}/finish.json            the version and time the finish claimed
 *   builds/{buildId}/report.json            the build's report, written last
 *
 * Every file is written once and never overwritten. That gives two
 * guarantees:
 * - A step that was already saved is never run or paid for again. Saving
 *   it a second time returns the copy already stored (saveOnce).
 * - A program version, once saved, never changes. An edit or a new build
 *   saves the next version (src/lib/engine/versions.ts).
 *
 * The index (index-store.ts) holds one line for each program: its status
 * and its newest version. It is updated after the program file is saved,
 * so the index never points at a version that is not there.
 *
 * Server only. Browser code never imports this file.
 */

import { randomUUID } from "node:crypto";

import { list } from "@vercel/blob";
import type { z } from "zod";

import { type BuildRecord, BuildRecordSchema, type BuildReport, BuildReportSchema } from "@/lib/schemas/build-record";
import {
  type CheckSheetRecord,
  CheckSheetRecordSchema,
  type CheckStep,
  CheckStepSchema,
  type FinishClaim,
  FinishClaimSchema,
  type FlashcardsStep,
  FlashcardsStepSchema,
  type LessonsStep,
  LessonsStepSchema,
  type RolePlayStep,
  RolePlayStepSchema,
} from "@/lib/schemas/build-steps";
import { IdSchema } from "@/lib/schemas/common";
import { currentVersion, type Program, ProgramSchema } from "@/lib/schemas/program";

import { outletFolder, programVersionPathname, readJson, writeJson } from "./blob";
import { findOutlet, type ProgramEntry, type StoreIndex, updateIndex } from "./index-store";

/* Identifiers */

/** A new build's identifier. Random, so two builds never share a folder. */
export function newBuildId(): string {
  return `build-${randomUUID()}`;
}

/** A new program's identifier. An outlet keeps the same program across builds. */
export function newProgramId(): string {
  return `program-${randomUUID()}`;
}

/* Paths */

function requireId(value: string, label: string): string {
  if (!IdSchema.safeParse(value).success) {
    throw new Error(`Not a valid ${label} identifier.`);
  }
  return value;
}

/** The folder holding every build for one outlet. */
function buildsFolder(groupSlug: string, outletSlug: string): string {
  return `${outletFolder(groupSlug, outletSlug)}/builds`;
}

function buildFile(groupSlug: string, outletSlug: string, buildId: string, name: string): string {
  return `${buildsFolder(groupSlug, outletSlug)}/${requireId(buildId, "build")}/${name}.json`;
}

/** A build's address, as every function here takes it. */
export type BuildAddress = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  readonly buildId: string;
};

const BUILD_RECORD_NAME = "build";
const REPORT_NAME = "report";

/* Writing once */

/**
 * Saves a record at an address that is written once. If a copy is already
 * stored there, that copy is returned and nothing is written, so asking
 * twice gives the same answer both times. Returns the record as stored.
 */
async function saveOnce<S extends z.ZodType>(pathname: string, schema: S, data: unknown): Promise<z.output<S>> {
  const checked = schema.parse(data);
  try {
    await writeJson(pathname, checked, { kind: "create" });
    return checked;
  } catch (error) {
    // Storage refuses to write over an existing file. When that is why the save failed, the stored copy stands.
    let stored: { data: z.output<S> } | null = null;
    try {
      stored = await readJson(pathname, schema);
    } catch {
      // The save's own error is the one worth reporting.
    }
    if (stored !== null) {
      return stored.data;
    }
    throw error;
  }
}

async function readOne<S extends z.ZodType>(pathname: string, schema: S): Promise<z.output<S> | null> {
  const stored = await readJson(pathname, schema);
  return stored?.data ?? null;
}

/* Build records and steps */

export async function saveBuildRecord(record: BuildRecord): Promise<BuildRecord> {
  return saveOnce(buildFile(record.groupSlug, record.outletSlug, record.buildId, BUILD_RECORD_NAME), BuildRecordSchema, record);
}

/** A build's record, or null when there is no such build for this outlet. */
export async function readBuildRecord(at: BuildAddress): Promise<BuildRecord | null> {
  const record = await readOne(buildFile(at.groupSlug, at.outletSlug, at.buildId, BUILD_RECORD_NAME), BuildRecordSchema);
  // The address is the authority. A record that names another outlet or build is treated as missing.
  if (record === null || record.groupSlug !== at.groupSlug || record.outletSlug !== at.outletSlug || record.buildId !== at.buildId) {
    return null;
  }
  return record;
}

function lessonsFile(at: BuildAddress, menuId: string): string {
  return buildFile(at.groupSlug, at.outletSlug, at.buildId, `lessons-${requireId(menuId, "menu")}`);
}

export async function saveLessonsStep(at: BuildAddress, step: LessonsStep): Promise<LessonsStep> {
  return saveOnce(lessonsFile(at, step.menuId), LessonsStepSchema, step);
}

export async function readLessonsStep(at: BuildAddress, menuId: string): Promise<LessonsStep | null> {
  return readOne(lessonsFile(at, menuId), LessonsStepSchema);
}

export async function saveFlashcardsStep(at: BuildAddress, step: FlashcardsStep): Promise<FlashcardsStep> {
  return saveOnce(buildFile(at.groupSlug, at.outletSlug, at.buildId, "flashcards"), FlashcardsStepSchema, step);
}

export async function readFlashcardsStep(at: BuildAddress): Promise<FlashcardsStep | null> {
  return readOne(buildFile(at.groupSlug, at.outletSlug, at.buildId, "flashcards"), FlashcardsStepSchema);
}

export async function saveRolePlayStep(at: BuildAddress, step: RolePlayStep): Promise<RolePlayStep> {
  return saveOnce(buildFile(at.groupSlug, at.outletSlug, at.buildId, "role-play"), RolePlayStepSchema, step);
}

export async function readRolePlayStep(at: BuildAddress): Promise<RolePlayStep | null> {
  return readOne(buildFile(at.groupSlug, at.outletSlug, at.buildId, "role-play"), RolePlayStepSchema);
}

/* The checker's steps (decision 104) */

/** The file for one part of the check: a menu's lessons and role play, or, with no menu, the flashcards and the synopsis. */
function checkFile(at: BuildAddress, menuId: string | null): string {
  return buildFile(at.groupSlug, at.outletSlug, at.buildId, menuId === null ? "check-cards" : `check-lessons-${requireId(menuId, "menu")}`);
}

export async function saveCheckStep(at: BuildAddress, step: CheckStep): Promise<CheckStep> {
  return saveOnce(checkFile(at, step.menuId), CheckStepSchema, step);
}

export async function readCheckStep(at: BuildAddress, menuId: string | null): Promise<CheckStep | null> {
  return readOne(checkFile(at, menuId), CheckStepSchema);
}

/**
 * The file for one sheet the checker answered. The name is a short code
 * worked out from what the sheet covers, since a lesson's or a card's own
 * identifier is too long to carry a prefix. The record inside names its
 * sheet in full, and readCheckSheet goes by that.
 */
function checkSheetFile(at: BuildAddress, area: string, targetId: string): string {
  let code = 2166136261;
  for (const letter of `${area}|${targetId}`) {
    code = Math.imul(code ^ (letter.codePointAt(0) ?? 0), 16777619) >>> 0;
  }
  return buildFile(at.groupSlug, at.outletSlug, at.buildId, `check-sheet-${code.toString(16).padStart(8, "0")}`);
}

/** Keeps one answered sheet. The first answer kept for a sheet stands. */
export async function saveCheckSheet(at: BuildAddress, sheet: CheckSheetRecord): Promise<CheckSheetRecord> {
  return saveOnce(checkSheetFile(at, sheet.area, sheet.targetId), CheckSheetRecordSchema, sheet);
}

/** The kept answer for one sheet, or null when it has none. A record that names another sheet is treated as missing. */
export async function readCheckSheet(at: BuildAddress, area: string, targetId: string): Promise<CheckSheetRecord | null> {
  const record = await readOne(checkSheetFile(at, area, targetId), CheckSheetRecordSchema);
  return record !== null && record.area === area && record.targetId === targetId ? record : null;
}

/**
 * Records what a build's finish is about to save. The first claim stands:
 * running the finish again returns that claim, not a new one.
 */
export async function claimFinish(at: BuildAddress, claim: FinishClaim): Promise<FinishClaim> {
  return saveOnce(buildFile(at.groupSlug, at.outletSlug, at.buildId, "finish"), FinishClaimSchema, claim);
}

export async function saveReport(report: BuildReport): Promise<BuildReport> {
  return saveOnce(buildFile(report.groupSlug, report.outletSlug, report.buildId, REPORT_NAME), BuildReportSchema, report);
}

export async function readReport(at: BuildAddress): Promise<BuildReport | null> {
  return readOne(buildFile(at.groupSlug, at.outletSlug, at.buildId, REPORT_NAME), BuildReportSchema);
}

/* Programs */

/** One saved version of a program, or null when it does not exist. */
export async function readProgramVersion(
  groupSlug: string,
  outletSlug: string,
  programId: string,
  version: number,
): Promise<Program | null> {
  return readOne(programVersionPathname(groupSlug, outletSlug, programId, version), ProgramSchema);
}

/** How the index lists an outlet's program, or null when the outlet has none yet. */
export function findProgramEntry(index: StoreIndex, groupSlug: string, outletSlug: string): ProgramEntry | null {
  const programId = findOutlet(index, groupSlug, outletSlug)?.currentProgramId ?? null;
  if (programId === null) {
    return null;
  }
  return index.programs.find((entry) => entry.programId === programId) ?? null;
}

/** The newest saved version of an outlet's program, as the index lists it, or null when the outlet has none yet. */
export async function readCurrentProgram(index: StoreIndex, groupSlug: string, outletSlug: string): Promise<Program | null> {
  const entry = findProgramEntry(index, groupSlug, outletSlug);
  if (entry === null) {
    return null;
  }
  return readProgramVersion(groupSlug, outletSlug, entry.programId, entry.currentVersion);
}

/** Saves a program as its own version. Fails when that version already exists. */
export async function saveProgramVersion(program: Program): Promise<void> {
  const checked = ProgramSchema.parse(program);
  await writeJson(programVersionPathname(checked.groupSlug, checked.outletSlug, checked.programId, currentVersion(checked)), checked, {
    kind: "create",
  });
}

/**
 * Records a saved program in the index: its status and newest version, and
 * the outlet it belongs to. Safe to run twice. It never moves an entry back
 * to an older version.
 */
export async function recordProgram(program: Program): Promise<void> {
  const version = currentVersion(program);
  const entry: ProgramEntry = {
    programId: program.programId,
    groupSlug: program.groupSlug,
    outletSlug: program.outletSlug,
    status: program.status,
    currentVersion: version,
    createdAt: program.createdAt,
    updatedAt: program.updatedAt,
  };
  await updateIndex((index) => {
    const existing = index.programs.find((listed) => listed.programId === entry.programId);
    if (existing !== undefined && (existing.groupSlug !== entry.groupSlug || existing.outletSlug !== entry.outletSlug)) {
      throw new Error("This program is listed under another outlet.");
    }
    if (existing !== undefined && existing.currentVersion > version) {
      return index;
    }
    return {
      ...index,
      programs:
        existing === undefined
          ? [...index.programs, entry]
          : index.programs.map((listed) => (listed.programId === entry.programId ? entry : listed)),
      outlets: index.outlets.map((outlet) =>
        outlet.groupSlug === entry.groupSlug && outlet.slug === entry.outletSlug ? { ...outlet, currentProgramId: entry.programId } : outlet,
      ),
    };
  });
}

/* Finding an outlet's builds */

/** The most files one listing page returns, which is also storage's limit. */
const LIST_PAGE_SIZE = 1000;

/**
 * Stops a runaway listing. A build of two menus is about 25 files. The
 * largest program a build can make, with a kept sheet for each of 60
 * lessons, is about 110, so 20 pages is at least 180 builds for one outlet.
 */
const MAX_LIST_PAGES = 20;

const BUILD_FILE_PATTERN = /\/builds\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(build|report)\.json$/;

export type OutletBuilds = {
  /** The report of the newest build that finished, or null when none has. */
  readonly latestReport: BuildReport | null;
  /** A build that was started after the newest finished one and has not finished, or null. */
  readonly unfinished: BuildRecord | null;
};

/** The newest finished build and any unfinished build after it, for the build screen. */
export async function readOutletBuilds(groupSlug: string, outletSlug: string): Promise<OutletBuilds> {
  const prefix = `${buildsFolder(groupSlug, outletSlug)}/`;
  const started = new Map<string, number>();
  const finished = new Map<string, number>();
  let cursor: string | undefined;
  for (let page = 0; ; page += 1) {
    if (page >= MAX_LIST_PAGES) {
      throw new Error(`Storage holds more builds under ${prefix} than one listing reads; listing stopped.`);
    }
    const result = await list(cursor === undefined ? { prefix, limit: LIST_PAGE_SIZE } : { prefix, limit: LIST_PAGE_SIZE, cursor });
    for (const blob of result.blobs) {
      const match = BUILD_FILE_PATTERN.exec(blob.pathname);
      const buildId = match?.[1];
      if (buildId !== undefined) {
        (match?.[2] === REPORT_NAME ? finished : started).set(buildId, blob.uploadedAt.getTime());
      }
    }
    if (!result.hasMore || result.cursor === undefined) {
      break;
    }
    cursor = result.cursor;
  }

  const newest = (entries: Map<string, number>): [string, number] | null =>
    [...entries.entries()].reduce<[string, number] | null>((best, entry) => (best === null || entry[1] > best[1] ? entry : best), null);

  const lastFinished = newest(finished);
  const open = new Map([...started].filter(([buildId, at]) => !finished.has(buildId) && at > (lastFinished?.[1] ?? 0)));
  const lastOpen = newest(open);

  const [latestReport, unfinished] = await Promise.all([
    lastFinished === null ? null : readReport({ groupSlug, outletSlug, buildId: lastFinished[0] }),
    lastOpen === null ? null : readBuildRecord({ groupSlug, outletSlug, buildId: lastOpen[0] }),
  ]);
  return { latestReport, unfinished };
}
