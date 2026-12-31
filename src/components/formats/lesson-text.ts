/*
 * Location: menu-standards-app/src/components/formats/lesson-text.ts
 *
 * Two small rules for how a lesson's menu items are shown (decision 113).
 * Both change only what the screen draws. Nothing saved is touched, and a
 * tap on an item still shows its menu line exactly as printed, typos
 * included (decision 50).
 *
 * 1. shownName: a menu that prints its item names in capital letters
 *    ("OYSTERS ON THE HALF SHELL") is easier to read on a phone in
 *    ordinary title case ("Oysters on the Half Shell"). A name the menu
 *    prints with any small letter is left exactly as it is, so a wine's
 *    teaching name, or a name a menu already sets with care, never
 *    changes.
 *
 *    Title case, and not sentence case, on purpose: code cannot know that
 *    "MAINE" or "MARGAUX" is a proper name, and title case never writes
 *    one with a small first letter. Accents are kept.
 *
 * 2. wordsOnce: the words to know for every item of one part, each
 *    sentence said once. Four items served "miso broiled" used to explain
 *    miso four times.
 *
 * No AI, no storage, and no browser code: this runs on the server and in
 * tests.
 */

import { sentencesOf, tidy } from "@/lib/engine/plain";

/** Short words that stay small inside a name: English, and the French, Italian, and Spanish ones a wine list or a menu prints. */
const SMALL_WORDS: ReadonlySet<string> = new Set([
  "a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with",
  "à", "al", "au", "aux", "con", "da", "de", "del", "della", "des", "di", "du", "e", "en", "et", "la", "le", "les", "y",
]);

/** Short forms that are always written in capitals. */
const ALWAYS_CAPITALS: ReadonlySet<string> = new Set([
  "AOC", "AOP", "AVA", "BBQ", "BLT", "DOC", "DOCG", "IGP", "IGT", "IPA", "LBV", "NV", "NY", "NYC", "USA", "USDA", "VS", "VSOP", "XO",
]);

/** A Roman numeral, as in "LOUIS XIII": two or more of I, V, and X, and nothing else. */
const ROMAN_NUMERAL = /^[IVX]{2,}$/;

/** A measure after a number: "8 OZ" reads "8 oz". */
const MEASURES: ReadonlySet<string> = new Set(["cl", "g", "kg", "l", "lb", "lbs", "ml", "oz", "pc", "pcs"]);

const HAS_SMALL_LETTER = /\p{Ll}/u;
const HAS_LETTER = /\p{L}/u;
const IS_NUMBER = /^\d[\d.,/]*$/;
/** Where a word breaks into pieces that each start with a capital: a hyphen or a slash. */
const WORD_BREAK = /([-/])/;
const APOSTROPHE = /['\u2019]/;

function capitalize(piece: string): string {
  const lower = piece.toLowerCase();
  const first = lower.search(HAS_LETTER);
  return first < 0 ? lower : lower.slice(0, first) + lower.charAt(first).toUpperCase() + lower.slice(first + 1);
}

/** One piece of a word, between hyphens: "D'YQUEM", "CHEF'S", "MIGNON". */
function shownPiece(piece: string, isFirst: boolean, afterNumber: boolean): string {
  if (!HAS_LETTER.test(piece)) {
    return piece;
  }
  // "A5", "8OZ", "N.Y.": a piece with a number or a period in it is a code or a short form. Leave it as printed.
  if (/[\d.]/.test(piece)) {
    return piece;
  }
  const bare = piece.replace(/[^\p{L}]/gu, "");
  if (ALWAYS_CAPITALS.has(bare) || ROMAN_NUMERAL.test(bare)) {
    return piece;
  }
  const lower = piece.toLowerCase();
  if (afterNumber && MEASURES.has(lower)) {
    return lower;
  }
  const mark = piece.search(APOSTROPHE);
  if (mark > 0) {
    const before = piece.slice(0, mark);
    const after = piece.slice(mark + 1);
    const join = piece.charAt(mark);
    // "D'YQUEM" and "L'ERMITAGE": the short first part is small inside a name, as French writes it.
    if (before.length === 1 && after.length > 1) {
      const lead = before.toLowerCase();
      const small = (lead === "d" || lead === "l") && !isFirst;
      return `${small ? lead : before.toUpperCase()}${join}${capitalize(after)}`;
    }
    // "CHEF'S": what follows the mark stays small.
    return `${capitalize(before)}${join}${after.toLowerCase()}`;
  }
  if (!isFirst && SMALL_WORDS.has(lower)) {
    return lower;
  }
  return capitalize(piece);
}

/**
 * An item's name as the screen shows it. A name printed all in capitals
 * is shown in title case. Any other name is returned unchanged.
 */
export function shownName(name: string): string {
  if (HAS_SMALL_LETTER.test(name) || !HAS_LETTER.test(name)) {
    return name;
  }
  const words = name.split(" ");
  return words
    .map((word, index) => {
      const afterNumber = index > 0 && IS_NUMBER.test(words[index - 1] ?? "");
      return word
        .split(WORD_BREAK)
        .map((piece, at) => shownPiece(piece, index === 0 && at === 0, afterNumber))
        .join("");
    })
    .join(" ");
}

/**
 * The words to know for one part of a lesson: every sentence from its
 * items' cards, in the order the items are shown, each said once. Two
 * sentences are the same when they read the same without regard to
 * capitals or spacing.
 */
export function wordsOnce(rows: readonly { readonly wordsToKnow: string }[]): string[] {
  const seen = new Set<string>();
  const said: string[] = [];
  for (const row of rows) {
    for (const sentence of sentencesOf(row.wordsToKnow)) {
      const key = tidy(sentence).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        said.push(sentence);
      }
    }
  }
  return said;
}
