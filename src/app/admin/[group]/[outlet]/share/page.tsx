/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/share/page.tsx
 *
 * The Share tab of the Program screen for one outlet, at
 * /admin/{group}/{outlet}/share (decision 109). It holds the links and
 * nothing else: the secret, read-only links for an outlet's team and its
 * managers (decision 107).
 *
 * Top to bottom:
 * 1. One sentence on what a link is.
 * 2. While a link cannot be made, why, and the one step that changes it.
 * 3. Making a link and the links already made, in
 *    src/components/program/LinksPanel.tsx.
 *
 * A link can be made only while nothing blocks sharing, and the links
 * already out are paused while a blocker is open (decision 3). This page
 * works out where each link stands, on the server. It hands the panel no
 * code and no fingerprint: a link's address is shown once, when it is
 * made, and never again. src/app/api/links/route.ts checks every request
 * again. No rule changed when the links moved to this tab.
 *
 * Do not confuse this address with /share/{code}, a manager's link, which
 * is open to anyone who holds its code. This page is under /admin and is
 * locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. Only the Admin sees this tab
 * (decision 88). The password gate is a door and a cost control, not user
 * accounts.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { LinksPanel } from "@/components/program/LinksPanel";
import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { currentVersion, type Program } from "@/lib/schemas/program";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";
import { plural, type ProgramStanding, programStanding } from "@/lib/tenants/standing";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Share",
};

/** Why no link can be made right now, and the one step that changes it. Null when a link can be made. */
function whyLocked(outletPath: string, program: Program, standing: ProgramStanding): { readonly line: string; readonly action: { readonly href: string; readonly label: string } | null } | null {
  if (standing.shareable) {
    return null;
  }
  if (program.status === "archived") {
    return { line: "This program is archived, so no link can be made.", action: null };
  }
  if (!standing.checked) {
    return {
      line: "A link can be made once the checker has read this program. Build again to check it.",
      action: { href: `${outletPath}/build`, label: "Go to Build" },
    };
  }
  const blockers = standing.blockers.length;
  const paused =
    standing.paused > 0
      ? ` ${plural(standing.paused, "link is", "links are")} paused until then. Anyone who opens one is told the program is being updated.`
      : "";
  return {
    line: `A link can be made once ${blockers === 1 ? "the blocker is" : "every blocker is"} settled.${paused}`,
    action: { href: `${outletPath}/review`, label: blockers === 1 ? "Settle the blocker" : "Settle the blockers" },
  };
}

export default async function ProgramSharePage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "/share");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Share" state={loaded.state} />;
  }
  const { program } = loaded;
  const standing = programStanding(outlet, program);
  const locked = whyLocked(outlet.outletPath, program, standing);

  return (
    <ProgramFrame outlet={outlet} current="share" title="Share">
      <p className={styles.intro}>
        A link is how this program reaches a phone. Anyone with the link can read the program. Nobody can change anything through it, and you can
        shut any link off.
      </p>
      {locked !== null && (
        <div className={styles.locked}>
          <p>{locked.line}</p>
          {locked.action !== null && (
            <Link href={locked.action.href} className={styles.primaryButton}>
              {locked.action.label}
            </Link>
          )}
        </div>
      )}
      {(standing.shareable || standing.links.length > 0) && (
        <LinksPanel
          groupSlug={outlet.groupSlug}
          outletSlug={outlet.outletSlug}
          version={currentVersion(program)}
          shareable={standing.shareable}
          links={standing.links}
        />
      )}
    </ProgramFrame>
  );
}
