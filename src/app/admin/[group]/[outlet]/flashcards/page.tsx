/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/flashcards/page.tsx
 *
 * The Flashcards tab of the Program screen (decision 109), at
 * /admin/{group}/{outlet}/flashcards: the deck a link shows the team. The
 * deck itself is src/components/formats/FlashcardDeck.tsx.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. This page only reads, and sends the
 * browser only what a card shows: its word, its meaning, its kind, and the
 * menu items it is on.
 */

import type { Metadata } from "next";

import { type DeckCard, FlashcardDeck } from "@/components/formats/FlashcardDeck";
import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Flashcards",
};

export default async function FlashcardsPage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "/flashcards");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Flashcards" state={loaded.state} />;
  }
  const cards: DeckCard[] = loaded.program.flashcards.map((card) => ({
    cardId: card.cardId,
    track: card.track,
    kind: card.kind,
    front: card.front,
    back: card.back,
    seenOn: card.seenOn,
  }));

  return (
    <ProgramFrame outlet={outlet} current="flashcards" title="Flashcards">
      <p className={styles.lead}>One card for each key word on the menus. Say what it means, then turn the card over.</p>
      <FlashcardDeck cards={cards} />
    </ProgramFrame>
  );
}
