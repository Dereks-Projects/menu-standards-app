/*
 * Location: menu-standards-app/src/lib/engine/plain.ts
 *
 * The plain standard, checked by code (decision 82). Everything staff read
 * is written for a working server, often reading in a second language, on a
 * phone, before a shift. An AI step is asked to write that way, and this
 * file checks that it did, so the standard never rests on a prompt alone.
 *
 * What is checked here, for any text an AI step writes for staff:
 * - no sentence runs past 16 words,
 * - no dashes join phrases,
 * - no allergen or diet claims. Allergens come only from the menus and the
 *   chef, and code copies them (decisions 11 and 49),
 * - no web address, email address, or phone number,
 * - no exclamation points and no emoji,
 * - every price written with a dollar sign is a price the menu prints for
 *   the items being taught.
 *
 * A lesson adds rules of its own on top of these, such as how many prices
 * one part may give. Those live with the lesson (src/lib/engine/lessons.ts).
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

/** The most words one sentence may hold. The approved lessons average 7 to 8 (decision 82). */
export const SENTENCE_WORDS_MAX = 16;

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

/** A price as written: "$48", "$12.50", or "48 dollars". */
const PRICE_PATTERN = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s?(?:dollars|usd)\b/gi;

/** Collapses spacing and removes control characters, so stored text is tidy whoever wrote it. */
export function tidy(text: string): string {
  return text
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The sentences in a piece of text. A sentence ends at a period, question mark, or exclamation point followed by a space. */
export function sentencesOf(text: string): string[] {
  return tidy(text)
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence.length > 0);
}

/** Words are counted the way a reader meets them: anything between spaces that holds a letter or a number. */
export function wordCount(sentence: string): number {
  return sentence.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** Every price written in a piece of text, as written: the "$3" and the "$7" in "$3 each, or $7 for three". */
export function pricesIn(text: string): string[] {
  return [...text.matchAll(PRICE_PATTERN)].map((match) => match[0]);
}

/** Every number in a piece of text, such as the 3 and the 7 in "3 EACH, OR 3 FOR 7". */
export function numbersIn(text: string): number[] {
  return (text.match(/\d[\d,]*(?:\.\d{1,2})?/g) ?? []).map((found) => Number(found.replace(/,/g, ""))).filter(Number.isFinite);
}

export type PlainRules = {
  /** The prices the text may give: the menu's own prices for the items being taught. */
  readonly allowedPrices: ReadonlySet<number>;
};

/**
 * Problems with one piece of text an AI step wrote for staff, each one a
 * sentence the step can act on. An empty list means the text is fine.
 * "where" names the text, such as "Part 2, paragraph 1".
 */
export function plainProblems(text: string, where: string, rules: PlainRules): string[] {
  const problems: string[] = [];
  if (text.length === 0) {
    return [`${where} is empty.`];
  }

  const long = sentencesOf(text).filter((sentence) => wordCount(sentence) > SENTENCE_WORDS_MAX);
  for (const sentence of long.slice(0, MAX_PROBLEMS_EACH)) {
    const advice = `Keep every sentence to ${SENTENCE_WORDS_MAX} words or fewer by splitting it in two`;
    problems.push(`${where}: this sentence has ${wordCount(sentence)} words. ${advice}: "${sentence}"`);
  }
  if (DASH_PATTERN.test(text)) {
    problems.push(`${where} joins phrases with a dash. Use a comma or a new sentence instead.`);
  }
  if (ALLERGEN_PATTERN.test(text)) {
    problems.push(`${where} mentions allergens or diets. Leave them out. The program shows allergens from the menu itself.`);
  }
  if (ADDRESS_PATTERN.test(text) || PHONE_PATTERN.test(text)) {
    problems.push(`${where} contains a web address, an email address, or a phone number. Leave it out.`);
  }
  if (text.includes("!") || EMOJI_PATTERN.test(text)) {
    problems.push(`${where} uses an exclamation point or an emoji. Use neither.`);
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
    problems.push(`${where} gives the price "${price}", which the brief does not give for this lesson. Write only prices the brief gives.`);
  }

  return problems;
}