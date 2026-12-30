/*
 * Location: menu-standards-app/src/app/learn/[token]/flashcards/page.tsx
 *
 * The flashcards on an employee's link, at /learn/{code}/flashcards.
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
  return readerMetadata("student", params);
}

export default function LearnFlashcardsPage({ params }: { params: LinkParams }) {
  return readerFlashcardsPage("student", params);
}
