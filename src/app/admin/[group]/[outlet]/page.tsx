/*
 * Location: menu-standards-app/src/app/admin/[group]/[outlet]/page.tsx
 *
 * The Overview tab of the Program screen for one outlet, at
 * /admin/{group}/{outlet} (decision 109). It is what the Admin sees
 * first, and it answers one question: where does this program stand, and
 * what is the one next step.
 *
 * Top to bottom:
 * 1. The property's edition as the title, so the Admin always sees which
 *    restaurant this is.
 * 2. Where the program stands, in a few words, with one button for the
 *    next step: settle the blockers, or make a link. When nothing is
 *    needed the button is a quiet one, so the screen does not ask for
 *    something its own words say is not needed.
 * 3. Three boxes: Review (the checker's flags), Share (the links), and
 *    What your team gets (the lessons, flashcards, role play, and exams).
 *    Each opens its tab. The boxes carry the counts, so the sentence
 *    above them does not repeat them.
 * 4. The synopsis: the same words a manager sees on a manager link.
 *
 * This page only reads and only counts. The flags are settled on the
 * Review tab (review/page.tsx) and the links are made on the Share tab
 * (share/page.tsx). All three read where the program stands from one
 * place, src/lib/tenants/standing.ts, so they cannot disagree. Code does
 * the counting, never the AI.
 *
 * "Shared" is worked out each time the page is drawn (decision 107): the
 * program can be shown, and at least one link to it is working. It is not
 * saved in the program.
 *
 * Locked, like every outlet screen: the checks are in
 * src/lib/tenants/open-outlet.ts. Only the Admin sees these screens in
 * version 1 (decision 88). The password gate is a door and a cost
 * control, not user accounts.
 */

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ProgramFrame, ProgramMissing } from "@/components/program/ProgramFrame";
import { LocalDate } from "@/components/ui/LocalDate";
import type { Track } from "@/lib/schemas/common";
import { currentVersion, type Program } from "@/lib/schemas/program";
import { loadProgram, openOutlet, type OutletParams } from "@/lib/tenants/open-outlet";
import { plural, type ProgramStanding, programStanding } from "@/lib/tenants/standing";

import styles from "@/components/program/Program.module.css";

export const metadata: Metadata = {
  title: "Program",
};

const TRACK_NAMES: Readonly<Record<Track, string>> = {
  food: "food",
  beverage: "beverage",
};

/** Where the program stands, in a few words, a sentence, and the one next step. */
type Stand = {
  readonly title: string;
  readonly line: string;
  /** "quiet" is true when the step is there to take but nothing needs doing, so the button does not shout. */
  readonly action: { readonly href: string; readonly label: string; readonly quiet?: boolean };
};

function whereItStands(outletPath: string, program: Program, standing: ProgramStanding): Stand {
  const build = { href: `${outletPath}/build`, label: "Go to Build" };
  if (program.status === "archived") {
    return { title: "Archived", line: "This program is archived, so no link opens it.", action: build };
  }
  if (!standing.checked) {
    return {
      title: "Not checked yet",
      line: "The checker has not read this program, so it cannot be shared. Build again to check it.",
      action: build,
    };
  }
  const blockers = standing.blockers.length;
  if (blockers > 0) {
    const paused = standing.paused > 0 ? ` ${plural(standing.paused, "link is", "links are")} paused until then.` : "";
    return {
      title: `${plural(blockers, "blocker", "blockers")} to settle`,
      line: `Nothing can be shared until ${blockers === 1 ? "it is" : "they are"} settled.${paused}`,
      action: { href: `${outletPath}/review`, label: blockers === 1 ? "Settle the blocker" : "Settle the blockers" },
    };
  }
  const look = standing.reviews.length;
  if (standing.working === 0) {
    return {
      title: "Ready to share",
      line: standing.links.length === 0 ? "No link has been made yet." : "No link is working now.",
      action: { href: `${outletPath}/share`, label: "Make a link" },
    };
  }
  return {
    title: standing.teamHasLink ? "Shared with your team" : "Shared with a manager",
    line: look > 0 ? `${plural(look, "flag is", "flags are")} worth a look when you have time.` : "There is nothing you need to do.",
    action: { href: `${outletPath}/share`, label: "Make another link", quiet: true },
  };
}

/** The Review box's last line: what is waiting there. */
function reviewLine(standing: ProgramStanding): string {
  if (!standing.checked) {
    return "Not checked yet";
  }
  if (standing.blockers.length > 0) {
    return `${plural(standing.blockers.length, "blocker", "blockers")} to settle`;
  }
  if (standing.reviews.length > 0) {
    return `${standing.reviews.length} worth a look`;
  }
  return standing.settled.length > 0 ? "Every flag settled" : "Nothing flagged";
}

/** The Share box's last line: where the links stand. */
function shareLine(standing: ProgramStanding): string {
  if (standing.working > 0) {
    return `${plural(standing.working, "link", "links")} working`;
  }
  if (standing.paused > 0) {
    return `${plural(standing.paused, "link", "links")} paused`;
  }
  if (standing.shareable) {
    return "No link yet";
  }
  return standing.checked ? "Locked until the blockers are settled" : "Locked until the program is checked";
}

/** "an exam for food and for beverage", "a food exam", or "no exam". */
function examWords(program: Program): string {
  const tracks = program.exams.map((exam) => TRACK_NAMES[exam.track]);
  if (tracks.length === 0) {
    return "no exam";
  }
  return tracks.length === 1 ? `a ${tracks[0] ?? ""} exam` : `an exam for ${tracks.join(" and for ")}`;
}

/* The three boxes' icons, drawn here so they depend on no icon set. Each is decoration: the box's name says what it is. */

function BoxIcon({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      className={styles.boxIcon}
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const REVIEW_ICON = (
  <BoxIcon>
    <path d="M9 11l3 3L22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </BoxIcon>
);

const SHARE_ICON = (
  <BoxIcon>
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" />
    <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
  </BoxIcon>
);

const TEAM_ICON = (
  <BoxIcon>
    <path d="M2 4h7a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H2z" />
    <path d="M22 4h-7a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5H22z" />
  </BoxIcon>
);

export default async function ProgramOverviewPage({ params }: { params: OutletParams }) {
  const outlet = await openOutlet(params, "");
  const loaded = await loadProgram(outlet);
  if (loaded.state !== "ready") {
    return <ProgramMissing outlet={outlet} title="Program" state={loaded.state} />;
  }
  const { program } = loaded;
  const standing = programStanding(outlet, program);
  const stand = whereItStands(outlet.outletPath, program, standing);

  const teamGets = `${plural(program.lessons.length, "lesson", "lessons")}, ${plural(program.flashcards.length, "flashcard", "flashcards")}, ${plural(
    program.rolePlay.length,
    "role play",
    "role plays",
  )}, and ${examWords(program)}.`;

  const boxes = [
    {
      href: `${outlet.outletPath}/review`,
      icon: REVIEW_ICON,
      name: "Review",
      text: "A second AI read this program against the menu. You settle what it flags.",
      foot: reviewLine(standing),
    },
    {
      href: `${outlet.outletPath}/share`,
      icon: SHARE_ICON,
      name: "Share",
      text: "One link puts the program on a phone. No account, no password.",
      foot: shareLine(standing),
    },
    { href: `${outlet.outletPath}/lessons`, icon: TEAM_ICON, name: "What your team gets", text: teamGets, foot: "Open the lessons" },
  ];

  return (
    <ProgramFrame
      outlet={outlet}
      current="overview"
      eyebrow="Program"
      title={outlet.edition}
      aside={
        <>
          Version {currentVersion(program)}
          <LocalDate iso={program.updatedAt} before=", saved " />
        </>
      }
    >
      <section className={styles.stand} aria-labelledby="stand-title">
        <div className={styles.standText}>
          <p className={styles.standLabel}>Where this program stands</p>
          <h2 id="stand-title" className={styles.standTitle}>
            {stand.title}
          </h2>
          <p className={styles.standLine}>{stand.line}</p>
        </div>
        <Link href={stand.action.href} className={stand.action.quiet === true ? styles.quietButton : styles.primaryButton}>
          {stand.action.label}
        </Link>
      </section>

      <ul className={styles.boxes}>
        {boxes.map((box) => (
          <li key={box.name} className={styles.boxItem}>
            <Link href={box.href} className={styles.box}>
              {box.icon}
              <span className={styles.boxName}>{box.name}</span>
              <span className={styles.boxText}>{box.text}</span>
              <span className={styles.boxFoot}>{box.foot}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className={styles.about} aria-labelledby="about-title">
        <h2 id="about-title" className={styles.sectionTitle}>
          About this program
        </h2>
        <p className={styles.synopsis}>{program.synopsis}</p>
      </section>
    </ProgramFrame>
  );
}
