/*
 * Location: menu-standards-app/src/components/formats/LessonView.tsx
 *
 * One lesson, the way the approved pattern lays it out (decisions 81 and
 * 91): a written piece with practice between its parts.
 *
 * Top to bottom:
 * 1. Start here: two short paragraphs on what the lesson is for.
 * 2. Each numbered part: sentences that teach, then the menu items the
 *    part covers, then one practice tool where a tool earned its place.
 * 3. Check yourself: three questions that close the lesson.
 * 4. The lesson's quiz, folded shut until it is opened.
 * 5. The way on to the next lesson.
 *
 * A menu item shows its name, its price, and its card (decision 102):
 * what it is, the words printed with it that are worth knowing, and one
 * thing to say to a guest. A program built before the item card has only
 * the first of those, and shows it as a plain line. Opening an item shows
 * the menu line exactly as printed, typos included (decision 50).
 * A star marks an item the menu marks as raw or undercooked (decision 51).
 * Allergens are not shown on this screen: the reader records only what a
 * menu prints, which is never the whole picture, and how to show them is
 * still to be settled.
 *
 * This file has no hooks, so the writing renders on the server. The parts
 * that respond to taps are PracticeTool and QuestionSet.
 */

import Link from "next/link";

import type { Lesson } from "@/lib/schemas/program";
import type { Question } from "@/lib/schemas/quiz";

import { asked } from "./asked";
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

export function LessonView({ lesson, quiz, next, homePath }: LessonViewProps) {
  const hasStar = lesson.parts.some((part) => part.rows.some((row) => row.consumerAdvisory));
  return (
    <article className={styles.lesson}>
      <section className={styles.startHere} aria-label="Start here">
        <h2 className={styles.startTitle}>Start here</h2>
        {lesson.startHere.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </section>

      {lesson.parts.map((part, index) => (
        <section key={part.partId} className={styles.part} aria-labelledby={part.partId}>
          <h2 id={part.partId} className={styles.partTitle}>
            <span className={styles.partNumber}>{index + 1}</span>
            {part.heading}
          </h2>
          {part.paragraphs.map((paragraph) => (
            <p key={paragraph} className={styles.prose}>
              {paragraph}
            </p>
          ))}

          {part.rows.length > 0 && (
            <ul className={styles.rows}>
              {part.rows.map((row) => (
                <li key={`${row.menuId}-${row.itemId}`}>
                  <details className={styles.row}>
                    <summary className={styles.rowTop}>
                      <span className={styles.rowText}>
                        <span className={styles.rowName}>
                          {row.name}
                          {row.consumerAdvisory && (
                            <span className={styles.star} title="Can be served raw or undercooked">
                              {" "}
                              *
                            </span>
                          )}
                        </span>
                        {row.wordsToKnow === "" && row.sayIt === "" ? (
                          <span className={styles.rowLine}>{row.plainLine}</span>
                        ) : (
                          <span className={styles.card}>
                            <span className={styles.cardPiece}>
                              <span className={styles.cardTag}>What it is</span>
                              {row.plainLine}
                            </span>
                            {row.wordsToKnow !== "" && (
                              <span className={styles.cardPiece}>
                                <span className={styles.cardTag}>Words to know</span>
                                {row.wordsToKnow}
                              </span>
                            )}
                            {row.sayIt !== "" && (
                              <span className={styles.cardPiece}>
                                <span className={styles.cardTag}>Say it</span>
                                <span className={styles.cardSay}>&ldquo;{row.sayIt}&rdquo;</span>
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                      {row.price !== "" && <span className={styles.rowPrice}>{row.price}</span>}
                    </summary>
                    <div className={styles.printed}>
                      <p className={styles.printedLabel}>On the menu, as printed</p>
                      <p className={styles.printedName}>
                        {row.printed.name}
                        {row.printed.price !== "" && <span className={styles.printedPrice}> {row.printed.price}</span>}
                      </p>
                      {row.printed.description !== "" && <p>{row.printed.description}</p>}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}

          {part.tool !== null && <PracticeTool tool={part.tool} />}
        </section>
      ))}

      {hasStar && <p className={styles.starNote}>* The menu marks this item as one that can be served raw or undercooked.</p>}

      <section className={styles.part} aria-label="Check yourself">
        <h2 className={styles.partTitle}>Check yourself</h2>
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
    </article>
  );
}
