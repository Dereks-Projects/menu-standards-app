/*
 * Location: menu-standards-app/src/components/ui/LocalDate.tsx
 *
 * One date, said in the time zone of the device that shows it: "Dec 29,
 * 2026". The server does not know a visitor's time zone, so the date is
 * left out of the page the server sends and added by the browser. A
 * sentence must read correctly without it, so the words that lead into
 * the date ("before") and follow it ("after") arrive with it or not at
 * all.
 *
 * The Program screen's version line, the flags (FlagsPanel.tsx), and the
 * links (LinksPanel.tsx) all use this one piece.
 */

"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** False on the server and during hydration, true afterward. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

type LocalDateProps = {
  /** The moment, as it is stored: an ISO date and time. */
  readonly iso: string;
  /** Words shown just before the date, such as ", saved ". */
  readonly before?: string;
  /** Words shown just after the date, such as ".". */
  readonly after?: string;
};

export function LocalDate({ iso, before = "", after = "" }: LocalDateProps) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return null;
  }
  return (
    <>
      {before}
      <time dateTime={iso}>{DATE_FORMAT.format(Date.parse(iso))}</time>
      {after}
    </>
  );
}
