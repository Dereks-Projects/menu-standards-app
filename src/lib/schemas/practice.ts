/*
 * Location: menu-standards-app/src/lib/schemas/practice.ts
 *
 * The practice tools inside a lesson (decision 81). A lesson is a written
 * piece, and after each part of it the reader practices what that part
 * taught. This file is the shape of that practice: eight tools, one palette
 * shared by food, wine, and cocktails.
 *
 *   flip     a card with a name on the front and the answer on the back
 *   match    pairs to join, such as a wine and its grape
 *   sort     cards to place under headings, such as wines under countries
 *   rank     cards to put in order, such as most expensive first
 *   spot     cards to pick out, such as every cocktail made with gin
 *   compare  two items side by side, with questions about them
 *   build    one item put together a part at a time
 *   call     a guest says something, and the server picks the answer
 *
 * Every tool here is built by code from a menu's own facts (see
 * build-practice.ts), never written by an AI, so the answers can be trusted
 * and checked (decision 74). Each tool records the menu items it came from.
 *
 * This file only describes the shape and the rules a tool must meet. It
 * does no building and touches no storage, so it stays portable.
 */

import { z } from "zod";

import { IdSchema, shortText, SourceRefSchema, TrackSchema } from "./common";
import { DetailSourceSchema } from "./menu";

/* Limits */

/** The longest text on one card, button, or row. A phone cannot hold more. */
export const PRACTICE_LABEL_MAX = 120;

/** The longest answer text: the back of a flip card, a reason, or a built result. */
export const PRACTICE_ANSWER_MAX = 240;

/** The most menu items one tool may draw on. */
export const PRACTICE_SOURCES_MAX = 24;

/** The most tools one menu may carry. */
export const PRACTICE_TOOLS_MAX = 400;

/* The palette */

export const PracticeKindSchema = z.enum(["flip", "match", "sort", "rank", "spot", "compare", "build", "call"]);

/** The name of each tool as people see it. */
export const PRACTICE_KIND_NAMES: Readonly<Record<z.infer<typeof PracticeKindSchema>, string>> = {
  flip: "Flip",
  match: "Match",
  sort: "Sort",
  rank: "Rank",
  spot: "Spot",
  compare: "Compare",
  build: "Build",
  call: "Make the call",
};

const label = shortText(PRACTICE_LABEL_MAX);
const answerText = shortText(PRACTICE_ANSWER_MAX);

/** What every tool carries, whatever its kind. */
const toolBase = {
  /** Assigned by code. The same menu always gives the same identifiers. */
  toolId: IdSchema,
  menuId: IdSchema,
  /** The menu section the tool practices, or null for the whole menu. */
  sectionId: IdSchema.nullable(),
  track: TrackSchema,
  /** A short heading, such as "Which grape?". */
  title: shortText(60),
  /** One or two plain sentences before the tool: why this matters on the floor. */
  setup: shortText(240),
  /** What to do, in one plain sentence. */
  prompt: shortText(160),
  /**
   * "printed" when every answer is printed on the menu. "known" when any
   * answer rests on wine or spirits knowledge the menu does not print
   * (decision 70), so a reviewer can see which tools to look at first.
   */
  basis: DetailSourceSchema,
  /** The menu items the tool was built from. */
  sources: z.array(SourceRefSchema).min(1).max(PRACTICE_SOURCES_MAX),
};

const FlipToolSchema = z.object({
  ...toolBase,
  kind: z.literal("flip"),
  cards: z
    .array(z.object({ front: label, back: answerText }))
    .min(2)
    .max(12),
});

const MatchToolSchema = z.object({
  ...toolBase,
  kind: z.literal("match"),
  pairs: z
    .array(z.object({ left: label, right: label }))
    .min(3)
    .max(6),
});

const SortToolSchema = z.object({
  ...toolBase,
  kind: z.literal("sort"),
  /** The headings to sort under. */
  buckets: z.array(label).min(2).max(4),
  /** Each card names its heading by position in buckets, counting from 0. */
  cards: z
    .array(z.object({ label, bucket: z.number().int().nonnegative() }))
    .min(4)
    .max(12),
});

const RankToolSchema = z.object({
  ...toolBase,
  kind: z.literal("rank"),
  /** Which end comes first in the right order. */
  order: z.enum(["highest_first", "lowest_first"]),
  /** value decides the order. shown is what the reader sees once checked, such as "$48". */
  items: z
    .array(z.object({ label, value: z.number(), shown: shortText(40) }))
    .min(3)
    .max(6),
});

const SpotToolSchema = z.object({
  ...toolBase,
  kind: z.literal("spot"),
  /** hit is true for each card the reader should pick. */
  cards: z
    .array(z.object({ label, hit: z.boolean() }))
    .min(4)
    .max(12),
});

const CompareToolSchema = z.object({
  ...toolBase,
  kind: z.literal("compare"),
  left: label,
  right: label,
  /** The facts shown side by side, such as the country of each. */
  rows: z
    .array(z.object({ label: shortText(40), left: label, right: label }))
    .min(2)
    .max(6),
  /** Each question is answered by picking one side. */
  questions: z
    .array(z.object({ prompt: shortText(160), answer: z.enum(["left", "right"]) }))
    .min(2)
    .max(4),
});

const BuildToolSchema = z.object({
  ...toolBase,
  kind: z.literal("build"),
  /** The item being built, named without giving its parts away. */
  subject: label,
  /** Each part names its right choice by position in options, counting from 0. */
  slots: z
    .array(
      z.object({
        label: shortText(40),
        options: z.array(label).min(2).max(4),
        answer: z.number().int().nonnegative(),
      }),
    )
    .min(2)
    .max(4),
  /** The finished item, shown when every part is right. */
  result: answerText,
});

const CallToolSchema = z.object({
  ...toolBase,
  kind: z.literal("call"),
  /** What the guest says. */
  guest: shortText(200),
  /** Exactly one option is right. why explains each option once picked. */
  options: z
    .array(z.object({ text: label, right: z.boolean(), why: shortText(200) }))
    .min(2)
    .max(4),
});

/* Rules a shape cannot carry */

/**
 * Lowercase, accents removed, punctuation to single spaces, so "Rosé" and
 * "ROSE" count as the same text. Exported so the code that builds tools
 * (build-practice.ts) and the rules below agree on what "the same" means.
 */
export function folded(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function allDistinct(texts: readonly string[]): boolean {
  return new Set(texts.map(folded)).size === texts.length;
}

type Problem = { readonly path: (string | number)[]; readonly message: string };

/**
 * The rules that span more than one field. A tool that breaks one could
 * show two identical cards, or have no right answer, or more than one.
 */
function crossFieldProblems(tool: z.infer<typeof PracticeShapeSchema>): Problem[] {
  const problems: Problem[] = [];
  const need = (ok: boolean, path: (string | number)[], message: string) => {
    if (!ok) {
      problems.push({ path, message });
    }
  };

  switch (tool.kind) {
    case "flip":
      need(allDistinct(tool.cards.map((card) => card.front)), ["cards"], "Every card front must be different.");
      break;
    case "match":
      need(allDistinct(tool.pairs.map((pair) => pair.left)), ["pairs"], "Every left side must be different.");
      need(allDistinct(tool.pairs.map((pair) => pair.right)), ["pairs"], "Every right side must be different.");
      break;
    case "sort":
      need(allDistinct(tool.buckets), ["buckets"], "Every heading must be different.");
      need(allDistinct(tool.cards.map((card) => card.label)), ["cards"], "Every card must be different.");
      tool.cards.forEach((card, index) => {
        need(card.bucket < tool.buckets.length, ["cards", index, "bucket"], "The card names a heading that does not exist.");
      });
      tool.buckets.forEach((_, index) => {
        need(
          tool.cards.some((card) => card.bucket === index),
          ["buckets", index],
          "Every heading needs at least one card.",
        );
      });
      break;
    case "rank":
      need(allDistinct(tool.items.map((item) => item.label)), ["items"], "Every card must be different.");
      need(
        new Set(tool.items.map((item) => item.value)).size === tool.items.length,
        ["items"],
        "No two cards may share a value, or the order has two right answers.",
      );
      break;
    case "spot":
      need(allDistinct(tool.cards.map((card) => card.label)), ["cards"], "Every card must be different.");
      need(
        tool.cards.some((card) => card.hit),
        ["cards"],
        "At least one card must be right.",
      );
      need(
        tool.cards.some((card) => !card.hit),
        ["cards"],
        "At least one card must be wrong.",
      );
      break;
    case "compare":
      need(folded(tool.left) !== folded(tool.right), ["right"], "The two sides must be different.");
      break;
    case "build":
      tool.slots.forEach((slot, index) => {
        need(allDistinct(slot.options), ["slots", index, "options"], "Every choice must be different.");
        need(slot.answer < slot.options.length, ["slots", index, "answer"], "The answer names a choice that does not exist.");
      });
      break;
    case "call":
      need(allDistinct(tool.options.map((option) => option.text)), ["options"], "Every option must be different.");
      need(tool.options.filter((option) => option.right).length === 1, ["options"], "Exactly one option must be right.");
      break;
  }
  return problems;
}

const PracticeShapeSchema = z.discriminatedUnion("kind", [
  FlipToolSchema,
  MatchToolSchema,
  SortToolSchema,
  RankToolSchema,
  SpotToolSchema,
  CompareToolSchema,
  BuildToolSchema,
  CallToolSchema,
]);

/** One practice tool, with every rule checked. */
export const PracticeToolSchema = PracticeShapeSchema.superRefine((tool, context) => {
  for (const problem of crossFieldProblems(tool)) {
    context.addIssue({ code: "custom", path: problem.path, message: problem.message });
  }
});

/** Every tool built for one menu. */
export const PracticeToolsSchema = z.array(PracticeToolSchema).max(PRACTICE_TOOLS_MAX);

export type PracticeKind = z.infer<typeof PracticeKindSchema>;
export type PracticeTool = z.infer<typeof PracticeToolSchema>;
export type FlipTool = Extract<PracticeTool, { kind: "flip" }>;
export type MatchTool = Extract<PracticeTool, { kind: "match" }>;
export type SortTool = Extract<PracticeTool, { kind: "sort" }>;
export type RankTool = Extract<PracticeTool, { kind: "rank" }>;
export type SpotTool = Extract<PracticeTool, { kind: "spot" }>;
export type CompareTool = Extract<PracticeTool, { kind: "compare" }>;
export type BuildTool = Extract<PracticeTool, { kind: "build" }>;
export type CallTool = Extract<PracticeTool, { kind: "call" }>;