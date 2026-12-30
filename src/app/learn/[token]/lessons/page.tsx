/*
 * Location: menu-standards-app/src/app/learn/[token]/lessons/page.tsx
 *
 * Every lesson of the program, by track, at /learn/{code}/lessons: an
 * employee's Lessons tab. A manager's link lists the lessons on its
 * overview, so it has no page like this one.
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

import { readerLessonsPage, readerMetadata } from "@/components/reader/ReaderPages";
import type { LinkParams } from "@/lib/links/open-link";

export function generateMetadata({ params }: { params: LinkParams }): Promise<Metadata> {
  return readerMetadata("student", params);
}

export default function LearnLessonsPage({ params }: { params: LinkParams }) {
  return readerLessonsPage("student", params);
}
