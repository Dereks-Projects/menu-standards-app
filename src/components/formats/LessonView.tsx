/*
 * Location: menu-standards-app/src/components/formats/LessonView.tsx
 *
 * One lesson, read one part at a time (decisions 81, 91, and 113). The
 * team reads it on a phone, and the Admin's Lessons tab shows the very
 * same thing.
 *
 * What the reader moves through, one screen each:
 * 1. Each part: its heading, the sentences that teach, the menu items it
 *    covers, the words to know, and one practice tool where a tool earned
 *    its place. The first part opens with "Start here": two short
 *    paragraphs on what the lesson is for.
 * 2. Check yourself: three questions that close the lesson, the lesson's
 *    quiz folded shut until it is opened, and the way on to the next
 *    lesson.
 * LessonPager.tsx shows one of these at a time and draws the bar and the
 * Next button. It keeps the screen being shown in the page's address
 * ("#part-2", "#check"), so a refresh stays on the same part and the
 * browser's Back goes to the part before.
 *
 * A menu item is closed until it is tapped (decision 113): its name and
 * its price. Opening it shows its card (decision 102): what it is, one
 * thing to say to a guest, and the menu line exactly as printed, typos
 * included (decision 50). A name the menu prints in capital letters is
 * shown in title case (lesson-text.ts). The printed line is never changed.
 *
 * The words to know are said once for a part, in one box under its items,
 * and no longer on every card.
 *
 * A star marks an item the menu marks as raw or undercooked (decision 51).
 * Allergens are not shown on this screen: the reader records only what a
 * menu prints, which is never the whole picture, and how to show them is
 * still to be settled.
 *
 * This file has no hooks, so the writing renders on the server. The parts
 * that respond to taps are LessonPager, PracticeTool, and QuestionSet.
 */

import Link from "next/link";

import type { ItemRow, Lesson } from "@/lib/schemas/program";
import type { Question } from "@/lib/schemas/quiz";

import { asked } from "./asked";
import { LessonPager, type LessonStep } from "./LessonPager";
import { shownName, wordsOnce } from "./lesson-text";
import { PracticeTool } from "./PracticeTool";
import { QuestionSet } from "./QuestionSet";

import styles from "./Formats.module.css";

type LessonViewProps = {
  readonly lesson: Lesson;
  /** The questions of the lesson's quiz. Empty when the program holds no quiz for it. */
  readonly quiz: readonly Question[];
  /** The lesson that follows this one, or null for the last. */
  readonly next: { readonly href: string; readonly title: string } | null;
  /** The program home, where every lesson is listed. */
  readonly homePath: string;
};

const CHECK_NAME = "Check yourself";

/** One menu item: closed until tapped, then its card and its printed line. */
function Item({ row }: { readonly row: ItemRow }) {
  return (
    <details className={styles.item}>
      <summary className={styles.itemTop}>
        <span className={styles.itemName}>
          {shownName(row.name)}
          {row.consumerAdvisory && (
            <span className={styles.star} title="Can be served raw or undercooked">
              {" "}
              *
            </span>
          )}
        </span>
        {row.price !== "" && <span className={styles.itemPrice}>{row.price}</span>}
        <svg aria-hidden="true" className={styles.itemChevron} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className={styles.itemBody}>
        <p>{row.plainLine}</p>
        {row.sayIt !== "" && (
          <p className={styles.itemSay}>
            <span className={styles.itemTag}>Say it</span>
            &ldquo;{row.sayIt}&rdquo;
          </p>
        )}
        <div className={styles.printed}>
          <p className={styles.printedLabel}>On the menu, as printed</p>
          <p className={styles.printedName}>
            {row.printed.name}
            {row.printed.price !== "" && <span className={styles.printedPrice}> {row.printed.price}</span>}
          </p>
          {row.printed.description !== "" && <p>{row.printed.description}</p>}
        </div>
      </div>
    </details>
  );
}

export function LessonView({ lesson, quiz, next, homePath }: LessonViewProps) {
  const partCount = lesson.parts.length;
  const checkId = `check-${lesson.lessonId}`;
  const steps: LessonStep[] = [
    ...lesson.parts.map((part, index) => ({ id: part.partId, label: `Part ${index + 1} of ${partCount}`, name: part.heading, anchor: `part-${index + 1}` })),
    { id: checkId, label: CHECK_NAME, name: CHECK_NAME, anchor: "check" },
  ];

  return (
    <article className={styles.lesson}>
      <LessonPager steps={steps}>
        {lesson.parts.map((part, index) => {
          const words = wordsOnce(part.rows);
          const hasStar = part.rows.some((row) => row.consumerAdvisory);
          return (
            <div key={part.partId} className={styles.lessonPage}>
              {index === 0 && (
                <section className={styles.startHere} aria-label="Start here">
                  <h2 className={styles.startTitle}>Start here</h2>
                  {lesson.startHere.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </section>
              )}

              <section className={styles.part} aria-labelledby={part.partId}>
                <h2 id={part.partId} className={styles.partTitle}>
                  {part.heading}
                </h2>
                {part.paragraphs.map((paragraph) => (
                  <p key={paragraph} className={styles.prose}>
                    {paragraph}
                  </p>
                ))}

                {part.rows.length > 0 && (
                  <>
                    <h3 className={styles.itemsTitle}>On the menu. Tap one to open it</h3>
                    <ul className={styles.items}>
                      {part.rows.map((row) => (
                        <li key={`${row.menuId}-${row.itemId}`} className={styles.itemRow}>
                          <Item row={row} />
                        </li>
                      ))}
                    </ul>
                    {hasStar && <p className={styles.starNote}>* The menu marks this item as one that can be served raw or undercooked.</p>}
                  </>
                )}

                {words.length > 0 && (
                  <div className={styles.words}>
                    <h3 className={styles.wordsTitle}>Words to know</h3>
                    <p>{words.join(" ")}</p>
                  </div>
                )}

                {part.tool !== null && <PracticeTool tool={part.tool} />}
              </section>
            </div>
          );
        })}

        <div key={checkId} className={styles.lessonPage}>
          <section className={styles.part} aria-labelledby={checkId}>
            <h2 id={checkId} className={styles.partTitle}>
              {CHECK_NAME}
            </h2>
            <QuestionSet questions={asked(lesson.check)} mode="practice" />
          </section>

          {quiz.length > 0 && (
            <details className={styles.quiz}>
              <summary>Take the lesson quiz ({quiz.length} questions)</summary>
              <QuestionSet questions={asked(quiz)} mode="practice" />
            </details>
          )}

          <nav className={styles.lessonEnd} aria-label="Where next">
            {next !== null ? (
              <Link href={next.href} className={styles.primaryButton}>
                Next lesson: {next.title}
              </Link>
            ) : (
              <p className={styles.hint}>That was the last lesson.</p>
            )}
            <Link href={homePath} className={styles.textButton}>
              All lessons
            </Link>
          </nav>
        </div>
      </LessonPager>
    </article>
  );
}
