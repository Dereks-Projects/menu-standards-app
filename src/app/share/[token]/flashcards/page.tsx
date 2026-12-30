/*
 * Location: menu-standards-app/src/app/share/[token]/flashcards/page.tsx
 *
 * The flashcards on a manager's link, at /share/{code}/flashcards.
 *
 * This address is on the open list (src/lib/auth/access.ts), so the
 * password gate lets it through. The code in the address is its only
 * lock, and it is checked in src/lib/links/open-link.ts before anything is
 * drawn. A wrong code, a canceled link, and an expired one all get the
 * same message.
 *
 * What it draws is in src/components/reader/ReaderPages.tsx, which an
 * employee's link and a manager's link share. This file only says whose
 * link this is. The page is read only.
 */

import type { Metadata } from "next";

import { readerFlashcardsPage, readerMetadata } from "@/components/reader/ReaderPages";
import type { LinkParams } from "@/lib/links/open-link";

export function generateMetadata({ params }: { params: LinkParams }): Promise<Metadata> {
  return readerMetadata("manager", params);
}

export default function ShareFlashcardsPage({ params }: { params: LinkParams }) {
  return readerFlashcardsPage("manager", params);
}
