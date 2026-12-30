/*
 * Location: menu-standards-app/src/app/share/[token]/page.tsx
 *
 * The first page of a manager's link, at /share/{code}: the overview. It
 * shows the synopsis, the counts, and every lesson by track. It is the
 * one page a manager sees that an employee does not.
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

import { readerHomePage, readerMetadata } from "@/components/reader/ReaderPages";
import type { LinkParams } from "@/lib/links/open-link";

export function generateMetadata({ params }: { params: LinkParams }): Promise<Metadata> {
  return readerMetadata("manager", params);
}

export default function ShareHomePage({ params }: { params: LinkParams }) {
  return readerHomePage("manager", params);
}
