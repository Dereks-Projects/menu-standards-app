/*
 * Location: menu-standards-app/src/app/share/[token]/exam/page.tsx
 *
 * The exams on a manager's link, at /share/{code}/exam: one for each
 * track. An exam is checked in the browser. It says passed or not passed
 * yet, and nothing is recorded (decision 88), so this page cannot show
 * who on the team has passed.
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

import { readerExamPage, readerMetadata } from "@/components/reader/ReaderPages";
import type { LinkParams } from "@/lib/links/open-link";

export function generateMetadata({ params }: { params: LinkParams }): Promise<Metadata> {
  return readerMetadata("manager", params);
}

export default function ShareExamPage({ params }: { params: LinkParams }) {
  return readerExamPage("manager", params);
}
