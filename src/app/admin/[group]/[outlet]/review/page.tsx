/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/review/page.tsx
 *
 * The Review tab of the Program screen for one outlet, at
 * /admin/{group}/{outlet}/review (decision 109). It holds the checker's
 * flags and nothing else.
 *
 * Top to bottom:
 * 1. One sentence on what a blocker is.
 * 2. Three counts: blockers to settle, flags worth a look, and flags
 *    already settled. Code counts them, never the AI.
 * 3. The flags, in src/components/program/FlagsPanel.tsx: cleared when
 *    their words are right (decision 105), and fixed when they are wrong
 *    (decision 106).
 *
 * This page works out everything the panel shows, on the server: where
 * each flag is, whether a person's word can clear it, and the words a fix
 * would replace. The panel only collects the choices, and
 * src/app/api/program/flags/route.ts checks them again and saves. No rule
 * changed when the flags moved to this tab.
 *
 * A flag's words were written from an uploaded menu, which is untrusted
 * input. They are only ever shown as text.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. Only the Admin sees this tab
 * (decision 88). The password gate is a door and a cost control, not user
 * accounts.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { type FlagRow, FlagsPanel } from "@/components/program/FlagsPanel";
import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { canConfirm, flagPiece, flagPlace, isUnreadFlag } from "@/lib/engine/check";
import { fixLimit, isPointList } from "@/lib/engine/flags";
import { type CheckFlag, currentVersion } from "@/lib/schemas/program";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";
import { programStanding } from "@/lib/tenants/standing";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Review",
};

export default async function ProgramReviewPage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "/review");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Review" state={loaded.state} />;
  }
  const { program } = loaded;
  const { checked, blockers, reviews, settled } = programStanding(outlet, program);

  /**
   * One flag as the panel shows it. Whether it can be confirmed, and the
   * words a fix would replace, are worked out here, on the server, and
   * again by the route.
   */
  const toRow = (flag: CheckFlag): FlagRow => {
    const place = flagPlace(program, flag);
    // A flag that was cleared as right keeps its words. It is opened again before they can be changed.
    const piece = flag.status === "cleared" ? null : flagPiece(program, flag);
    return {
      flagId: flag.flagId,
      severity: flag.severity,
      place: place.label,
      href: place.page === null ? null : `${outlet.outletPath}/${place.page}`,
      words: isUnreadFlag(flag) ? null : flag.flaggedText,
      reason: flag.reason,
      canConfirm: canConfirm(flag),
      fix: piece === null ? null : { text: piece.text, max: fixLimit(piece.slot), points: isPointList(piece.slot), piece: piece.key },
      cleared:
        flag.status !== "open" && flag.clearedBy !== null && flag.clearedAt !== null
          ? { by: flag.clearedBy, at: flag.clearedAt, fixed: flag.status === "fixed" }
          : null,
    };
  };

  const counts = [
    { count: blockers.length, name: blockers.length === 1 ? "Blocker to settle" : "Blockers to settle", note: "Stops sharing", first: blockers.length > 0 },
    { count: reviews.length, name: "Worth a look", note: "Does not stop sharing", first: false },
    { count: settled.length, name: "Settled", note: "Kept for the record", first: false },
  ];

  return (
    <ProgramFrame outlet={outlet} current="review" title="Review">
      <p className={styles.intro}>
        A second AI read this program against the menus. Anything it doubts is listed here. A blocker stops sharing until someone who knows the menu
        says the words are right, or fixes them.
      </p>
      {checked ? (
        <>
          <ul className={styles.counts}>
            {counts.map((entry) => (
              <li key={entry.name} className={entry.first ? `${styles.count} ${styles.countFirst ?? ""}` : styles.count}>
                <span className={styles.countNumber}>{entry.count}</span>
                <span className={styles.countName}>{entry.name}</span>
                <span className={styles.countNote}>{entry.note}</span>
              </li>
            ))}
          </ul>
          {blockers.length + reviews.length + settled.length === 0 ? (
            <p className={styles.lead}>The checker read this program and found nothing to flag.</p>
          ) : (
            <FlagsPanel
              groupSlug={outlet.groupSlug}
              outletSlug={outlet.outletSlug}
              version={currentVersion(program)}
              open={[...blockers, ...reviews].map(toRow)}
              cleared={settled.map(toRow)}
            />
          )}
        </>
      ) : (
        <>
          <p className={styles.lead}>The checker has not read this program yet. Build again to check it.</p>
          <div className={styles.actions}>
            <Link href={`${outlet.outletPath}/build`} className={styles.primaryButton}>
              Go to Build
            </Link>
          </div>
        </>
      )}
    </ProgramFrame>
  );
}
