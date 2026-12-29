/*
 * Location: menu-standards-app/src/lib/engine/plain.ts
 *
 * The plain standard, checked by code (decision 82). Everything staff read
 * is written for a working server, often reading in a second language, on a
 * phone, before a shift. An AI step is asked to write that way, and this
 * file checks that it did, so the standard never rests on a prompt alone.
 *
 * What is checked here, for any text an AI step writes for staff:
 * - no sentence runs past 32 words. This is a cap and not a target: the
 *   writer is trusted to judge length (decision 101),
 * - no dashes join phrases,
 * - no allergen or diet claims. Allergens come only from the menus and the
 *   chef, and code copies them (decisions 11 and 49),
 * - no web address, email address, or phone number,
 * - no exclamation points and no emoji,
 * - every price written with a dollar sign is a price the menu prints for
 *   the items being taught.
 *
 * Two kinds of problem (decision 95):
 * - "stop": the text says something it must not, or is not there at all.
 *   A price the menu does not print, an allergen or diet claim, an address,
 *   a phone number, or empty text. Staff never see text with one of these.
 * - "style": the text is true and safe but does not read the way it
 *   should. A long sentence, a dash, an exclamation point, an emoji. The
 *   writer is sent back once to fix it. If it is still there, the text is
 *   kept and the miss is listed for the Admin. A style miss never costs a
 *   lesson.
 *
 * How a sentence is counted (decision 95): an item's full name counts as
 * one word. The writer must give every name in full, and a wine's name can
 * run to eight words, so counting each word of a name left no room to say
 * anything about two wines in one sentence.
 *
 * A lesson adds rules of its own on top of these, such as what an item's
 * line may say. Those live with the lesson (src/lib/engine/lessons.ts).
 *
 * What is not checked yet: that each trade word is explained before it is
 * used. That check needs the glossary, which is not built.
 *
 * The dash, allergen, address, and phone patterns are the same ones the
 * synopsis check uses in src/lib/engine/plan.ts, so one rule reads the same
 * everywhere.
 *
 * Like the rest of the engine, this file never touches storage and uses no
 * AI.
 */

/**
 * The most words one sentence may hold. A cap, not a target (decision 101).
 * It was 16, and the lessons came out as strings of flat definitions. A
 * sentence that teaches a word inside a thought about a dish or a wine
 * needs room, so the cap now only catches a sentence that has lost its
 * reader.
 */
export const SENTENCE_WORDS_MAX = 32;

/** The most problems of one kind reported for one piece of text. */
const MAX_PROBLEMS_EACH = 3;

/** Dashes used to join phrases: hyphen-like dashes, and a hyphen with spaces around it. */
const DASH_PATTERN = /[\u2012-\u2015\u2212]|\s-\s|--/;

/** Allergen and diet claims, which belong to the menus and the chef, never to an AI step. */
const ALLERGEN_PATTERN = /allerg|gluten[\s-]?free|dairy[\s-]?free|nut[\s-]?free|\bfree of\b|\bsafe for\b|\bvegan\b|\bvegetarian\b|\bceliac\b/i;

/** Web addresses, email addresses, and phone numbers, which never belong in text an AI writes for staff. */
const ADDRESS_PATTERN = /https?:\/\/|\bwww\.|[\w.+-]+@[\w-]+\.|\b[\w-]+\.(?:com|net|org|io|ai|co|us)\b/i;
const PHONE_PATTERN = /\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/;

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

/**
 * Stands in for an item's name while sentences are split and counted. A
 * character from Unicode's private use area, which no menu and no writer
 * has a reason to use.
 */
const NAME_MARK = "\uE000";
const MARKED_NAME = /\uE000(\d+)\uE000/g;

/** A price as written: "$48", "$12.50", or "48 dollars". */
const PRICE_PATTERN = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s?(?:dollars|usd)\b/gi;

/** Collapses spacing and removes control characters, so stored text is tidy whoever wrote it. */
export function tidy(text: string): string {
  return text
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The sentences in a piece of text. A sentence ends at a period, question
 * mark, or exclamation point, then any closing quotation mark or bracket,
 * then a space. So words a server says to a guest, written in quotation
 * marks, end where they end. A sentence that closes with a quotation mark
 * used to run on into the next one and be counted as one long sentence.
 */
export function sentencesOf(text: string): string[] {
  return tidy(text)
    .split(/(?<=[.!?]["'\u201D\u2019)\]]*)\s+/)
    .filter((sentence) => sentence.length > 0);
}

/** Words are counted the way a reader meets them: anything between spaces that holds a letter or a number. */
export function wordCount(sentence: string): number {
  return sentence.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/**
 * One pattern that finds any of these item names in a sentence, whatever
 * the capital letters, longest name first. Null when there are no names.
 * Menu text is untrusted, so each name is matched as plain text: every
 * character that means something in a pattern is escaped first.
 */
export function nameFinder(names: readonly string[]): RegExp | null {
  const unique = [...new Set(names.map(tidy).filter((name) => name.length > 0))].sort((a, b) => b.length - a.length);
  if (unique.length === 0) {
    return null;
  }
  const plain = unique.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${plain.join("|")})(?![\\p{L}\\p{N}])`, "giu");
}

/**
 * The sentences in a piece of text, each with its length in words, where an
 * item's full name counts as one word (decision 95). Names are set aside
 * before the text is split, so a period inside a name, as in "Howell Mtn.",
 * does not end a sentence.
 */
export function countedSentences(text: string, names: RegExp | null): { text: string; words: number }[] {
  const clean = tidy(text).split(NAME_MARK).join("");
  const found: string[] = [];
  const marked =
    names === null
      ? clean
      : clean.replace(names, (name) => {
          found.push(name);
          return `${NAME_MARK}${found.length - 1}${NAME_MARK}`;
        });
  return sentencesOf(marked).map((sentence) => ({
    text: sentence.replace(MARKED_NAME, (_mark, index: string) => found[Number(index)] ?? ""),
    words: wordCount(sentence),
  }));
}

/** Every price written in a piece of text, as written: the "$3" and the "$7" in "$3 each, or $7 for three". */
export function pricesIn(text: string): string[] {
  return [...text.matchAll(PRICE_PATTERN)].map((match) => match[0]);
}

/** Every number in a piece of text, such as the 3 and the 7 in "3 EACH, OR 3 FOR 7". */
export function numbersIn(text: string): number[] {
  return (text.match(/\d[\d,]*(?:\.\d{1,2})?/g) ?? []).map((found) => Number(found.replace(/,/g, ""))).filter(Number.isFinite);
}

/**
 * True when text mentions allergens or diets. Staff never read such a
 * claim in writing, whoever wrote it: an AI step, or a person fixing a
 * flagged line (decision 106). Allergens come only from the menus and the
 * chef, and code copies them (decisions 11 and 49).
 */
export function claimsAllergenOrDiet(text: string): boolean {
  return ALLERGEN_PATTERN.test(text);
}

/** True when text holds a web address, an email address, or a phone number. */
export function givesAddressOrPhone(text: string): boolean {
  return ADDRESS_PATTERN.test(text) || PHONE_PATTERN.test(text);
}

/** How much a problem matters. See the top of this file. */
export type ProblemKind = "stop" | "style";

/** One problem with a piece of text, as a sentence the writer can act on. */
export type WritingProblem = { readonly kind: ProblemKind; readonly text: string };

export type PlainRules = {
  /** The prices the text may give: the menu's own prices for the items being taught. */
  readonly allowedPrices: ReadonlySet<number>;
  /** Finds the item names the writer was given (nameFinder). Each counts as one word in a sentence. Null when there are none. */
  readonly names: RegExp | null;
};

/**
 * Problems with one piece of text an AI step wrote for staff, each one a
 * sentence the step can act on, marked "stop" or "style". An empty list
 * means the text is fine. "where" names the text, such as "Part 2,
 * paragraph 1".
 */
export function plainProblems(text: string, where: string, rules: PlainRules): WritingProblem[] {
  if (text.length === 0) {
    return [{ kind: "stop", text: `${where} is empty.` }];
  }
  const problems: WritingProblem[] = [];
  const stop = (problem: string) => problems.push({ kind: "stop", text: problem });
  const style = (problem: string) => problems.push({ kind: "style", text: problem });

  const long = countedSentences(text, rules.names).filter((sentence) => sentence.words > SENTENCE_WORDS_MAX);
  for (const sentence of long.slice(0, MAX_PROBLEMS_EACH)) {
    const counted = `${where}: this sentence has ${sentence.words} words, with an item's full name counted as one`;
    style(`${counted}. Keep every sentence to ${SENTENCE_WORDS_MAX} words or fewer by splitting it in two: "${sentence.text}"`);
  }
  if (DASH_PATTERN.test(text)) {
    style(`${where} joins phrases with a dash. Use a comma or a new sentence instead.`);
  }
  if (claimsAllergenOrDiet(text)) {
    stop(`${where} mentions allergens or diets. Leave them out. The program shows allergens from the menu itself.`);
  }
  if (givesAddressOrPhone(text)) {
    stop(`${where} contains a web address, an email address, or a phone number. Leave it out.`);
  }
  if (text.includes("!") || EMOJI_PATTERN.test(text)) {
    style(`${where} uses an exclamation point or an emoji. Use neither.`);
  }

  const unknown = new Set<string>();
  for (const match of text.matchAll(PRICE_PATTERN)) {
    const written = match[1] ?? match[2] ?? "";
    const amount = Number(written.replace(/,/g, ""));
    if (!rules.allowedPrices.has(amount)) {
      unknown.add(match[0]);
    }
  }
  for (const price of [...unknown].slice(0, MAX_PROBLEMS_EACH)) {
    stop(`${where} gives the price "${price}", which the brief does not give for this lesson. Write only prices the brief gives.`);
  }

  return problems;
}
