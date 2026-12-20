/*
 * Location: menu-standards-app/src/components/formats/FlashcardDeck.tsx
 *
 * The flashcards: one card for each key word on the menus (decision 97).
 * The front is the word. The back says what it means in plain words, and
 * names the menu items it is on.
 *
 * The deck can be narrowed to food or beverage, and to one kind of word,
 * such as grapes or producers. Cards come in the order the lessons teach
 * them, and Shuffle mixes them.
 *
 * Nothing is sent anywhere and nothing is recorded. The app is static
 * (decision 88), so the deck starts fresh on every visit.
 */

"use client";

import { useState } from "react";

import type { TermKind, Track } from "@/lib/schemas/common";

import styles from "./Formats.module.css";

/** One card, as the screen needs it. The rest of the card's record stays on the server. */
export type DeckCard = {
  readonly cardId: string;
  readonly track: Track;
  readonly kind: TermKind;
  readonly front: string;
  readonly back: string;
  /** The menu items the word is on. */
  readonly seenOn: readonly string[];
};

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food",
  beverage: "Beverage",
};

/** Each kind of word, as people see it, in the order the chips are shown. */
const KIND_LABELS: Readonly<Record<TermKind, string>> = {
  dish: "Dishes",
  ingredient: "Ingredients",
  technique: "Techniques",
  allergen: "Allergens",
  grape: "Grapes",
  region: "Places",
  producer: "Producers",
  style: "Styles",
  spirit: "Spirits",
  cocktail: "Cocktails",
  modifier: "Label words",
  other: "Other words",
};

const KIND_ORDER = Object.keys(KIND_LABELS) as TermKind[];
const TRACK_ORDER: readonly Track[] = ["food", "beverage"];

type Chip<T extends string> = { readonly value: T | "all"; readonly label: string };

function Chips<T extends string>({
  legend,
  chips,
  value,
  onPick,
}: {
  readonly legend: string;
  readonly chips: readonly Chip<T>[];
  readonly value: T | "all";
  readonly onPick: (value: T | "all") => void;
}) {
  return (
    <div className={styles.chips} role="group" aria-label={legend}>
      {chips.map((chip) => (
        <button
          key={chip.value}
          type="button"
          className={styles.chip}
          aria-pressed={chip.value === value}
          onClick={() => onPick(chip.value)}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}

export function FlashcardDeck({ cards }: { readonly cards: readonly DeckCard[] }) {
  const [track, setTrack] = useState<Track | "all">("all");
  const [kind, setKind] = useState<TermKind | "all">("all");
  /** The cards' identifiers in the order they are shown. Null means the order the lessons teach them. */
  const [mixed, setMixed] = useState<readonly string[] | null>(null);
  const [position, setPosition] = useState(0);
  const [turned, setTurned] = useState(false);

  const ordered = mixed === null ? cards : mixed.flatMap((cardId) => cards.find((card) => card.cardId === cardId) ?? []);
  const inTrack = ordered.filter((card) => track === "all" || card.track === track);
  const shown = inTrack.filter((card) => kind === "all" || card.kind === kind);
  const card = shown[Math.min(position, Math.max(shown.length - 1, 0))];

  const tracks = TRACK_ORDER.filter((entry) => cards.some((candidate) => candidate.track === entry));
  const kinds = KIND_ORDER.filter((entry) => inTrack.some((candidate) => candidate.kind === entry));

  const restart = () => {
    setPosition(0);
    setTurned(false);
  };
  const move = (step: number) => {
    setPosition((current) => (Math.min(current, shown.length - 1) + step + shown.length) % shown.length);
    setTurned(false);
  };
  const shuffle = () => {
    // Chance is used only here, in answer to a tap, so the page itself always draws the same way.
    const order = cards.map((entry) => entry.cardId);
    for (let index = order.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      const held = order[index];
      const other = order[swap];
      if (held !== undefined && other !== undefined) {
        order[index] = other;
        order[swap] = held;
      }
    }
    setMixed(order);
    restart();
  };

  return (
    <div className={styles.deck}>
      {tracks.length > 1 && (
        <Chips
          legend="Track"
          chips={[{ value: "all", label: "All" }, ...tracks.map((entry) => ({ value: entry, label: TRACK_LABELS[entry] }))]}
          value={track}
          onPick={(value) => {
            setTrack(value);
            setKind("all");
            restart();
          }}
        />
      )}
      {kinds.length > 1 && (
        <Chips
          legend="Kind of word"
          chips={[{ value: "all", label: "All kinds" }, ...kinds.map((entry) => ({ value: entry, label: KIND_LABELS[entry] }))]}
          value={kind}
          onPick={(value) => {
            setKind(value);
            restart();
          }}
        />
      )}

      {card === undefined ? (
        <p className={styles.hint}>No cards here.</p>
      ) : (
        <>
          <button
            type="button"
            className={`${styles.flipCard} ${styles.flipCardTall} ${turned ? styles.flipCardBack : ""}`}
            onClick={() => setTurned((current) => !current)}
          >
            <span className={styles.flipSide}>{turned ? "What it means" : "Tap to turn over"}</span>
            <span className={styles.flipText}>{turned ? card.back : card.front}</span>
            {turned && card.seenOn.length > 0 && <span className={styles.flipFoot}>On the menu: {card.seenOn.join(", ")}</span>}
          </button>
          <div className={styles.stepper}>
            <button type="button" className={styles.smallButton} onClick={() => move(-1)}>
              Back
            </button>
            <span className={styles.count}>
              Card {Math.min(position, shown.length - 1) + 1} of {shown.length}
            </span>
            <button type="button" className={styles.smallButton} onClick={() => move(1)}>
              Next
            </button>
          </div>
          <div className={styles.deckTools}>
            <button type="button" className={styles.textButton} onClick={shuffle}>
              Shuffle
            </button>
            {mixed !== null && (
              <button
                type="button"
                className={styles.textButton}
                onClick={() => {
                  setMixed(null);
                  restart();
                }}
              >
                Back to lesson order
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
