/*
 * Location: menu-standards-app/src/lib/tenants/outlet-stand.ts
 *
 * Where one outlet stands on the "All groups" screen, and its one next
 * step (decision 111). The screen at src/app/admin/page.tsx draws what
 * this file works out, and decides nothing itself.
 *
 * Nothing here is a new rule, and nothing here reads storage. It gathers
 * what the screen has already read:
 * - the index: how it lists the outlet's program (its status and newest
 *   version) and the outlet's links,
 * - one listing of storage: how many menus were read, and the newest plan.
 *
 * The program file itself is not opened, so this can say "Flags to
 * settle" but not how many. The count is on the Review tab. One more read
 * for each outlet is held back for now (decision 111).
 *
 * The index is safe to stand on. Every program screen opens the version
 * the index lists, and the index is updated after each save of a program
 * (src/lib/storage/program-store.ts), so the status here is the status of
 * the program those screens show. A program is "ready" only while no
 * blocker is open (src/lib/schemas/program.ts).
 *
 * "Shared" is worked out, never saved (decision 107): the program can be
 * shown, and at least one link to it is working. The links are counted by
 * the same rule the Share tab uses (src/lib/links/links.ts), so the two
 * screens cannot disagree.
 *
 * Which outlets "need you": any outlet whose work has started and is
 * waiting on the Admin's next step. An outlet with no menus has not
 * started, and an outlet whose program is shared is done, so neither one
 * is counted.
 *
 * Server only: it imports the index's rules.
 */

import { linkRows, outletLinks } from "@/lib/links/links";
import type { PlanStatus } from "@/lib/schemas/plan";
import type { ProgramStatus } from "@/lib/schemas/program";
import type { StoreIndex } from "@/lib/storage/index-store";
import { findProgramEntry } from "@/lib/storage/program-store";

import { plural } from "./standing";

/** The outlet's four steps, named as src/components/outlet/OutletNav.tsx names them. */
export type OutletStep = "upload" | "plan" | "build" | "program";

/** What one listing of storage says about an outlet. */
export type OutletFiles = {
  readonly menusRead: number;
  /** The newest plan's status and version, or null when the outlet has no plan. */
  readonly plan: { readonly status: PlanStatus; readonly version: number } | null;
};

/** Everything the "All groups" screen knows about one outlet. */
export type OutletFacts = {
  /** Null when storage could not be listed. The index is still known. */
  readonly files: OutletFiles | null;
  /** How the index lists the outlet's program, or null when it has none. */
  readonly program: { readonly status: ProgramStatus; readonly version: number } | null;
  readonly links: {
    /** Every link on record for the outlet. */
    readonly total: number;
    /** Links that open the program now. */
    readonly working: number;
    /** Links that would work, but wait on a blocker (decision 3). */
    readonly paused: number;
    /** True when a working link is an employee's. */
    readonly team: boolean;
  };
};

/**
 * The mark beside an outlet's standing. It only repeats what the words
 * say: "done" when nothing is left, "waiting" when the next step is the
 * Admin's, and "idle" when nothing has started or nothing is known.
 */
export type StandTone = "done" | "waiting" | "idle";

export type OutletStand = {
  readonly tone: StandTone;
  /** Where the outlet stands, in a few words, as a sentence. */
  readonly title: string;
  /** One sentence more. */
  readonly line: string;
  /** The one next step. The path is added to the outlet's address. */
  readonly action: { readonly path: string; readonly label: string };
  /** The step the outlet is on. Null when that is not known, or the program is archived. */
  readonly now: OutletStep | null;
  /** What this outlet needs, to follow its name in the top line: "has flags to settle". Null when it does not need the Admin. */
  readonly need: string | null;
  /** How far the outlet has come, for stepsDone in OutletNav.tsx. A fact that was not read is left out. */
  readonly progress: {
    readonly menusRead?: boolean;
    readonly planApproved?: boolean;
    readonly programBuilt?: boolean;
  };
  /** The word or two under each step. */
  readonly notes: Readonly<Record<OutletStep, string>>;
};

/** A program can be shown through a link while it is ready or shared. Any other status means a blocker, no check, or an archive. */
function canBeShown(status: ProgramStatus): boolean {
  return status === "ready" || status === "shared";
}

/**
 * The facts for one outlet, from the index and the listing. "files" is
 * the outlet's part of the listing, or null when storage could not be
 * listed.
 */
export function outletFacts(
  index: StoreIndex,
  groupSlug: string,
  outletSlug: string,
  files: OutletFiles | null,
  now: Date = new Date(),
): OutletFacts {
  const entry = findProgramEntry(index, groupSlug, outletSlug);
  const shareable = entry !== null && canBeShown(entry.status);
  const rows = linkRows(outletLinks(index, groupSlug, outletSlug), shareable, now);
  const working = rows.filter((row) => row.standing === "working");
  return {
    files,
    program: entry === null ? null : { status: entry.status, version: entry.currentVersion },
    links: {
      total: rows.length,
      working: working.length,
      paused: rows.filter((row) => row.standing === "paused").length,
      team: working.some((row) => row.audience === "student"),
    },
  };
}

const UNAVAILABLE = "Unavailable";

function menusNote(files: OutletFiles | null): string {
  if (files === null) {
    return UNAVAILABLE;
  }
  return files.menusRead === 0 ? "None read" : `${files.menusRead} read`;
}

function planNote(files: OutletFiles | null): string {
  if (files === null) {
    return UNAVAILABLE;
  }
  if (files.plan === null) {
    return "Not started";
  }
  return files.plan.status === "approved" ? "Approved" : "Waiting for approval";
}

/** An outlet with a program: the program's status decides where it stands. */
function standWithProgram(facts: OutletFacts, program: NonNullable<OutletFacts["program"]>): OutletStand {
  const { files, links } = facts;
  // The plan has the last word on the Plan step: a plan changed after a build is not done until it is approved again.
  const progress =
    files === null
      ? { programBuilt: true }
      : { programBuilt: true, menusRead: files.menusRead > 0, planApproved: files.plan?.status === "approved" };
  const notes = (programWords: string, buildWords = "Built"): OutletStand["notes"] => ({
    upload: menusNote(files),
    plan: planNote(files),
    build: buildWords,
    // The version is the program's own. Every save on the Program screen makes one, so it does not belong under Build.
    program: `${programWords}, version ${program.version}`,
  });

  if (program.status === "archived") {
    return {
      tone: "idle",
      title: "Archived.",
      line: "This program is archived, so no link opens it.",
      action: { path: "/build", label: "Go to Build" },
      now: null,
      need: null,
      progress,
      notes: notes("Archived"),
    };
  }
  if (program.status === "unchecked") {
    return {
      tone: "waiting",
      title: "Not checked yet.",
      line: "The checker has not read this program, so it cannot be shared. Build again to check it.",
      action: { path: "/build", label: "Go to Build" },
      now: "build",
      need: "has a program to check",
      progress,
      notes: notes("Not checked", "Build again"),
    };
  }
  if (program.status === "flags_open") {
    const paused = links.paused > 0 ? ` ${plural(links.paused, "link is", "links are")} paused until then.` : "";
    return {
      tone: "waiting",
      title: "Flags to settle.",
      line: `Nothing can be shared until they are.${paused}`,
      action: { path: "/review", label: "Settle the flags" },
      now: "program",
      need: "has flags to settle",
      progress,
      notes: notes("Flags to settle"),
    };
  }
  if (links.working === 0) {
    return {
      tone: "waiting",
      title: "Ready to share.",
      line: links.total === 0 ? "No link has been made yet." : "No link is working now.",
      action: { path: "/share", label: "Make a link" },
      now: "program",
      need: "is ready to share",
      progress,
      notes: notes("Ready to share"),
    };
  }
  return {
    tone: "done",
    title: links.team ? "Shared with your team." : "Shared with a manager.",
    line: `${plural(links.working, "link is", "links are")} working. Nothing needs you.`,
    action: { path: "", label: "Open the program" },
    now: "program",
    need: null,
    progress,
    notes: notes("Shared"),
  };
}

/** An outlet with no program yet: its menus and its plan decide where it stands. */
function standWithoutProgram(files: OutletFiles | null): OutletStand {
  const notes: OutletStand["notes"] = {
    upload: menusNote(files),
    plan: planNote(files),
    build: "Not built",
    program: "None yet",
  };

  if (files === null) {
    return {
      tone: "idle",
      title: "Not known right now.",
      line: "Its menus and its plan could not be loaded.",
      action: { path: "/upload", label: "Open menus" },
      now: null,
      need: null,
      progress: {},
      notes,
    };
  }
  const menusRead = files.menusRead > 0;
  if (files.plan === null) {
    if (!menusRead) {
      return {
        tone: "idle",
        title: "No menus yet.",
        line: "Upload its menus to begin.",
        action: { path: "/upload", label: "Upload menus" },
        now: "upload",
        need: null,
        progress: { menusRead: false, planApproved: false },
        notes,
      };
    }
    return {
      tone: "waiting",
      title: "Ready for a plan.",
      line: "Its menus are read. The plan is the next step.",
      action: { path: "/plan", label: "Make the plan" },
      now: "plan",
      need: "is ready for a plan",
      progress: { menusRead: true, planApproved: false },
      notes,
    };
  }
  if (files.plan.status !== "approved") {
    return {
      tone: "waiting",
      title: "The plan is waiting for you.",
      line: "Read it and approve it, and the build can start.",
      action: { path: "/plan", label: "Open the plan" },
      now: "plan",
      need: "has a plan to approve",
      progress: { menusRead, planApproved: false },
      notes,
    };
  }
  return {
    tone: "waiting",
    title: "Ready to build.",
    line: "The plan is approved. Building the program is the next step.",
    action: { path: "/build", label: "Go to Build" },
    now: "build",
    need: "is ready to build",
    progress: { menusRead, planApproved: true },
    notes,
  };
}

/** Where one outlet stands, and its one next step. */
export function outletStand(facts: OutletFacts): OutletStand {
  return facts.program === null ? standWithoutProgram(facts.files) : standWithProgram(facts, facts.program);
}

/** The most outlets the top line names before it says "and 2 more". */
export const NEEDS_NAMED_MAX = 3;

export type Need = {
  /** The outlet's name, as its card shows it. */
  readonly name: string;
  /** What it needs, from OutletStand: "has flags to settle". */
  readonly need: string;
};

/**
 * The line at the top of the screen: how many outlets need the Admin, and
 * which ones. Code counts, never the AI. The names are shown as text
 * only, by the screen.
 */
export function needSummary(needs: readonly Need[]): { readonly lead: string; readonly detail: string } {
  if (needs.length === 0) {
    return { lead: "Nothing needs you right now.", detail: "" };
  }
  const named = needs.slice(0, NEEDS_NAMED_MAX).map((entry) => `${entry.name} ${entry.need}`);
  const more = needs.length - named.length;
  const parts = more > 0 ? [...named, `${more} more`] : named;
  const last = parts[parts.length - 1] ?? "";
  const detail = parts.length === 1 ? last : `${parts.slice(0, -1).join(", ")}, and ${last}`;
  return {
    lead: `${plural(needs.length, "outlet needs", "outlets need")} you.`,
    detail: `${detail}.`,
  };
}
