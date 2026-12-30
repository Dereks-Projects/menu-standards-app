/*
 * Location: menu-standards-app/src/components/reader/ReaderPages.tsx
 *
 * What each secret link page draws (decision 107). An employee's link
 * (/learn/{code}) and a manager's link (/share/{code}) show the same
 * program, so their pages are written once, here. Each page file under
 * src/app/learn/[token]/ and src/app/share/[token]/ is a few lines that
 * name its audience and call one of these.
 *
 * Every function here does the same two things first:
 * 1. Opens the link (src/lib/links/open-link.ts). That is the only lock a
 *    link page has, so no page can skip it.
 * 2. Shows the closed message when the link does not open.
 * After that it draws from the reader's copy of the program
 * (src/lib/links/reader.ts), using the same pieces the Admin's own
 * screens use (src/components/formats/), so a link shows exactly what was
 * approved.
 *
 * The two audiences differ in one place, the first page:
 * - An employee opens on a welcome: what this is, three steps, and one
 *   button to begin. It shows no counts (decision 85).
 * - A manager opens on an overview: the synopsis, the counts, and every
 *   lesson.
 *
 * Every page is read only. Quizzes and the exam are checked in the
 * browser, and nothing a visitor taps is recorded or sent anywhere
 * (decision 88). Scoring a role play answer by AI is not built.
 *
 * Server only: these functions read storage through open-link.ts. They
 * return what a page draws. They are not components, because each one
 * waits for storage.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { ExamView } from "@/components/formats/ExamView";
import { FlashcardDeck } from "@/components/formats/FlashcardDeck";
import { LessonView } from "@/components/formats/LessonView";
import { RolePlayList } from "@/components/formats/RolePlayList";
import { type LinkParams, openLink, type OpenLink } from "@/lib/links/open-link";
import type { ReaderAudience, ReaderLesson } from "@/lib/links/reader";
import { IdSchema, type Track } from "@/lib/schemas/common";
import { lessonRows } from "@/lib/schemas/program";

import programStyles from "@/components/program/Program.module.css";

import { ReaderClosed, ReaderFrame, lessonsPath, lessonsTab } from "./ReaderFrame";

import styles from "./Reader.module.css";

/** The address parts a lesson page receives from its folder names. */
export type LessonLinkParams = Promise<{ token: string; lesson: string }>;

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food",
  beverage: "Beverage",
};

/* The same words the Admin's own screens use over each format. */
const FLASHCARDS_LEAD = "One card for each key word on the menus. Say what it means, then turn the card over.";
const ROLE_PLAY_LEAD = "A guest asks a question. Say your answer out loud, then open a good answer and compare.";
const EXAM_LEAD = "The exam is a gate. It draws on every lesson of a track, and says passed or not passed yet.";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The browser tab's title for a link page. An open link is titled as the
 * property's edition: "Bourbon Steak Edition | Menu Standards"
 * (decision 86). A link that does not open keeps the site's plain title,
 * so a tab never names a property to someone without a working code.
 * Link pages also tell the browser to send no referrer, as their headers
 * do (next.config.ts), so the address is never passed to another site.
 */
export async function readerMetadata(audience: ReaderAudience, params: LinkParams): Promise<Metadata> {
  const { token } = await params;
  const link = await openLink(audience, token);
  return link.state === "open" ? { title: link.edition, referrer: "no-referrer" } : { referrer: "no-referrer" };
}

/** The lessons of each track, as a numbered list. "withFacts" adds what each lesson holds, for a manager. */
function lessonList(link: OpenLink, withFacts: boolean) {
  return link.program.tracks.map((track) => {
    const lessons = link.program.lessons.filter((entry) => entry.lesson.track === track);
    return (
      <section key={track} className={programStyles.track} aria-labelledby={`track-${track}`}>
        <h2 id={`track-${track}`} className={programStyles.trackTitle}>
          {TRACK_LABELS[track]} lessons
        </h2>
        <ol className={programStyles.lessons}>
          {lessons.map(({ lesson }, index) => {
            const tools = lesson.parts.filter((part) => part.tool !== null).length;
            return (
              <li key={lesson.lessonId}>
                <Link href={`${link.base}/course/${lesson.lessonId}`} prefetch={false} className={programStyles.lesson}>
                  <span className={programStyles.lessonNumber}>{index + 1}</span>
                  <span className={programStyles.lessonText}>
                    <span className={programStyles.lessonTitle}>{lesson.title}</span>
                    {withFacts && (
                      <span className={programStyles.lessonFacts}>
                        {plural(lessonRows(lesson).length, "menu item", "menu items")}, {plural(tools, "practice tool", "practice tools")}, and a quiz
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    );
  });
}

/** "Welcome to the Bourbon Steak Edition", or "Welcome to The Lido Edition" for a name that brings its own "The". */
function welcomeTitle(edition: string): string {
  return /^the\s/i.test(edition) ? `Welcome to ${edition}` : `Welcome to the ${edition}`;
}

/** An employee's first page: the welcome (decision 85). It shows no counts. */
function welcome(link: OpenLink) {
  const first = link.program.lessons[0];
  const steps = ["Read the lessons.", "Practice with flashcards and role play.", "Take the exam."];
  return (
    <ReaderFrame link={link} current="home" eyebrow="Menu training" title={welcomeTitle(link.edition)} detail={link.place}>
      <p className={programStyles.lead}>This is your menu training. It teaches what we serve and what to say to a guest.</p>
      <ol className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step} className={styles.step}>
            <span className={programStyles.lessonNumber} aria-hidden="true">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      {first !== undefined && (
        <div className={programStyles.actions}>
          <Link href={`${link.base}/course/${first.lesson.lessonId}`} prefetch={false} className={programStyles.primaryButton}>
            Start the first lesson
          </Link>
        </div>
      )}
    </ReaderFrame>
  );
}

/** A manager's first page: the synopsis, the counts, and every lesson. */
function overview(link: OpenLink) {
  const { program } = link;
  const scenarios = program.rolePlay.reduce((total, group) => total + group.scenarios.length, 0);
  const examQuestions = program.exams.reduce((total, exam) => total + exam.questions.length, 0);
  const tiles = [
    { href: `${link.base}/flashcards`, name: "Flashcards", detail: plural(program.flashcards.length, "card", "cards") },
    { href: `${link.base}/role-play`, name: "Role play", detail: plural(scenarios, "scenario", "scenarios") },
    { href: `${link.base}/exam`, name: "Exam", detail: plural(examQuestions, "question", "questions") },
  ];
  return (
    <ReaderFrame link={link} current="home" eyebrow="Manager view" title={link.edition} detail={link.place}>
      {program.synopsis !== null && <p className={programStyles.synopsis}>{program.synopsis}</p>}
      <ul className={programStyles.tiles}>
        {tiles.map((tile) => (
          <li key={tile.name}>
            <Link href={tile.href} prefetch={false} className={programStyles.tile}>
              <span className={programStyles.tileName}>{tile.name}</span>
              <span className={programStyles.tileDetail}>{tile.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
      {lessonList(link, true)}
    </ReaderFrame>
  );
}

/** The first page of a link: the welcome for an employee, the overview for a manager. */
export async function readerHomePage(audience: ReaderAudience, params: LinkParams) {
  const { token } = await params;
  const link = await openLink(audience, token);
  if (link.state !== "open") {
    return <ReaderClosed state={link.state} />;
  }
  return link.audience === "student" ? welcome(link) : overview(link);
}

/** Every lesson, by track. An employee's Lessons tab. */
export async function readerLessonsPage(audience: ReaderAudience, params: LinkParams) {
  const { token } = await params;
  const link = await openLink(audience, token);
  if (link.state !== "open") {
    return <ReaderClosed state={link.state} />;
  }
  return (
    <ReaderFrame link={link} current="lessons" title="Lessons">
      {lessonList(link, false)}
    </ReaderFrame>
  );
}

/**
 * One lesson. A lesson that is not in the program gets a plain way back
 * to the list. That happens to a saved address after the program is built
 * again, because a new build writes new lessons.
 */
export async function readerLessonPage(audience: ReaderAudience, params: LessonLinkParams) {
  const { token, lesson: lessonId } = await params;
  const link = await openLink(audience, token);
  if (link.state !== "open") {
    return <ReaderClosed state={link.state} />;
  }
  const listPath = lessonsPath(link);
  const lessons = link.program.lessons;
  const found: ReaderLesson | undefined = IdSchema.safeParse(lessonId).success ? lessons.find((entry) => entry.lesson.lessonId === lessonId) : undefined;
  if (found === undefined) {
    return (
      <ReaderFrame link={link} current={lessonsTab(link)} title="This lesson has moved">
        <p className={programStyles.lead}>The program was updated, and this lesson is no longer at this address.</p>
        <div className={programStyles.actions}>
          <Link href={listPath} prefetch={false} className={programStyles.primaryButton}>
            See all lessons
          </Link>
        </div>
      </ReaderFrame>
    );
  }

  // Lessons follow one another within a track.
  const inTrack = lessons.filter((entry) => entry.lesson.track === found.lesson.track);
  const following = inTrack[inTrack.indexOf(found) + 1];
  return (
    <ReaderFrame link={link} current={lessonsTab(link)} title={found.lesson.title} detail={`${TRACK_LABELS[found.lesson.track]} lesson`}>
      <LessonView
        lesson={found.lesson}
        quiz={found.quiz}
        next={following === undefined ? null : { href: `${link.base}/course/${following.lesson.lessonId}`, title: following.lesson.title }}
        homePath={listPath}
      />
    </ReaderFrame>
  );
}

export async function readerFlashcardsPage(audience: ReaderAudience, params: LinkParams) {
  const { token } = await params;
  const link = await openLink(audience, token);
  if (link.state !== "open") {
    return <ReaderClosed state={link.state} />;
  }
  return (
    <ReaderFrame link={link} current="flashcards" title="Flashcards">
      <p className={programStyles.lead}>{FLASHCARDS_LEAD}</p>
      <FlashcardDeck cards={link.program.flashcards} />
    </ReaderFrame>
  );
}

export async function readerRolePlayPage(audience: ReaderAudience, params: LinkParams) {
  const { token } = await params;
  const link = await openLink(audience, token);
  if (link.state !== "open") {
    return <ReaderClosed state={link.state} />;
  }
  const groups = link.program.rolePlay;
  return (
    <ReaderFrame link={link} current="role-play" title="Role play">
      <p className={programStyles.lead}>{ROLE_PLAY_LEAD}</p>
      {groups.length === 0 ? <p className={programStyles.lead}>This program has no role play.</p> : <RolePlayList groups={groups} />}
    </ReaderFrame>
  );
}

/**
 * The exams, one for each track. The answers travel to the browser with
 * the questions and are checked there, and nothing is recorded
 * (decision 88). That suits a practice gate. An exam whose result is kept
 * would be checked on the server instead.
 */
export async function readerExamPage(audience: ReaderAudience, params: LinkParams) {
  const { token } = await params;
  const link = await openLink(audience, token);
  if (link.state !== "open") {
    return <ReaderClosed state={link.state} />;
  }
  return (
    <ReaderFrame link={link} current="exam" title="Exam">
      <p className={programStyles.lead}>{EXAM_LEAD}</p>
      <ExamView exams={link.program.exams} />
    </ReaderFrame>
  );
}
