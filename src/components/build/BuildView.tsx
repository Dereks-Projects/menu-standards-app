/*
 * Location: menu-standards-app/src/components/build/BuildView.tsx
 *
 * The build screen: where an approved plan becomes a saved program. The
 * page that shows it is src/app/admin/[group]/[outlet]/build/page.tsx, and
 * every step is run and saved by src/app/api/build/route.ts.
 *
 * What the screen shows, top to bottom:
 * 0. Above the card, the outlet's bar and its line of steps
 *    (src/components/outlet/OutletNav.tsx, decision 109).
 * 1. Where things stand: no plan yet, a plan still in draft, ready to
 *    build, or a build that did not finish and can be continued.
 * 2. The Build button. It is the primary button until a program is built.
 *    After that, Open the program is, and Build again steps back.
 * 3. While a build runs: each step with its status, in order. Lessons are
 *    written one menu at a time, then flashcards and role play together.
 *    Then the checker reads what was written, one menu at a time, then the
 *    flashcards and the synopsis (decision 104). Then the exams are built
 *    and the program is saved.
 * 4. The report of the newest finished build: what was made, what it cost,
 *    what the checker found, and everything that needs a person's eye,
 *    with the way into the program itself.
 *
 * What the checker found is shown here and on the program home. Flags are
 * cleared and fixed on the program home (decisions 105 and 106), never
 * here. A report is the record of one build and is written once, so its
 * lists stay as the build left them. When flags have been changed since,
 * the chip shows where the program stands now, and a line says the
 * program has moved on. Style notes stay on this screen only. They are
 * about how a sentence reads, never about whether it is true, so they are
 * not flags (decisions 95 and 104).
 *
 * A build takes several minutes, so the screen asks for it one step at a
 * time. Each step is saved on the server before the next begins. If a step
 * fails, Try again picks up from that step: steps already saved answer at
 * once and are never paid for twice. Closing the tab stops the screen from
 * asking for the next step, and loses nothing. The build can be continued
 * from this screen later.
 *
 * Every reply from the route is checked against its schema before it is
 * shown (src/lib/schemas/build-record.ts). The browser warns before
 * leaving the page while a build is running.
 */

"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { z } from "zod";

import { OutletNav, stepsDone } from "@/components/outlet/OutletNav";
import { UNLOCK_PATH } from "@/lib/auth/access";
import {
  BuildErrorReplySchema,
  BuildFinishReplySchema,
  type BuildRecord,
  type BuildReport,
  BuildStartReplySchema,
  BuildStepReplySchema,
  type ReportChecker,
  type ReportList,
} from "@/lib/schemas/build-record";
import type { Track } from "@/lib/schemas/common";
import type { ProgramStatus } from "@/lib/schemas/program";

import styles from "./Build.module.css";

const BUILD_API_PATH = "/api/build";

/** The longest error message shown on screen. */
const MAX_MESSAGE_LENGTH = 300;

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food",
  beverage: "Beverage",
};

/** What the screen needs to know about the outlet's latest plan. The plan itself stays on the server. */
export type PlanSummary = {
  readonly version: number;
  readonly approved: boolean;
  /** How many menus the plan is built from. */
  readonly menus: number;
};

/** Where the outlet's program stands now, as the index lists it. The program itself stays on the server. */
export type ProgramSummary = {
  readonly version: number;
  readonly status: ProgramStatus;
};

export type BuildViewProps = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The outlet's name, as the plan screen shows it. */
  readonly place: string;
  readonly planPath: string;
  /** The program home, where the built program is opened. */
  readonly programPath: string;
  /** The outlet's latest plan, or null when it has none yet. */
  readonly plan: PlanSummary | null;
  /** The outlet's program as it stands now, or null when it has none yet. */
  readonly program: ProgramSummary | null;
  /** The report of the newest build that finished, or null when none has. */
  readonly latestReport: BuildReport | null;
  /** A build of the latest plan that was started and did not finish, or null. */
  readonly unfinished: BuildRecord | null;
};

/* Talking to the build route */

type Failure = {
  readonly text: string;
  /** This device is locked, and unlocking it fixes the problem. */
  readonly locked: boolean;
  /** The page is out of date, and reloading it fixes the problem. */
  readonly stale: boolean;
};

type Sent<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly failure: Failure };

function shorten(message: string): string {
  return message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH)}...` : message;
}

function failed(text: string, options: { locked?: boolean; stale?: boolean } = {}): Sent<never> {
  return { ok: false, failure: { text, locked: options.locked ?? false, stale: options.stale ?? false } };
}

/** Sends one request to the route and checks the reply. Never throws: what went wrong comes back in words for the screen. */
async function send<S extends z.ZodType>(body: Record<string, unknown>, replySchema: S): Promise<Sent<z.output<S>>> {
  let response: Response;
  try {
    response = await fetch(BUILD_API_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    return failed("Could not reach the server. Check the connection, then try again. Nothing was lost.");
  }

  let reply: unknown = null;
  try {
    reply = await response.json();
  } catch {
    // A reply that is not JSON is handled by its status below.
  }

  if (response.status === 401) {
    return failed("This device is locked. Unlock it, then come back to this tab and try again. Nothing was lost.", { locked: true });
  }
  if (!response.ok) {
    const error = BuildErrorReplySchema.safeParse(reply);
    const text = error.success ? error.data.error : `The build stopped (error ${response.status}). Try again. Nothing was lost.`;
    return failed(shorten(text), { stale: response.status === 404 || response.status === 409 });
  }
  const checked = replySchema.safeParse(reply);
  if (!checked.success) {
    return failed("The server answered, but the reply could not be checked. Reload the page to see where the build stands.", {
      stale: true,
    });
  }
  return { ok: true, data: checked.data };
}

/* The steps of one build, as the screen shows them */

type StepStatus = "waiting" | "working" | "done" | "failed";

type Step = {
  readonly key: string;
  readonly label: string;
  readonly status: StepStatus;
  /** What the step made, in one sentence, once it is done. */
  readonly line: string | null;
};

type Run = {
  readonly build: BuildRecord;
  readonly steps: readonly Step[];
};

const FLASHCARDS_KEY = "flashcards";
const ROLE_PLAY_KEY = "role_play";
const CHECK_CARDS_KEY = "check_cards";
const FINISH_KEY = "finish";

function lessonsKey(menuId: string): string {
  return `lessons:${menuId}`;
}

function checkLessonsKey(menuId: string): string {
  return `check_lessons:${menuId}`;
}

function stepsFor(build: BuildRecord): Step[] {
  const waiting = { status: "waiting", line: null } as const;
  return [
    ...build.menus.map((menu) => ({ key: lessonsKey(menu.menuId), label: `Lessons and quizzes: ${menu.fileName}`, ...waiting })),
    { key: FLASHCARDS_KEY, label: "Flashcards", ...waiting },
    { key: ROLE_PLAY_KEY, label: "Role play", ...waiting },
    ...build.menus.map((menu) => ({ key: checkLessonsKey(menu.menuId), label: `Checker: lessons and role play, ${menu.fileName}`, ...waiting })),
    { key: CHECK_CARDS_KEY, label: "Checker: flashcards and synopsis", ...waiting },
    { key: FINISH_KEY, label: "Exams, then save the program", ...waiting },
  ];
}

const STATUS_WORDS: Readonly<Record<StepStatus, string>> = {
  waiting: "Waiting",
  working: "Working",
  done: "Done",
  failed: "Stopped",
};

/* Wording */

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "45 sec", "8 min 50 sec". */
function duration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} sec`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} sec`;
}

function dollars(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/* Small pieces */

const noSubscription = () => () => {};

/** False on the server and during hydration, true afterward, so times show in this device's time zone. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

const TIME_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

function When({ iso }: { readonly iso: string }) {
  const hydrated = useHydrated();
  return <time dateTime={iso}>{hydrated ? TIME_FORMAT.format(Date.parse(iso)) : ""}</time>;
}

/** Minutes and seconds since the build started running on this screen, so a long wait visibly keeps going. */
function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((current) => current + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className={styles.elapsed}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

function FailureNotice({ failure }: { readonly failure: Failure }) {
  return (
    <div className={`${styles.notice} ${styles.noticeError}`} role="alert">
      <CircleAlert aria-hidden="true" size={16} className={styles.icon} />
      <p>
        {failure.text}
        {failure.locked && (
          <>
            {" "}
            <Link href={UNLOCK_PATH} target="_blank" rel="noopener">
              Unlock in a new tab
            </Link>
          </>
        )}
        {failure.stale && (
          <>
            {" "}
            <button type="button" className={styles.inlineButton} onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </>
        )}
      </p>
    </div>
  );
}

function StepRow({ step }: { readonly step: Step }) {
  const statusClass =
    step.status === "done"
      ? styles.stepDone
      : step.status === "failed"
        ? styles.stepFailed
        : step.status === "working"
          ? styles.stepWorking
          : styles.stepWaiting;
  return (
    <li className={styles.step}>
      <span className={`${styles.stepStatus} ${statusClass}`}>
        {step.status === "done" && <CircleCheck aria-hidden="true" size={14} />}
        {step.status === "failed" && <CircleAlert aria-hidden="true" size={14} />}
        {step.status === "working" && <LoaderCircle aria-hidden="true" size={14} className={styles.spin} />}
        {STATUS_WORDS[step.status]}
      </span>
      <span className={styles.stepText}>
        <span className={styles.stepLabel}>{step.label}</span>
        {step.line !== null && <span className={styles.stepLine}>{step.line}</span>}
      </span>
    </li>
  );
}

/** One list in the report, folded shut until it is opened. Shows nothing when the list is empty. */
function ReportLines({
  title,
  list,
  urgent = false,
}: {
  readonly title: string;
  readonly list: ReportList;
  readonly urgent?: boolean;
}) {
  if (list.total === 0) {
    return null;
  }
  const hidden = list.total - list.lines.length;
  return (
    <details className={`${styles.details} ${urgent ? styles.detailsUrgent : ""}`} open={urgent}>
      <summary className={styles.summary}>
        {title} ({list.total})
      </summary>
      <ul className={styles.lines}>
        {list.lines.map((line, index) => (
          <li key={`${index}-${line}`}>{line}</li>
        ))}
        {hidden > 0 && <li className={styles.more}>And {hidden} more.</li>}
      </ul>
    </details>
  );
}

type Standing = { readonly chip: string; readonly chipClass: string | undefined; readonly sentence: string };

/** Where a program stands, in the words the program home uses. */
const STATUS_CHIPS: Readonly<Record<ProgramStatus, string>> = {
  unchecked: "Not checked yet",
  flags_open: "Flags to clear",
  ready: "Ready to share",
  shared: "Shared",
  archived: "Archived",
};

/**
 * Where a program stands once it has moved past the build this report
 * records: flags were cleared or opened again on the program home, and
 * each save made a new version (decision 105). The report's own lists are
 * the build's record and are not rewritten.
 */
function standingNow(report: BuildReport, program: ProgramSummary): Standing {
  const chipClass =
    program.status === "flags_open"
      ? styles.chipFlags
      : program.status === "ready" || program.status === "shared"
        ? styles.chipReady
        : program.status === "unchecked"
          ? styles.chipUnchecked
          : undefined;
  return {
    chip: STATUS_CHIPS[program.status],
    chipClass,
    sentence: `This report is the record of the build that saved version ${report.programVersion}. Flags have been changed on the Program screen since, and the program is now version ${program.version}. The Program screen shows where each flag stands now.`,
  };
}

/** Where the program stands with the checker, as the chip beside its title and the sentence under its report. */
function standing(checker: ReportChecker | null): Standing {
  if (checker === null) {
    return {
      chip: "Not checked yet",
      chipClass: styles.chipUnchecked,
      sentence: "The checker has not read this program. No link to it can be shared until it has, and until its blockers are cleared.",
    };
  }
  if (checker.blockers.total > 0) {
    return {
      chip: "Flags to clear",
      chipClass: styles.chipFlags,
      sentence:
        "No link to this program can be shared while a blocker is open. Open the program to settle each one: clear it when its words are right, and fix the words when they are wrong.",
    };
  }
  return {
    chip: "Ready to share",
    chipClass: styles.chipReady,
    sentence:
      checker.reviews.total > 0
        ? "The checker found nothing that blocks sharing. The review notes are worth a look, and they stop nothing."
        : "The checker found nothing to flag.",
  };
}

function Report({
  report,
  program,
  programPath,
}: {
  readonly report: BuildReport;
  readonly program: ProgramSummary | null;
  readonly programPath: string;
}) {
  const examQuestions = report.counts.exams.reduce((total, exam) => total + exam.questions, 0);
  const { checker } = report;
  // A newer version than the one this build saved means flags were changed after it.
  const stands = program !== null && program.version > report.programVersion ? standingNow(report, program) : standing(checker);
  const waiting: ReportList = {
    total: report.waiting.length,
    lines: report.waiting.map((entry) => (entry.question === null ? entry.word : `${entry.word}: ${entry.question}`)),
  };
  return (
    <section className={styles.section} aria-label="The program">
      <div className={styles.top}>
        <h2 className={styles.sectionTitle}>Program, version {report.programVersion}</h2>
        <span className={`${styles.chip} ${stands.chipClass ?? ""}`}>{stands.chip}</span>
      </div>
      <p className={styles.stamp}>
        Built <When iso={report.finishedAt} />, from plan version {report.planVersion}.
      </p>

      <dl className={styles.numbers}>
        <div className={styles.number}>
          <dt>Lessons</dt>
          <dd>{report.counts.lessons}</dd>
        </div>
        <div className={styles.number}>
          <dt>Flashcards</dt>
          <dd>{report.counts.flashcards}</dd>
        </div>
        <div className={styles.number}>
          <dt>Role play scenarios</dt>
          <dd>{report.counts.rolePlay}</dd>
        </div>
        <div className={styles.number}>
          <dt>Exam questions</dt>
          <dd>{examQuestions}</dd>
        </div>
      </dl>

      <div className={styles.actions}>
        <Link href={programPath} className={styles.primaryButton}>
          Open the program
        </Link>
      </div>

      <ul className={styles.facts}>
        <li>
          {plural(report.counts.items, "menu item", "menu items")} taught, from {plural(report.counts.menus, "menu", "menus")}, with one quiz
          for each lesson.
        </li>
        {report.counts.exams.map((exam) => (
          <li key={exam.track}>
            {TRACK_LABELS[exam.track]} exam: {plural(exam.questions, "question", "questions")}, pass mark {exam.passThreshold} percent.
          </li>
        ))}
        <li>
          This build cost {dollars(report.costUsd)} for {plural(report.requests, "request", "requests")}, in{" "}
          {duration(report.workSeconds)}.
        </li>
        {checker !== null && (
          <li>
            The checker read {plural(checker.lessons, "lesson", "lessons")}, {plural(checker.flashcards, "flashcard", "flashcards")}, and{" "}
            {plural(checker.rolePlay, "role play scenario", "role play scenarios")}. Of the build&apos;s cost, the check was{" "}
            {dollars(checker.costUsd)} for {plural(checker.requests, "request", "requests")}, in {duration(checker.seconds)}.
          </li>
        )}
      </ul>

      {checker !== null && (
        <>
          <ReportLines title="Blockers: these stop sharing" list={checker.blockers} urgent />
          <ReportLines title="To review: worth a look, and they stop nothing" list={checker.reviews} />
        </>
      )}
      <ReportLines title="Lessons that were stopped" list={report.stopped} urgent />
      <ReportLines title="House words with no answer, so no flashcard" list={waiting} />
      <ReportLines title="Left out, with the reason" list={report.leftOut} />
      <ReportLines title="House words left out on the plan" list={report.managerLeftOut} />
      <ReportLines title="Style notes" list={report.styleNotes} />

      <p className={styles.sectionLead}>{stands.sentence}</p>
    </section>
  );
}

/** The sentence under the title: where things stand, and what to do next. */
function leadFor(state: {
  readonly plan: PlanSummary | null;
  readonly busy: boolean;
  /** A build on this screen stopped at a step. */
  readonly stopped: boolean;
  /** A build of this plan was started and has not finished. */
  readonly unfinished: boolean;
  readonly builtFromThisPlan: boolean;
}): string {
  const { plan } = state;
  if (plan === null) {
    return "This outlet has no plan yet. Make the plan and approve it, then build the program here.";
  }
  if (!plan.approved) {
    return `Plan version ${plan.version} is a draft. Approve it, then build the program here. Nothing is built until a plan is approved.`;
  }
  if (state.busy) {
    return `Building the program from plan version ${plan.version}. Each step is saved as it finishes.`;
  }
  if (state.stopped) {
    return "The build stopped at one step. Nothing it wrote was lost. Try again, or start over.";
  }
  if (state.unfinished) {
    return "A build of this plan was started and did not finish. Nothing it wrote was lost. Continue it, or start over.";
  }
  if (state.builtFromThisPlan) {
    return `The program below was built from this plan, version ${plan.version}. Building again saves a new version of it.`;
  }
  const menus = plural(plan.menus, "menu", "menus");
  return `Build the program from plan version ${plan.version}: lessons and quizzes for ${menus}, then flashcards, role play, and the exams. The checker reads it before it is saved.`;
}

/* The screen */

export function BuildView({ groupSlug, outletSlug, place, planPath, programPath, plan, program, latestReport, unfinished }: BuildViewProps) {
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [report, setReport] = useState<BuildReport | null>(latestReport);
  const [fresh, setFresh] = useState(false);
  const [open, setOpen] = useState<BuildRecord | null>(unfinished);

  // Leaving the page stops the screen from asking for the next step.
  useEffect(() => {
    if (!busy) {
      return;
    }
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const outlet = { groupSlug, outletSlug };

  function mark(key: string, change: Partial<Pick<Step, "status" | "line">>) {
    setRun((current) =>
      current === null ? current : { ...current, steps: current.steps.map((step) => (step.key === key ? { ...step, ...change } : step)) },
    );
  }

  /** Runs one writing step. Returns false after showing what went wrong. */
  async function runStep(key: string, body: Record<string, unknown>): Promise<boolean> {
    mark(key, { status: "working" });
    const result = await send({ ...outlet, ...body }, BuildStepReplySchema);
    if (!result.ok) {
      mark(key, { status: "failed" });
      setFailure(result.failure);
      return false;
    }
    mark(key, { status: "done", line: result.data.line });
    return true;
  }

  /** Runs a build's steps in order. Steps that are already saved answer at once, so this also continues a build. */
  async function drive(build: BuildRecord) {
    const buildId = build.buildId;
    setRun({ build, steps: stepsFor(build) });
    setOpen(build);

    for (const menu of build.menus) {
      if (!(await runStep(lessonsKey(menu.menuId), { action: "lessons", buildId, menuId: menu.menuId }))) {
        return;
      }
    }
    const [cards, scenarios] = await Promise.all([
      runStep(FLASHCARDS_KEY, { action: "flashcards", buildId }),
      runStep(ROLE_PLAY_KEY, { action: "role_play", buildId }),
    ]);
    if (!cards || !scenarios) {
      return;
    }

    // The checker reads a finished program, one menu at a time, then the flashcards and the synopsis.
    for (const menu of build.menus) {
      if (!(await runStep(checkLessonsKey(menu.menuId), { action: "check_lessons", buildId, menuId: menu.menuId }))) {
        return;
      }
    }
    if (!(await runStep(CHECK_CARDS_KEY, { action: "check_cards", buildId }))) {
      return;
    }

    mark(FINISH_KEY, { status: "working" });
    const finished = await send({ ...outlet, action: "finish", buildId }, BuildFinishReplySchema);
    if (!finished.ok) {
      mark(FINISH_KEY, { status: "failed" });
      setFailure(finished.failure);
      return;
    }
    mark(FINISH_KEY, { status: "done", line: `Saved as version ${finished.data.report.programVersion}.` });
    setReport(finished.data.report);
    setFresh(true);
    setOpen(null);
  }

  /** Runs one press of a button. The buttons stay off until it finishes, whatever happens. */
  async function work(job: () => Promise<void>) {
    if (busy) {
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await job();
    } finally {
      setBusy(false);
    }
  }

  function startNew() {
    if (plan === null || !plan.approved) {
      return;
    }
    const planVersion = plan.version;
    void work(async () => {
      setRun(null);
      const started = await send({ ...outlet, action: "start", planVersion }, BuildStartReplySchema);
      if (!started.ok) {
        setFailure(started.failure);
        return;
      }
      await drive(started.data.build);
    });
  }

  function carryOn(build: BuildRecord) {
    void work(async () => {
      const resumed = await send({ ...outlet, action: "resume", buildId: build.buildId }, BuildStartReplySchema);
      if (!resumed.ok) {
        setFailure(resumed.failure);
        return;
      }
      await drive(resumed.data.build);
    });
  }

  // The line of steps above the card (decision 109). This screen read the plan, so it knows whether the latest one is approved.
  const nav = (
    <OutletNav
      groupSlug={groupSlug}
      outletSlug={outletSlug}
      place={place}
      current="build"
      done={stepsDone({ menusRead: plan !== null, planApproved: plan !== null && plan.approved, programBuilt: program !== null })}
    />
  );
  const canBuild = plan !== null && plan.approved;
  const builtFromThisPlan = report !== null && plan !== null && report.planVersion === plan.version;

  const lead = leadFor({ plan, busy, stopped: open !== null && run !== null, unfinished: open !== null, builtFromThisPlan });

  return (
    <section className={styles.page}>
      {nav}
      <div className={styles.card}>
        <h1 className={styles.title}>Build</h1>
        <p className={styles.place}>{place}</p>
        <p className={styles.lead}>{lead}</p>

        <div className={styles.sections}>
          {run !== null && (
            <section className={styles.section} aria-label="Build steps">
              <ol className={styles.steps}>
                {run.steps.map((step) => (
                  <StepRow key={step.key} step={step} />
                ))}
              </ol>
            </section>
          )}

          {busy && (
            <p className={styles.working} role="status">
              <LoaderCircle aria-hidden="true" size={16} className={`${styles.icon} ${styles.spin}`} />
              <span>
                Building. This takes several minutes. Keep this tab open until it finishes. <Elapsed />
              </span>
            </p>
          )}
          {failure !== null && <FailureNotice failure={failure} />}
          {fresh && !busy && failure === null && (
            <p className={`${styles.notice} ${styles.noticeDone}`} role="status">
              <CircleCheck aria-hidden="true" size={16} className={styles.icon} />
              <span>The program is built, checked, and saved.</span>
            </p>
          )}

          <div className={styles.actions}>
            {!canBuild ? (
              <Link href={planPath} className={styles.primaryButton}>
                Go to the plan
              </Link>
            ) : busy ? (
              <button type="button" className={styles.primaryButton} disabled>
                Building
              </button>
            ) : open !== null ? (
              <>
                <button type="button" className={styles.primaryButton} onClick={() => carryOn(open)}>
                  {run !== null ? "Try again" : "Continue the build"}
                </button>
                <button type="button" className={styles.secondaryButton} onClick={startNew}>
                  Start over
                </button>
              </>
            ) : builtFromThisPlan ? (
              <button type="button" className={styles.secondaryButton} onClick={startNew}>
                Build again
              </button>
            ) : (
              <button type="button" className={styles.primaryButton} onClick={startNew}>
                Build the program
              </button>
            )}
          </div>

          {report !== null && <Report report={report} program={program} programPath={programPath} />}
        </div>
      </div>
    </section>
  );
}
