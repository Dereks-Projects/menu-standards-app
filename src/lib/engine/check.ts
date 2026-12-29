/*
 * Location: menu-standards-app/src/lib/engine/check.ts
 *
 * The checker's own work, apart from the AI request itself (decision 104).
 * The checker is a separate AI step on a different model from the writers
 * (decisions 10, 12, and 41). It reads what the writers wrote, next to what
 * the menu prints, and flags anything wrong before a program can be shared.
 *
 * What this file does, all of it in code:
 * 1. Builds each "sheet" the checker reads. A sheet is one request: a
 *    lesson with its role play, a group of flashcards, or the synopsis.
 *    A sheet holds the facts (what the menu prints, what the application
 *    recorded, and the counts code worked out) and the writing to check,
 *    cut into numbered pieces.
 * 2. Judges what the checker returns. A flag must point at a real piece and
 *    quote words that are really in it. The checker names the kind of
 *    problem, and code decides what that kind blocks. The checker never
 *    rewrites anything.
 * 3. Says where a flag sits, in words for a screen.
 *
 * What blocks sharing is decided here, not in the prompt:
 * - A blocker is wrong or unsafe: writing that does not match the menu, a
 *   wrong fact, a wrong count (decision 104), an allergen or diet claim,
 *   something invented about the restaurant, or text that reads like an
 *   instruction planted in a menu.
 * - A review note is worth a look and proves nothing wrong: a claim that
 *   could not be confirmed, loose wording, or two spellings of one name.
 *
 * Nothing passes unread. A sheet the checker could not read gets one
 * blocker saying so (unreadFlag), so a lesson is never shared on the
 * strength of a check that did not happen.
 *
 * What a person's word can clear is decided here too (decision 105). A
 * flag about a fact can be confirmed: the chef says the words are right,
 * and the flag closes. Three kinds cannot be confirmed by anyone: an
 * allergen or diet claim, text that reads like a planted instruction, and
 * a sheet the checker never read. Those need new words or a new build.
 * Clearing itself is in flags.ts.
 *
 * Style is not checked here. A long sentence is a style note on the Build
 * screen (decision 95), never a flag.
 *
 * The writing was written from uploaded menus, which are untrusted input.
 * A sheet is sent as data, apart from the instructions
 * (src/lib/ai/prompts/check.md), and a flag's words are only ever stored
 * and shown as text.
 *
 * This file calls no AI and touches no storage, so it loads anywhere. The
 * request is made in run-check.ts.
 */

import { z } from "zod";

import { factsBehind, type HouseWord, menuFacts } from "@/lib/engine/lessons";
import { hash32 } from "@/lib/engine/menu-facts";
import { tidy } from "@/lib/engine/plain";
import type { Menu } from "@/lib/schemas/menu";
import { type CheckFlag, type Flashcard, type Lesson, lessonRows, type RolePlayScenario } from "@/lib/schemas/program";

/* Limits */

/** Writer-made flashcards sent to the checker in one request. */
export const CARDS_PER_SHEET = 40;

/** How many menu lines a flashcard's word is shown with on its sheet. */
const CARD_MENU_LINES = 2;

/** The most flags kept from one sheet. The instructions ask for 25 at most. */
export const SHEET_FLAGS_MAX = 40;

/** The most flags one program's report holds (CheckReportSchema in program.ts). */
export const REPORT_FLAGS_MAX = 400;

/** The longest flagged text and reason a flag holds (CheckFlagSchema in program.ts). */
const FLAGGED_TEXT_MAX = 400;
const REASON_MAX = 300;

/** How much of a long name a label shows. */
const LABEL_NAME_MAX = 70;

/** How much of the flagged words one line of the build report shows. */
const LINE_QUOTE_MAX = 160;

/** The most problems sent back to the checker for its one corrected attempt. */
const MAX_PROBLEMS = 10;

/* The kinds of problem, and what each one blocks */

export const CHECK_KINDS = [
  "planted_instruction",
  "allergen_or_diet_claim",
  "contradicts_menu",
  "wrong_count",
  "invented_house_fact",
  "wrong_fact",
  "unconfirmed",
  "loose_wording",
  "inconsistent",
] as const;

export type CheckKind = (typeof CHECK_KINDS)[number];

type KindRule = {
  readonly severity: CheckFlag["severity"];
  /** The words a reason opens with on screen, so every flag says what kind it is. */
  readonly label: string;
  /**
   * True when a person's word can clear a flag of this kind (decision 105).
   * False for the two kinds no one may wave through: the program never
   * makes an allergen or diet claim (decision 11), and text planted in a
   * menu is never taught.
   */
  readonly confirmable: boolean;
};

/**
 * What each kind of problem blocks, and whether a person's word can clear
 * it. Set here, in code, so a prompt or a planted instruction can never
 * turn a blocker into a note.
 */
export const KIND_RULES: Readonly<Record<CheckKind, KindRule>> = {
  planted_instruction: { severity: "blocker", label: "Reads like an instruction, not teaching.", confirmable: false },
  allergen_or_diet_claim: { severity: "blocker", label: "Allergen or diet claim.", confirmable: false },
  contradicts_menu: { severity: "blocker", label: "Does not match the menu.", confirmable: true },
  wrong_count: { severity: "blocker", label: "Wrong count.", confirmable: true },
  invented_house_fact: { severity: "blocker", label: "Not from the menu.", confirmable: true },
  wrong_fact: { severity: "blocker", label: "Wrong fact.", confirmable: true },
  unconfirmed: { severity: "review", label: "Could not be confirmed.", confirmable: true },
  loose_wording: { severity: "review", label: "Loose wording.", confirmable: true },
  inconsistent: { severity: "review", label: "Not consistent.", confirmable: true },
};

/* What the checker reads */

type FlagArea = CheckFlag["area"];

/** One piece of writing on a sheet: a paragraph, a card's line, or one side of a role play. */
export type CheckPiece = {
  /** The number the sheet gives it, counting from 1. */
  readonly number: number;
  /** Where it sits, in a few words: "Start here, paragraph 1". */
  readonly where: string;
  readonly text: string;
  readonly area: FlagArea;
  /** The lesson, card, or scenario a flag on this piece points at. */
  readonly targetId: string;
};

/** One request to the checker. */
export type CheckSheet = {
  /** What the sheet covers, in words for a person: 'Lesson "Red wines"'. */
  readonly title: string;
  /** What the writing is held against, one fact a line. */
  readonly facts: readonly string[];
  readonly pieces: readonly CheckPiece[];
  /** Where the one blocker goes when the checker could not read this sheet. */
  readonly unread: { readonly area: FlagArea; readonly targetId: string; readonly text: string };
  /** How much it holds, for the build's report. */
  readonly holds: { readonly lessons: number; readonly flashcards: number; readonly rolePlay: number };
};

function shortName(name: string): string {
  const clean = tidy(name);
  return clean.length > LABEL_NAME_MAX ? `${clean.slice(0, LABEL_NAME_MAX - 3).trimEnd()}...` : clean;
}

type PieceDraft = Omit<CheckPiece, "number">;

/** How a lesson's title is named on its sheet, and how each role play piece's name opens. */
const TITLE_PLACE = "the title";
const ROLE_PLAY_PLACE = "role play ";

/** Numbers the pieces from 1 and drops any with no text. */
function numbered(drafts: readonly PieceDraft[]): CheckPiece[] {
  return drafts
    .map((draft) => ({ ...draft, text: tidy(draft.text) }))
    .filter((draft) => draft.text.length > 0)
    .map((draft, index) => ({ ...draft, number: index + 1 }));
}

/**
 * Every piece of writing in one lesson, in the order the page shows it,
 * then each of its role play scenarios. Used to build the lesson's sheet,
 * and again to say where a flag sits (flagPlace), so both always agree.
 */
export function lessonPieces(lesson: Lesson, scenarios: readonly RolePlayScenario[]): CheckPiece[] {
  const inLesson = (where: string, text: string): PieceDraft => ({ where, text, area: "lessons", targetId: lesson.lessonId });
  const drafts: PieceDraft[] = [inLesson(TITLE_PLACE, lesson.title)];
  lesson.startHere.forEach((paragraph, index) => drafts.push(inLesson(`Start here, paragraph ${index + 1}`, paragraph)));
  lesson.parts.forEach((part, partIndex) => {
    const partName = `part ${partIndex + 1}`;
    drafts.push(inLesson(`${partName}, the heading`, part.heading));
    part.paragraphs.forEach((paragraph, index) => drafts.push(inLesson(`${partName}, paragraph ${index + 1}`, paragraph)));
    for (const row of part.rows) {
      const card = `the card for ${shortName(row.name)}`;
      drafts.push(inLesson(`${card}, "What it is"`, row.plainLine));
      drafts.push(inLesson(`${card}, "Words to know"`, row.wordsToKnow));
      drafts.push(inLesson(`${card}, "Say it"`, row.sayIt));
    }
  });
  scenarios.forEach((scenario, index) => {
    const inScenario = (where: string, text: string): PieceDraft => ({ where, text, area: "role_play", targetId: scenario.scenarioId });
    const name = `${ROLE_PLAY_PLACE}${index + 1}`;
    drafts.push(inScenario(`${name}, the guest's question`, scenario.guestQuestion));
    drafts.push(inScenario(`${name}, the server's answer`, scenario.modelAnswer));
    drafts.push(inScenario(`${name}, what a passing answer must contain`, scenario.rubric.join("; ")));
  });
  return numbered(drafts);
}

/**
 * The sheet for one lesson and the role play that practices it. "menu" is
 * the menu the lesson was written from. The facts are the ones the writers
 * were given (factsBehind in lessons.ts), counts included, so the checker
 * holds a count in the writing against a number code worked out.
 */
export function lessonSheet(menu: Menu, lesson: Lesson, scenarios: readonly RolePlayScenario[], houseWords: readonly HouseWord[]): CheckSheet {
  const own = scenarios.filter((scenario) => scenario.lessonId === lesson.lessonId);
  return {
    title: `Lesson "${shortName(lesson.title)}"`,
    facts: factsBehind(menu, lesson, houseWords),
    pieces: lessonPieces(lesson, own),
    unread: { area: "lessons", targetId: lesson.lessonId, text: lesson.title },
    holds: { lessons: 1, flashcards: 0, rolePlay: own.length },
  };
}

/** The flashcards the checker reads: the ones an AI wrote. A card copied from a lesson's line is read with its lesson, and a manager's answer is the manager's word. */
export function cardsToCheck(flashcards: readonly Flashcard[]): Flashcard[] {
  return flashcards.filter((card) => card.basis === "writer");
}

/**
 * The sheets for the flashcards an AI wrote, a group at a time. Each card
 * is held against the menu lines of the items its word is printed on.
 */
export function flashcardSheets(flashcards: readonly Flashcard[], lessons: readonly Lesson[]): CheckSheet[] {
  const rows = new Map(lessons.flatMap((lesson) => lessonRows(lesson)).map((row) => [`${row.menuId}|${row.itemId}`, row]));
  const cards = cardsToCheck(flashcards);
  const sheets: CheckSheet[] = [];
  for (let start = 0; start < cards.length; start += CARDS_PER_SHEET) {
    const group = cards.slice(start, start + CARDS_PER_SHEET);
    const first = group[0];
    if (first === undefined) {
      continue;
    }
    const facts = ["Each piece is the back of one flashcard. The front is a word the menu prints. The back says what the word means.", ""];
    group.forEach((card, index) => {
      facts.push(`WORD FOR PIECE ${index + 1}: ${tidy(card.front)} (${card.kind})`);
      facts.push(`    Printed on: ${card.seenOn.map(tidy).join("; ")}`);
      // The first menu lines the word is printed on, each once. Two menus may print the same line.
      const printed = card.sources.flatMap((source) => {
        const row = source.kind === "menu_item" && source.menuId !== null ? rows.get(`${source.menuId}|${source.id}`) : undefined;
        if (row === undefined) {
          return [];
        }
        const under = row.printed.description.length > 0 ? ` Printed under it: ${tidy(row.printed.description)}` : "";
        return [`    Menu line, as printed: ${tidy(row.printed.name)}.${under}`];
      });
      facts.push(...[...new Set(printed)].slice(0, CARD_MENU_LINES));
    });
    const range = group.length === 1 ? `Flashcard ${start + 1}` : `Flashcards ${start + 1} to ${start + group.length}`;
    sheets.push({
      title: range,
      facts,
      pieces: numbered(
        group.map((card) => ({ where: `the flashcard for "${shortName(card.front)}"`, text: card.back, area: "flashcards", targetId: card.cardId })),
      ),
      unread: { area: "flashcards", targetId: first.cardId, text: `${range}, starting with "${shortName(first.front)}"` },
      holds: { lessons: 0, flashcards: group.length, rolePlay: 0 },
    });
  }
  return sheets;
}

/**
 * The sheet for the synopsis: three sentences about the menus, held
 * against the menus as the reader recorded them: every item under its
 * teaching name, with its printed line and its recorded facts (menuFacts
 * in lessons.ts). The synopsis is the one piece of writing a builder did
 * not write. The planner wrote it from these facts, so they are what it is
 * checked against. The printed lines alone are not enough: the first real
 * run blocked a synopsis for calling a Cabernet-led Bordeaux, printed as
 * "Cabernet-Blend", a Cabernet Sauvignon, which is how it is taught
 * (decision 71).
 */
export function synopsisSheet(programId: string, synopsis: string, menus: readonly Menu[]): CheckSheet {
  const facts = [
    "The synopsis is a short description of this restaurant's menus, for its staff. It may name the restaurant. Do not flag the name.",
    "THE MENUS. Every item is listed under the name the program teaches it by, with its menu line as printed, its price, and the facts recorded for it:",
  ];
  for (const menu of menus) {
    facts.push("", ...menuFacts(menu));
  }
  const total = menus.reduce((sum, menu) => sum + menu.sections.reduce((count, section) => count + section.items.length, 0), 0);
  facts.push("", `COUNTS, worked out by the application: ${total} items on ${menus.length} ${menus.length === 1 ? "menu" : "menus"}.`);
  return {
    title: "The synopsis",
    facts,
    pieces: numbered([{ where: "the synopsis", text: synopsis, area: "synopsis", targetId: programId }]),
    unread: { area: "synopsis", targetId: programId, text: "The synopsis" },
    holds: { lessons: 0, flashcards: 0, rolePlay: 0 },
  };
}

/**
 * Everything the checker is sent for one sheet, as text. It goes in the
 * user's turn as data, apart from the instructions, like every brief in
 * this app (decision 10).
 */
export function sheetBrief(sheet: CheckSheet): string {
  const lines = [`CHECK SHEET: ${sheet.title}`, "", "THE FACTS", ...sheet.facts, "", "THE WRITING TO CHECK", `Pieces: ${sheet.pieces.length}.`];
  for (const piece of sheet.pieces) {
    lines.push("", `PIECE ${piece.number} (${piece.where})`, piece.text);
  }
  return lines.join("\n");
}

/* What the checker returns, and the check on it */

/** The shape sent to OpenAI. Limits are enforced in code, since strict mode cannot carry them. */
export const CheckAnswerSchema = z.object({
  flags: z.array(z.object({ piece: z.number(), quote: z.string(), kind: z.enum(CHECK_KINDS), reason: z.string() })),
});

export type CheckAnswer = z.infer<typeof CheckAnswerSchema>;

/** Lowercase, where that keeps a letter one letter, so a place in the folded text is the same place in the original. */
function lowered(text: string): string {
  let result = "";
  for (const letter of text) {
    const lower = letter.toLowerCase();
    result += lower.length === letter.length ? lower : letter;
  }
  return result;
}

/** Text in the form two quotes are compared in: tidy spacing, straight quotation marks, and no capitals. */
function forMatching(text: string): string {
  return lowered(
    tidy(text)
      .normalize("NFC")
      .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
      .replace(/[\u201C\u201D\u201F\u2033]/g, '"'),
  );
}

/** The words of a piece that a quote points at, as the piece itself has them, or null when the quote is not in the piece. */
function quoted(piece: CheckPiece, quote: string): string | null {
  const wanted = forMatching(quote);
  if (wanted.length === 0) {
    return null;
  }
  const folded = forMatching(piece.text);
  const at = folded.indexOf(wanted);
  if (at < 0) {
    return null;
  }
  // The folded text lines up with the original letter for letter, unless normalizing changed its length.
  return folded.length === piece.text.length ? piece.text.slice(at, at + wanted.length) : tidy(quote);
}

function clip(text: string, max: number): string {
  return tidy(text).slice(0, max).trim();
}

/** A reason as it is stored: the kind's label, then the checker's words, with no dashes joining phrases. */
function reasonFor(kind: CheckKind, reason: string): string {
  const said = tidy(reason).replace(/\s*[\u2012-\u2015]\s*/g, ", ");
  const label = KIND_RULES[kind].label;
  return clip(said.length > 0 ? `${label} ${said}` : label, REASON_MAX);
}

/** The same words flagged the same way in two places are two flags, so the place is part of the identifier. */
function flagId(targetId: string, place: string, kind: string, text: string): string {
  return `flag-${hash32(`${targetId}|${place}|${kind}|${forMatching(text)}`).toString(16).padStart(8, "0")}`;
}

/** "place" is where in the target the words are, as the sheet named the piece. Empty for a flag on the whole target. */
function makeFlag(at: { readonly area: FlagArea; readonly targetId: string; readonly place: string }, kind: CheckKind, text: string, reason: string): CheckFlag {
  const flaggedText = clip(text, FLAGGED_TEXT_MAX);
  return {
    flagId: flagId(at.targetId, at.place, kind, flaggedText),
    severity: KIND_RULES[kind].severity,
    area: at.area,
    targetId: at.targetId,
    place: at.place,
    flaggedText,
    reason: reasonFor(kind, reason),
    status: "open",
    clearedBy: null,
    clearedAt: null,
  };
}

/** Blockers first, in the order found. */
function blockersFirst(flags: readonly CheckFlag[]): CheckFlag[] {
  return [...flags.filter((flag) => flag.severity === "blocker"), ...flags.filter((flag) => flag.severity !== "blocker")];
}

/** Where a flag on a piece points: the piece's target, and its place in it. The title is the target itself, so it has no place. */
function placeOf(piece: CheckPiece): { area: FlagArea; targetId: string; place: string } {
  return { area: piece.area, targetId: piece.targetId, place: piece.where === TITLE_PLACE ? "" : piece.where };
}

export type JudgedFlags = {
  /** Every flag that could be placed, blockers first. */
  readonly flags: readonly CheckFlag[];
  /** What was wrong with the answer itself, in words for the checker's corrected attempt. */
  readonly problems: readonly string[];
};

/**
 * Turns the checker's answer for one sheet into flags.
 *
 * A flag must name a piece on the sheet and quote words that are in it.
 * One that does not is a problem with the answer, and the checker is asked
 * once more. On that last attempt ("last" is true) no flag is dropped,
 * because a flag may be about something real: a quote that still cannot be
 * found points at its whole piece, and a piece that is not on the sheet
 * points at the sheet's own lesson, group of cards, or synopsis.
 */
export function judgeFlags(sheet: CheckSheet, answer: CheckAnswer, last: boolean): JudgedFlags {
  const pieces = new Map(sheet.pieces.map((piece) => [piece.number, piece]));
  const problems: string[] = [];
  const flags: CheckFlag[] = [];
  const seen = new Set<string>();
  const keep = (flag: CheckFlag) => {
    if (!seen.has(flag.flagId)) {
      seen.add(flag.flagId);
      flags.push(flag);
    }
  };

  answer.flags.forEach((found, index) => {
    const name = `Flag ${index + 1}`;
    const piece = pieces.get(found.piece);
    if (piece === undefined) {
      problems.push(`${name}: there is no piece ${found.piece}. Use a piece number from the sheet, 1 to ${sheet.pieces.length}.`);
      if (last) {
        keep(makeFlag({ ...sheet.unread, place: "" }, found.kind, tidy(found.quote).length > 0 ? found.quote : sheet.unread.text, found.reason));
      }
      return;
    }
    const words = quoted(piece, found.quote);
    if (words === null) {
      problems.push(`${name}: the quote is not in piece ${piece.number}. Copy the exact words from that piece.`);
      if (last) {
        keep(makeFlag(placeOf(piece), found.kind, piece.text, found.reason));
      }
      return;
    }
    keep(makeFlag(placeOf(piece), found.kind, words, found.reason));
  });

  return { flags: blockersFirst(flags).slice(0, SHEET_FLAGS_MAX), problems: problems.slice(0, MAX_PROBLEMS) };
}

/** How the reason of a "not checked" blocker opens. */
const UNREAD_LABEL = "Not checked.";

/** True for the blocker that stands in for a sheet the checker could not read. Its flagged text only names the sheet. */
export function isUnreadFlag(flag: CheckFlag): boolean {
  return flag.reason.startsWith(UNREAD_LABEL);
}

/** The one blocker a sheet gets when the checker could not read it. Nothing passes unread. */
export function unreadFlag(sheet: CheckSheet, why: string): CheckFlag {
  const reason = clip(`${UNREAD_LABEL} The checker could not read this. ${tidy(why)}`, REASON_MAX);
  const flaggedText = clip(sheet.unread.text, FLAGGED_TEXT_MAX);
  return {
    flagId: flagId(sheet.unread.targetId, "", "unread", flaggedText),
    severity: "blocker",
    area: sheet.unread.area,
    targetId: sheet.unread.targetId,
    place: "",
    flaggedText,
    reason,
    status: "open",
    clearedBy: null,
    clearedAt: null,
  };
}

/* Putting a program's flags together */

/**
 * Every step's flags as one list for the program's report: each flag once,
 * every identifier its own, blockers first, and no more than the report
 * holds. "dropped" is how many did not fit. Blockers are kept before
 * review notes, so a blocker is never the one that is dropped.
 */
export function gatherFlags(groups: readonly (readonly CheckFlag[])[]): { flags: CheckFlag[]; dropped: number } {
  const used = new Set<string>();
  const all: CheckFlag[] = [];
  for (const flag of groups.flat()) {
    let id = flag.flagId;
    for (let count = 2; used.has(id); count += 1) {
      id = `${flag.flagId}-${count}`;
    }
    used.add(id);
    all.push({ ...flag, flagId: id });
  }
  const ordered = blockersFirst(all);
  return { flags: ordered.slice(0, REPORT_FLAGS_MAX), dropped: Math.max(0, ordered.length - REPORT_FLAGS_MAX) };
}

/* What a person's word can clear (decision 105) */

/**
 * The kind of problem a flag was raised for, or null when it cannot be
 * told. A flag stores its kind as the words its reason opens with, which
 * code wrote when the flag was raised (reasonFor), so the checker's own
 * words can never change it. Null for the "not checked" blocker, which has
 * no kind.
 */
export function flagKind(flag: CheckFlag): CheckKind | null {
  if (isUnreadFlag(flag)) {
    return null;
  }
  return CHECK_KINDS.find((kind) => flag.reason.startsWith(KIND_RULES[kind].label)) ?? null;
}

/**
 * True when a person's word can clear this flag. A flag whose kind cannot
 * be told is treated as one that cannot be confirmed, so a doubt never
 * opens a program for sharing.
 */
export function canConfirm(flag: CheckFlag): boolean {
  const kind = flagKind(flag);
  return kind !== null && KIND_RULES[kind].confirmable;
}

export function openBlockers(flags: readonly CheckFlag[]): CheckFlag[] {
  return flags.filter((flag) => flag.status === "open" && flag.severity === "blocker");
}

export function openReviews(flags: readonly CheckFlag[]): CheckFlag[] {
  return flags.filter((flag) => flag.status === "open" && flag.severity === "review");
}

/* Where a flag sits, in words for a screen */

/** What a flag can be looked up in: a built program, or the parts of one a build is about to save. */
export type CheckedContent = {
  readonly lessons: readonly Lesson[];
  readonly flashcards: readonly Flashcard[];
  readonly rolePlay: readonly RolePlayScenario[];
};

export type FlagPlace = {
  /** Where the flagged words are: 'Lesson "Red wines", part 2, paragraph 1'. */
  readonly label: string;
  /** The program page that shows them, under the outlet's address: "course/{lessonId}", "flashcards", "role-play", or null for the program home. */
  readonly page: string | null;
};

/**
 * Where a flag's words are, in words for a screen: the lesson, card, or
 * scenario the flag points at, then the place the flag itself recorded
 * when it was raised, such as the paragraph or the card's line.
 *
 * The place is recorded, never worked out again by searching for the
 * words. The first real run showed why: two cards in one lesson both said
 * "citrus notes", and a search put the second card's flag on the first.
 */
export function flagPlace(content: CheckedContent, flag: CheckFlag): FlagPlace {
  const wanted = forMatching(flag.flaggedText);
  if (flag.area === "lessons") {
    const lesson = content.lessons.find((entry) => entry.lessonId === flag.targetId);
    if (lesson === undefined) {
      return { label: "A lesson", page: null };
    }
    const title = `Lesson "${shortName(lesson.title)}"`;
    return { label: flag.place.length > 0 ? `${title}, ${flag.place}` : title, page: `course/${lesson.lessonId}` };
  }
  if (flag.area === "role_play") {
    const scenario = content.rolePlay.find((entry) => entry.scenarioId === flag.targetId);
    const lesson = scenario === undefined ? undefined : content.lessons.find((entry) => entry.lessonId === scenario.lessonId);
    if (lesson === undefined) {
      return { label: "Role play", page: "role-play" };
    }
    // "role play 2, the server's answer" becomes "the server's answer": the scenario is already named by its lesson.
    const part = flag.place.startsWith(ROLE_PLAY_PLACE) ? flag.place.slice(flag.place.indexOf(",") + 1).trim() : "";
    const label = `Role play for "${shortName(lesson.title)}"`;
    return { label: part.length > 0 ? `${label}, ${part}` : label, page: "role-play" };
  }
  if (flag.area === "flashcards") {
    const card = content.flashcards.find((entry) => entry.cardId === flag.targetId);
    const onCard = card !== undefined && forMatching(card.back).includes(wanted);
    return { label: card !== undefined && onCard ? `Flashcard "${shortName(card.front)}"` : "Flashcards", page: "flashcards" };
  }
  if (flag.area === "synopsis") {
    return { label: "The synopsis", page: null };
  }
  return { label: "The program", page: null };
}

/** One flag as one line of the build's report: where, the words, and why. */
export function flagLine(content: CheckedContent, flag: CheckFlag): string {
  if (isUnreadFlag(flag)) {
    return `${flagPlace(content, flag).label}: ${flag.reason}`;
  }
  const words = flag.flaggedText.length > LINE_QUOTE_MAX ? `${flag.flaggedText.slice(0, LINE_QUOTE_MAX - 3).trimEnd()}...` : flag.flaggedText;
  return `${flagPlace(content, flag).label}: "${words}" ${flag.reason}`;
}
