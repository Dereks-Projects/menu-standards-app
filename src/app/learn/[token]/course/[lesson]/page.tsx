/*
 * Location: menu-standards-app/src/app/learn/[token]/course/[lesson]/page.tsx
 *
 * One lesson on an employee's link, at /learn/{code}/course/{lesson}. The
 * lesson is laid out by src/components/formats/LessonView.tsx, the same
 * piece the Admin's screens use.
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

import { type LessonLinkParams, readerLessonPage, readerMetadata } from "@/components/reader/ReaderPages";

export function generateMetadata({ params }: { params: LessonLinkParams }): Promise<Metadata> {
  return readerMetadata("student", params);
}

export default function LearnLessonPage({ params }: { params: LessonLinkParams }) {
  return readerLessonPage("student", params);
}
