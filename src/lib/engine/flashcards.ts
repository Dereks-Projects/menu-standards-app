/*
 * Location: menu-standards-app/src/lib/engine/flashcards.ts
 *
 * Flashcards: one card for each key term the reader found on the menus
 * (decision 97). The front is the word as the menu prints it. The back says
 * what it means. The card also lists the items the word appears on.
 *
 * This file does everything that needs no AI:
 * 1. Finds the words to make cards for. A word gets a card only when it
 *    sits on an item a lesson teaches, so a card never practices something
 *    nobody was taught. An allergen never gets a card: allergens come from
 *    the menu and the chef, not from study cards (decision 11).
 * 2. Decides where each back comes from:
 *    - The word is an item's own name: the back is that item's plain line
 *      from its lesson. It was already written and checked, so nothing new
 *      is written.
 *    - The word is a house word: the back is the manager's answer from the
 *      plan. With no answer there is no card, because house content is
 *      never invented (decision 83). The word is reported as waiting.
 *    - Any other word: the flashcard writer (AI) writes the back from trade
 *      knowledge (write-flashcards.ts).
 * 3. Writes the brief the flashcard writer works from, and judges what
 *    comes back, one card at a time (ask-list.ts).
 *
 * What a written back must be: true to trade knowledge, with no price, no
 * allergen or diet claim, and no address. Those stop a card. One or two
 * short sentences that do not repeat the word is the target, and missing
 * it is a style miss that never costs a card (decision 95).
 *
 * Menu text is untrusted input. Nothing here runs or obeys it: text is
 * only compared, counted, and copied as text. The brief hands it to the
 * writer as data, under instructions that say so (build-flashcards.md).
 *
 * Like the rest of the engine, this file never touches storage.
 */

import { z } from "zod";

import type { Judged } from "@/lib/engine/ask-list";
import type { HouseWord } from "@/lib/engine/lessons";
import { hash32 } from "@/lib/engine/menu-facts";
import { countedSentences, nameFinder, numbersIn, plainProblems, pricesIn, tidy } from "@/lib/engine/plain";
import type { SourceRef, TermKind, Track } from "@/lib/schemas/common";
import type { Menu } from "@/lib/schemas/menu";
import { folded } from "@/lib/schemas/practice";
import {
  CARD_BACK_MAX,
  CARD_SEEN_ON_MAX,
  type CardBasis,
  type Flashcard,
  FlashcardSchema,
  FLASHCARDS_MAX,
  type Lesson,
  lessonRows,
} from "@/lib/schemas/program";

/* Settings */

/** How many words go to the writer in one request. Small enough to judge and correct in one go. */
export const CARDS_EACH_REQUEST = 40;

/** A back the writer wrote is one or two sentences. More is a style miss. */
const BACK_SENTENCES_TARGET = 2;

/** How each kind of word is named in the brief, in plain words. Allergens are absent: they get no card. */
const KIND_NAMES: Readonly<Record<Exclude<TermKind, "allergen">, string>> = {
  dish: "a dish",
  ingredient: "an ingredient",
  technique: "a cooking word",
  grape: "a grape",
  region: "a place",
  producer: "a producer",
  style: "a style",
  spirit: "a spirit or a brand of one",
  modifier: "a word on the menu",
  cocktail: "a mixed drink",
  other: "a word on the menu",
};

/* Planning the cards */

/** One card the flashcard writer must write the back of. */
export type CardPlan = {
  readonly cardId: string;
  readonly track: Track;
  readonly termId: string;
  readonly kind: Exclude<TermKind, "allergen">;
  /** The word as the menu prints it. */
  readonly front: string;
  /** The items the word appears on, by the names their lessons use. */
  readonly seenOn: readonly string[];
  readonly sources: readonly SourceRef[];
  /** What the menu prints under those items, to help the writer. Never shown on the card. */
  readonly printed: readonly string[];
  /** Where the card sits when cards are put in the order the lessons teach. */
  readonly order: number;
};

/** A finished card, with where it sits in the order the lessons teach. */
export type PlacedCard = { readonly card: Flashcard; readonly order: number };

/** A house word with no answer from the manager yet, so it has no card. */
export type WaitingWord = { readonly word: string; readonly question: string | null };

export type FlashcardPlan = {
  /** Cards that need no writing: an item's own name, or a house word the manager answered. */
  readonly ready: readonly PlacedCard[];
  /** Cards whose back the flashcard writer supplies. */
  readonly toWrite: readonly CardPlan[];
  readonly waiting: readonly WaitingWord[];
  /** What could not become a card, and why, in words for the person running the build. */
  readonly leftOut: readonly string[];
};

type Gathered = {
  readonly track: Track;
  readonly termId: string;
  readonly kind: Exclude<TermKind, "allergen">;
  readonly house: boolean;
  readonly front: string;
  readonly menuIds: Set<string>;
  readonly rows: { readonly menuId: string; readonly itemId: string; readonly name: string; readonly printedName: string }[];
  readonly lines: Map<string, string>;
  readonly printed: string[];
  order: number;
};

function cardIdFor(track: Track, termId: string): string {
  return `card-${hash32(`${track}|${termId}`).toString(36)}`;
}

/**
 * Works out every flashcard these lessons call for. The house words carry
 * the manager's answers from the plan; without them, every house word
 * waits.
 */
export function planFlashcards(menus: readonly Menu[], lessons: readonly Lesson[], houseWords: readonly HouseWord[]): FlashcardPlan {
  // Every item a lesson teaches, with its place in the order taught.
  const taught = new Map<string, { name: string; printedName: string; printedLine: string; line: string; track: Track; at: number }>();
  let at = 0;
  for (const lesson of lessons) {
    for (const row of lessonRows(lesson)) {
      taught.set(`${row.menuId}|${row.itemId}`, {
        name: row.name,
        printedName: row.printed.name,
        printedLine: row.printed.description,
        line: row.plainLine,
        track: row.track,
        at,
      });
      at += 1;
    }
  }

  // Each word once on a track, however many menus and items it appears on.
  const gathered = new Map<string, Gathered>();
  for (const menu of menus) {
    const terms = new Map(menu.terms.map((term) => [term.termId, term]));
    for (const item of menu.sections.flatMap((section) => section.items)) {
      const row = taught.get(`${menu.menuId}|${item.itemId}`);
      if (row === undefined) {
        continue;
      }
      for (const termId of item.termIds) {
        const term = terms.get(termId);
        if (term === undefined || term.kind === "allergen") {
          continue;
        }
        const key = `${row.track}|${termId}`;
        const word = gathered.get(key) ?? {
          track: row.track,
          termId,
          kind: term.kind,
          house: term.origin === "house",
          front: tidy(term.text),
          menuIds: new Set<string>(),
          rows: [],
          lines: new Map<string, string>(),
          printed: [],
          order: row.at,
        };
        word.menuIds.add(menu.menuId);
        word.order = Math.min(word.order, row.at);
        if (word.rows.length < CARD_SEEN_ON_MAX && !word.rows.some((seen) => seen.menuId === menu.menuId && seen.itemId === item.itemId)) {
          word.rows.push({ menuId: menu.menuId, itemId: item.itemId, name: row.name, printedName: row.printedName });
          word.lines.set(folded(row.printedName), row.line);
          if (row.printedLine.length > 0) {
            word.printed.push(tidy(row.printedLine));
          }
        }
        gathered.set(key, word);
      }
    }
  }

  const answers = new Map(houseWords.map((word) => [`${word.menuId}|${word.termId}`, word]));
  const ready: PlacedCard[] = [];
  const toWrite: CardPlan[] = [];
  const waiting: WaitingWord[] = [];
  const leftOut: string[] = [];

  const words = [...gathered.values()].sort((a, b) => a.order - b.order);
  if (words.length > FLASHCARDS_MAX) {
    leftOut.push(`${words.length - FLASHCARDS_MAX} words got no card: a program holds ${FLASHCARDS_MAX} flashcards at most.`);
  }
  for (const word of words.slice(0, FLASHCARDS_MAX)) {
    const base = {
      cardId: cardIdFor(word.track, word.termId),
      track: word.track,
      termId: word.termId,
      kind: word.kind,
      front: word.front,
      seenOn: [...new Set(word.rows.map((row) => row.name))],
      sources: word.rows.map((row) => ({ kind: "menu_item" as const, id: row.itemId, menuId: row.menuId })),
    };
    const finish = (back: string, basis: CardBasis) => {
      const card = FlashcardSchema.safeParse({ ...base, back: tidy(back), basis });
      if (card.success) {
        ready.push({ card: card.data, order: word.order });
      } else {
        leftOut.push(`"${word.front}" got no card: ${card.error.issues[0]?.message ?? "it does not fit a flashcard"}.`);
      }
    };

    // The word is an item's own name: its lesson already says what it is.
    const ownLine = word.lines.get(folded(word.front));
    if (ownLine !== undefined) {
      finish(ownLine, "lesson");
      continue;
    }
    if (word.house) {
      const found = [...word.menuIds].map((menuId) => answers.get(`${menuId}|${word.termId}`)).filter((entry) => entry !== undefined);
      const answered = found.find((entry) => entry.answer !== null);
      if (answered !== undefined && answered.answer !== null) {
        finish(answered.answer, "manager");
      } else {
        waiting.push({ word: word.front, question: found[0]?.question ?? null });
      }
      continue;
    }
    toWrite.push({ ...base, printed: word.printed, order: word.order });
  }

  return { ready, toWrite, waiting, leftOut };
}

/* The brief the flashcard writer works from */

/** Everything the flashcard writer is given for one group of words. Words are numbered so the answer can point at them. */
export function flashcardBrief(plans: readonly CardPlan[]): string {
  const lines = [`WORDS TO EXPLAIN: ${plans.length}`];
  plans.forEach((plan, index) => {
    lines.push("", `[${index + 1}] ${plan.front}`);
    lines.push(`    It is ${KIND_NAMES[plan.kind]}.`);
    lines.push(`    On the menu with: ${plan.seenOn.join("; ")}`);
    if (plan.printed.length > 0) {
      lines.push(`    The menu prints: ${plan.printed.map((text) => `"${text}"`).join(" | ")}`);
    }
  });
  return lines.join("\n");
}

/** What the flashcard writer returns. Limits are enforced in code, since strict mode cannot carry them. */
export const FlashcardWritingSchema = z.object({
  cards: z.array(z.object({ word: z.number(), back: z.string() })),
});

export type FlashcardWriting = z.infer<typeof FlashcardWritingSchema>;

/**
 * Judges the backs the writer returned for one group of words, one card at
 * a time. An empty back means the writer did not know the word: it gets no
 * card, and the writer is not sent back for it (decision 87).
 */
export function judgeCards(plans: readonly CardPlan[], answer: FlashcardWriting): Judged<PlacedCard>[] {
  return answer.cards.map((entry) => {
    const plan = plans[entry.word - 1];
    if (plan === undefined) {
      return { number: entry.word, value: null, stops: [], styles: [] };
    }
    const where = `Card ${entry.word}`;
    const back = tidy(entry.back);
    if (back.length === 0) {
      return { number: entry.word, value: null, stops: [], styles: [], declined: "The writer did not know this word." };
    }

    const stops: string[] = [];
    const styles: string[] = [];
    // A card never gives a price, whether the menu prints that price or not. That rule is stated here in a card's own
    // words, so the plain check is told every price in the back is known and does not report it a second time.
    const written = pricesIn(back);
    if (written.length > 0) {
      stops.push(`${where} gives a price. A card never gives a price. Leave it out.`);
    }
    // The word and the items it is on each count as one word in a sentence.
    const rules = { allowedPrices: new Set(written.flatMap(numbersIn)), names: nameFinder([plan.front, ...plan.seenOn]) };
    for (const problem of plainProblems(back, where, rules)) {
      (problem.kind === "stop" ? stops : styles).push(problem.text);
    }
    if (folded(back).startsWith(folded(plan.front))) {
      styles.push(`${where} opens with the word itself. The front already shows it. Start with what it is.`);
    }
    if (back.length > CARD_BACK_MAX) {
      stops.push(`${where} is ${back.length} characters. Keep the back to ${BACK_SENTENCES_TARGET} short sentences.`);
    } else if (countedSentences(back, rules.names).length > BACK_SENTENCES_TARGET) {
      styles.push(`${where} has more than ${BACK_SENTENCES_TARGET} sentences. Keep the back to ${BACK_SENTENCES_TARGET}.`);
    }
    if (stops.length > 0) {
      return { number: entry.word, value: null, stops, styles };
    }

    const card = FlashcardSchema.safeParse({
      cardId: plan.cardId,
      track: plan.track,
      termId: plan.termId,
      kind: plan.kind,
      front: plan.front,
      back,
      basis: "writer",
      seenOn: plan.seenOn,
      sources: plan.sources,
    });
    if (!card.success) {
      return { number: entry.word, value: null, stops: [`${where}: ${card.error.issues[0]?.message ?? "it does not fit a flashcard"}.`], styles };
    }
    return { number: entry.word, value: { card: card.data, order: plan.order }, stops, styles };
  });
}
