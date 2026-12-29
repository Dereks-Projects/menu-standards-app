/*
 * Location: menu-standards-app/src/lib/engine/flags.ts
 *
 * Settling the checker's flags (decisions 105 and 106). The checker flags
 * what it cannot stand behind (check.ts). A person then settles each flag,
 * in one of two ways, and this file works out what the program looks like
 * after that.
 *
 * Clearing: the chef, the manager, or the Admin says the flagged words
 * are right, and the flag closes. The words stand as written.
 *
 * Fixing: the words are wrong, so one of the three gives the right ones.
 * The new words take the place of the whole piece the flag sits on: the
 * paragraph, the card's line, the flashcard's back, or one side of a role
 * play. Every flag on that piece closes as fixed, because the words they
 * were raised on are gone.
 *
 * What is held here, on the server, and never trusted to the screen:
 * - In version 1 only the Admin settles a flag (decision 88). Each closed
 *   flag records whose word closed it, and when.
 * - Three kinds of flag cannot be cleared by anyone: an allergen or diet
 *   claim, text that reads like a planted instruction, and a sheet the
 *   checker never read (canConfirm in check.ts). The first two can be
 *   fixed. The third has no words to fix and needs a new build.
 * - Fixed words are the house's own, like a manager's answers to house
 *   words, so the checker does not read them. Code still refuses an
 *   allergen or diet claim, a web address, an email address, and a phone
 *   number, and holds each place to its length (plain.ts and program.ts).
 * - A fix lands only where the flag's place names exactly one piece
 *   (flagPiece in check.ts). When it cannot be told for certain, the fix
 *   is refused.
 * - A cleared flag can be opened again. A fixed flag cannot, because the
 *   old words are no longer in the program. Its words can be fixed again.
 * - A request names flags by their identifiers, and every one is looked up
 *   in the saved program before anything changes. One bad change refuses
 *   the whole request, so a program is never half changed.
 *
 * Every save is a new version (decision 5). All the changes in one request
 * are saved together as one version, and nothing saved before is touched.
 * The program's status follows its flags: with no open blocker it is
 * ready, and with one it is not.
 *
 * Practice tools, quizzes, and exams are built by code from the menu's own
 * facts (decision 74), so a fix to a sentence never changes them. One
 * thing does follow a fix: a flashcard whose back is a menu item's own
 * plain line (basis "lesson") is that line, so it changes with it.
 *
 * Like the rest of the engine, this file calls no AI and touches no
 * storage. The route (src/app/api/program/flags/route.ts) reads and saves.
 */

import { z } from "zod";

import { canConfirm, flagPiece, isUnreadFlag, openBlockers, pieceKey, type PieceSlot, REPORT_FLAGS_MAX, RUBRIC_JOIN } from "@/lib/engine/check";
import { claimsAllergenOrDiet, givesAddressOrPhone, tidy } from "@/lib/engine/plain";
import { nextVersion } from "@/lib/engine/versions";
import { IdSchema } from "@/lib/schemas/common";
import {
  CARD_BACK_MAX,
  type CheckFlag,
  type EditStamp,
  type FlagClearedBy,
  FlagClearedBySchema,
  GUEST_QUESTION_MAX,
  LESSON_PARAGRAPH_MAX,
  LESSON_TITLE_MAX,
  MODEL_ANSWER_MAX,
  type Program,
  ProgramSchema,
  ROW_PLAIN_LINE_MAX,
  ROW_SAY_IT_MAX,
  ROW_WORDS_TO_KNOW_MAX,
  RUBRIC_POINTS_MAX,
} from "@/lib/schemas/program";

/** The most changes one request carries: one for every flag a report can hold. */
export const FLAG_CHANGES_MAX = REPORT_FLAGS_MAX;

/** The longest words any fix can carry: a paragraph is the longest place. Each place has its own limit (fixLimit). */
export const FIX_TEXT_MAX = LESSON_PARAGRAPH_MAX;

/** The longest synopsis, as the plan holds it (MAX_SYNOPSIS_LENGTH in plan.ts and the synopsis in program.ts). */
const SYNOPSIS_MAX = 800;

/** The longest single point of a role play rubric (RolePlayScenarioSchema in program.ts). */
const RUBRIC_POINT_MAX = 120;

/** One change to one flag: clear it on someone's word, open it again, or replace the words it sits on. */
export const FlagChangeSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("clear"), flagId: IdSchema, by: FlagClearedBySchema }),
  z.strictObject({ action: z.literal("reopen"), flagId: IdSchema }),
  z.strictObject({ action: z.literal("fix"), flagId: IdSchema, by: FlagClearedBySchema, text: z.string().min(1).max(FIX_TEXT_MAX * 2) }),
]);

export const FlagChangesSchema = z.array(FlagChangeSchema).min(1).max(FLAG_CHANGES_MAX);

export type FlagChange = z.infer<typeof FlagChangeSchema>;

/** A change the rules refuse. Its message is written for the person at the screen. */
export class FlagRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FlagRuleError";
  }
}

export type FlagChangeResult = {
  /** The program as its next version, checked against every rule in program.ts. */
  readonly program: Program;
  readonly cleared: number;
  readonly reopened: number;
  /** How many pieces of writing were replaced. One fix can close several flags. */
  readonly fixed: number;
};

/** What the version stamp says about this save: "Flags: 2 cleared, 1 fixed." */
function stampNote(cleared: number, reopened: number, fixed: number): string {
  const parts = [cleared > 0 ? `${cleared} cleared` : "", reopened > 0 ? `${reopened} reopened` : "", fixed > 0 ? `${fixed} fixed` : ""];
  return `Flags: ${parts.filter((part) => part.length > 0).join(", ")}.`;
}

/**
 * Where a program stands once its flags have changed. A shared program
 * stays shared only while no blocker is open. Opening a blocker again
 * takes it back to "flags to clear", which is what locks its links.
 */
function statusAfter(program: Program, flags: readonly CheckFlag[]): Program["status"] {
  if (openBlockers(flags).length > 0) {
    return "flags_open";
  }
  return program.status === "shared" ? "shared" : "ready";
}

/* Fixing words */

/** The most characters a place holds, as program.ts holds it. A rubric holds its points joined into one line. */
export function fixLimit(slot: PieceSlot): number {
  switch (slot.kind) {
    case "start_here":
    case "part_paragraph":
      return LESSON_PARAGRAPH_MAX;
    case "part_heading":
      return LESSON_TITLE_MAX;
    case "row_line":
      return slot.field === "plainLine" ? ROW_PLAIN_LINE_MAX : slot.field === "wordsToKnow" ? ROW_WORDS_TO_KNOW_MAX : ROW_SAY_IT_MAX;
    case "scenario":
      return slot.field === "guestQuestion"
        ? GUEST_QUESTION_MAX
        : slot.field === "modelAnswer"
          ? MODEL_ANSWER_MAX
          : RUBRIC_POINTS_MAX * RUBRIC_POINT_MAX + (RUBRIC_POINTS_MAX - 1) * RUBRIC_JOIN.length;
    case "card_back":
      return CARD_BACK_MAX;
    case "synopsis":
      return SYNOPSIS_MAX;
  }
}

/** True for a place that holds a list of short points, written with a semicolon between them. */
export function isPointList(slot: PieceSlot): boolean {
  return slot.kind === "scenario" && slot.field === "rubric";
}

/** Marks that hide text or turn its direction around. They have no place in a sentence staff read. */
const HIDDEN_MARKS = /[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

/** Words typed by hand, as they are stored: no hidden marks, no control characters, single spaces. */
export function cleanWords(text: string): string {
  return tidy(text.normalize("NFC").replace(HIDDEN_MARKS, ""));
}

/** The points of a rubric, from one line with a semicolon between points. */
function rubricPoints(text: string): string[] {
  return text
    .split(";")
    .map((point) => point.trim())
    .filter((point) => point.length > 0);
}

/**
 * The reason new words cannot be saved in a place, in words for the
 * screen, or null when they can. "current" is what the place holds now.
 */
export function fixProblem(slot: PieceSlot, current: string, words: string): string | null {
  if (words.length === 0) {
    return "Type the right words, or cancel the fix.";
  }
  if (words === cleanWords(current)) {
    return "These are the same words. Change them, or cancel the fix.";
  }
  if (claimsAllergenOrDiet(words)) {
    return "These words mention allergens or diets. Leave that out. The program shows allergens from the menu itself.";
  }
  if (givesAddressOrPhone(words)) {
    return "These words hold a web address, an email address, or a phone number. Leave it out.";
  }
  const limit = fixLimit(slot);
  if (words.length > limit) {
    return `These words are too long for this place: ${words.length} characters, and it holds ${limit}.`;
  }
  if (isPointList(slot)) {
    const points = rubricPoints(words);
    if (points.length === 0 || points.length > RUBRIC_POINTS_MAX) {
      return `Give 1 to ${RUBRIC_POINTS_MAX} points, with a semicolon between them.`;
    }
    if (points.some((point) => point.length > RUBRIC_POINT_MAX)) {
      return `Keep each point to ${RUBRIC_POINT_MAX} characters.`;
    }
  }
  return null;
}

type Words = Pick<Program, "lessons" | "flashcards" | "rolePlay" | "synopsis">;

/** Puts new words in one place, and marks what was edited and on whose word. Everything else is left as it was. */
function withWords(content: Words, slot: PieceSlot, words: string, stamp: EditStamp): Words {
  if (slot.kind === "synopsis") {
    return { ...content, synopsis: words };
  }
  if (slot.kind === "card_back") {
    return { ...content, flashcards: content.flashcards.map((card) => (card.cardId === slot.cardId ? { ...card, back: words, edit: stamp } : card)) };
  }
  if (slot.kind === "scenario") {
    return {
      ...content,
      rolePlay: content.rolePlay.map((scenario) => {
        if (scenario.scenarioId !== slot.scenarioId) {
          return scenario;
        }
        return slot.field === "rubric" ? { ...scenario, rubric: rubricPoints(words), edit: stamp } : { ...scenario, [slot.field]: words, edit: stamp };
      }),
    };
  }

  let flashcards = content.flashcards;
  const lessons = content.lessons.map((lesson) => {
    if (lesson.lessonId !== slot.lessonId) {
      return lesson;
    }
    if (slot.kind === "start_here") {
      return { ...lesson, startHere: lesson.startHere.map((paragraph, index) => (index === slot.index ? words : paragraph)), edit: stamp };
    }
    return {
      ...lesson,
      parts: lesson.parts.map((part, partIndex) => {
        if (partIndex !== slot.part) {
          return part;
        }
        if (slot.kind === "part_heading") {
          return { ...part, heading: words, edit: stamp };
        }
        if (slot.kind === "part_paragraph") {
          return { ...part, paragraphs: part.paragraphs.map((paragraph, index) => (index === slot.index ? words : paragraph)), edit: stamp };
        }
        return {
          ...part,
          rows: part.rows.map((row, rowIndex) => {
            if (rowIndex !== slot.row) {
              return row;
            }
            if (slot.field === "plainLine") {
              // A flashcard whose back is this item's own line is this line, so it follows the fix.
              flashcards = flashcards.map((card) =>
                card.basis === "lesson" &&
                card.back === row.plainLine &&
                card.sources.some((source) => source.kind === "menu_item" && source.id === row.itemId && source.menuId === row.menuId)
                  ? { ...card, back: words, edit: stamp }
                  : card,
              );
            }
            return { ...row, [slot.field]: words, edit: stamp };
          }),
        };
      }),
    };
  });
  return { ...content, lessons, flashcards };
}

/* Applying a set of changes */

/**
 * Applies a set of changes to a program's flags and returns the program as
 * its next version. Nothing is saved here.
 *
 * Throws FlagRuleError, with a plain message, when the program has no
 * flags to change, when a flag is named twice or is not in the program,
 * when a flag is not in the state the change expects, when a flag is of a
 * kind no one may confirm, or when a fix cannot be placed or its words
 * cannot be saved.
 */
export function changeFlags(program: Program, changes: readonly FlagChange[], now: Date): FlagChangeResult {
  if (program.status === "archived") {
    throw new FlagRuleError("This program is archived. Its flags can no longer be changed.");
  }
  const report = program.checkReport;
  if (report === null) {
    throw new FlagRuleError("The checker has not read this program yet, so it has no flags.");
  }
  if (changes.length === 0) {
    throw new FlagRuleError("There is nothing to save.");
  }

  const byId = new Map(report.flags.map((flag) => [flag.flagId, flag]));
  const named = new Set<string>();
  for (const change of changes) {
    if (named.has(change.flagId)) {
      throw new FlagRuleError("A flag was changed twice in one save. Reload the page and try again.");
    }
    named.add(change.flagId);
    if (!byId.has(change.flagId)) {
      throw new FlagRuleError("One of these flags is not in this program. Reload the page and try again.");
    }
  }

  const at = now.toISOString();

  /* Fixes first: where each one lands, and that its words can be saved. */

  let content: Words = { lessons: program.lessons, flashcards: program.flashcards, rolePlay: program.rolePlay, synopsis: program.synopsis };
  /** Each piece being fixed, by its key, with whose words the new ones are. */
  const fixedPieces = new Map<string, FlagClearedBy>();
  for (const change of changes) {
    if (change.action !== "fix") {
      continue;
    }
    const flag = byId.get(change.flagId);
    if (flag === undefined) {
      continue;
    }
    if (flag.status === "cleared") {
      throw new FlagRuleError("One of these flags was cleared as right. Open it again before changing its words.");
    }
    if (isUnreadFlag(flag)) {
      throw new FlagRuleError("The checker could not read that piece, so there are no words to fix. Build again.");
    }
    // Looked up in the program as saved, so two fixes in one save can never land on each other's words.
    const piece = flagPiece(program, flag);
    if (piece === null) {
      throw new FlagRuleError("The words for one of these flags cannot be fixed here. Build again to write them new.");
    }
    if (fixedPieces.has(piece.key)) {
      throw new FlagRuleError("Two fixes were sent for the same words. Reload the page and fix them once.");
    }
    const words = cleanWords(change.text);
    const problem = fixProblem(piece.slot, piece.text, words);
    if (problem !== null) {
      throw new FlagRuleError(problem);
    }
    fixedPieces.set(piece.key, change.by);
    content = withWords(content, piece.slot, words, { editedBy: change.by, editedAt: at });
  }

  /* Then every flag: cleared, opened again, or closed by a fix to the words it sits on. */

  const wanted = new Map(changes.map((change) => [change.flagId, change]));
  let cleared = 0;
  let reopened = 0;
  const flags = report.flags.map((flag): CheckFlag => {
    const change = wanted.get(flag.flagId);
    const key = pieceKey(flag);
    const fixedBy = key === null ? undefined : fixedPieces.get(key);
    if (fixedBy !== undefined) {
      // The words this flag was raised on are being replaced. Clearing or reopening it in the same save would contradict that.
      if (change !== undefined && change.action !== "fix") {
        throw new FlagRuleError("One of these flags sits on words that are being fixed in the same save. Save the fix by itself.");
      }
      return { ...flag, status: "fixed", clearedBy: fixedBy, clearedAt: at };
    }
    if (change === undefined || change.action === "fix") {
      return flag;
    }
    if (change.action === "clear") {
      if (flag.status !== "open") {
        throw new FlagRuleError("One of these flags is already settled. Reload the page to see where things stand.");
      }
      if (!canConfirm(flag)) {
        throw new FlagRuleError("One of these flags cannot be confirmed. It needs new words, or a new build.");
      }
      cleared += 1;
      return { ...flag, status: "cleared", clearedBy: change.by, clearedAt: at };
    }
    if (flag.status === "fixed") {
      throw new FlagRuleError("One of these flags was fixed, so its old words are gone and it cannot be opened again. Change its words instead.");
    }
    if (flag.status !== "cleared") {
      throw new FlagRuleError("One of these flags is already open. Reload the page to see where things stand.");
    }
    reopened += 1;
    return { ...flag, status: "open", clearedBy: null, clearedAt: null };
  });

  const fixed = fixedPieces.size;
  const stamp = nextVersion(program, "admin", stampNote(cleared, reopened, fixed), now);
  const next = ProgramSchema.parse({
    ...program,
    ...content,
    status: statusAfter(program, flags),
    checkReport: { ...report, flags },
    versions: stamp.versions,
    createdAt: stamp.createdAt,
    updatedAt: at,
  });
  return { program: next, cleared, reopened, fixed };
}

/**
 * True when two saved versions of a program hold the same flags in the
 * same state, and the same words wherever a flag was fixed. The route uses
 * it to tell its own save, sent twice, from a different save that took the
 * same version number first.
 */
export function sameFlagStates(a: Program, b: Program): boolean {
  const state = (program: Program): string =>
    (program.checkReport?.flags ?? [])
      .map((flag) => `${flag.flagId}|${flag.status}|${flag.clearedBy ?? ""}|${flag.status === "fixed" ? (flagPiece(program, flag)?.text ?? "") : ""}`)
      .join("\n");
  return a.programId === b.programId && a.status === b.status && state(a) === state(b);
}
