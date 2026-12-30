/*
 * Location: menu-standards-app/src/app/learn/[token]/role-play/page.tsx
 *
 * The role play on an employee's link, at /learn/{code}/role-play. A good
 * answer stays folded shut until it is opened. Scoring an answer by AI is
 * not built.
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

import { readerMetadata, readerRolePlayPage } from "@/components/reader/ReaderPages";
import type { LinkParams } from "@/lib/links/open-link";

export function generateMetadata({ params }: { params: LinkParams }): Promise<Metadata> {
  return readerMetadata("student", params);
}

export default function LearnRolePlayPage({ params }: { params: LinkParams }) {
  return readerRolePlayPage("student", params);
}
