/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/build/page.tsx
 *
 * The build screen for one outlet, at /admin/{group}/{outlet}/build. An
 * approved plan is built into the outlet's program here, and the newest
 * build's report is shown. Nothing is built until a plan is approved
 * (product rule). The screen itself lives in src/components/build/.
 *
 * Locked. The password gate (src/proxy.ts) checks first, and this page
 * checks the pass again itself (decision 18a). The gate is a door and a
 * cost control, not user accounts.
 *
 * This page only reads: the latest plan (src/lib/storage/plan-store.ts),
 * the outlet's newest builds (src/lib/storage/program-store.ts), and how
 * the index lists the outlet's program. The build route
 * (src/app/api/build/route.ts) runs and saves every step. If storage
 * cannot be read, the page says so instead of failing.
 *
 * Only what the screen shows is sent to the browser: the plan's version,
 * whether it is approved, and how many menus it uses, and the program's
 * version and status, so a report can say when flags were cleared after
 * its build (decision 105). The plan, the menus, and the program stay on
 * the server.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BuildView } from "@/components/build/BuildView";
import { OutletNav, stepsDone } from "@/components/outlet/OutletNav";
import { requireUnlocked } from "@/lib/auth/guard";
import { SlugSchema } from "@/lib/schemas/common";
import { includedMenus, type Plan } from "@/lib/schemas/plan";
import { findGroup, findOutlet, readIndex } from "@/lib/storage/index-store";
import { readLatestPlan } from "@/lib/storage/plan-store";
import { findProgramEntry, type OutletBuilds, readOutletBuilds } from "@/lib/storage/program-store";

import styles from "@/components/build/Build.module.css";

export const metadata: Metadata = {
  title: "Build",
};

type BuildPageProps = {
  params: Promise<{ group: string; outlet: string }>;
};

export default async function BuildPage({ params }: BuildPageProps) {
  const { group: groupSlug, outlet: outletSlug } = await params;
  const isValidAddress = SlugSchema.safeParse(groupSlug).success && SlugSchema.safeParse(outletSlug).success;

  // The pass is checked before anything about the address is revealed.
  await requireUnlocked(isValidAddress ? `/admin/${groupSlug}/${outletSlug}/build` : undefined);
  if (!isValidAddress) {
    notFound();
  }

  const index = await readIndex();
  const group = findGroup(index, groupSlug);
  const outlet = findOutlet(index, groupSlug, outletSlug);
  if (group === null || outlet === null || group.archivedAt !== null || outlet.archivedAt !== null) {
    notFound();
  }

  const place = group.kind === "single" ? outlet.name : `${outlet.name}, ${group.name}`;

  let plan: Plan | null;
  let builds: OutletBuilds;
  try {
    [{ plan }, builds] = await Promise.all([readLatestPlan(groupSlug, outletSlug), readOutletBuilds(groupSlug, outletSlug)]);
  } catch (error) {
    console.error("Loading the build screen failed.", error);
    return (
      <section className={styles.page}>
        <OutletNav
          groupSlug={groupSlug}
          outletSlug={outletSlug}
          place={place}
          current="build"
          done={stepsDone({ programBuilt: outlet.currentProgramId !== null })}
        />
        <div className={styles.card}>
          <h1 className={styles.title}>Build</h1>
          <p className={styles.place}>{place}</p>
          <p className={styles.lead}>The build screen could not be loaded right now. Refresh the page to try again.</p>
        </div>
      </section>
    );
  }

  const approved = plan !== null && plan.status === "approved";
  // A build follows one plan. An unfinished build of an older plan is not offered: its program would be out of date.
  const unfinished = approved && builds.unfinished !== null && builds.unfinished.planVersion === plan?.version ? builds.unfinished : null;
  const entry = findProgramEntry(index, groupSlug, outletSlug);

  return (
    <BuildView
      groupSlug={groupSlug}
      outletSlug={outletSlug}
      place={place}
      planPath={`/admin/${groupSlug}/${outletSlug}/plan`}
      programPath={`/admin/${groupSlug}/${outletSlug}`}
      plan={plan === null ? null : { version: plan.version, approved, menus: includedMenus(plan).length }}
      program={entry === null ? null : { version: entry.currentVersion, status: entry.status }}
      latestReport={builds.latestReport}
      unfinished={unfinished}
    />
  );
}
