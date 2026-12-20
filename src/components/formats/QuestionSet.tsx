/*
 * Location: menu-standards-app/src/components/formats/QuestionSet.tsx
 *
 * A set of multiple-choice questions, used three ways:
 * - the check that closes a lesson, and the lesson's quiz: each answer is
 *   marked the moment it is picked, with one plain sentence of why,
 * - the exam for a track: every question is answered first, then all are
 *   checked together against the pass mark (decision 68). The exam is a
 *   gate: it says passed or not passed yet.
 *
 * Every question was built by code from the menu's own facts
 * (src/lib/engine/quiz-templates.ts), so the answers can be trusted.
 * Nothing is sent anywhere and nothing is recorded. The app is static
 * (decision 88), so a score is gone when the page is left.
 *
 * Right and wrong are always shown with a word and an icon, never by color
 * alone.
 */

"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useState } from "react";

import styles from "./Formats.module.css";

/** One question, as the screen needs it. The rest of the question's record stays on the server. */
export type AskedQuestion = {
  readonly questionId: string;
  readonly prompt: string;
  readonly options: readonly string[];
  /** The right choice, by position in options, counting from 0. */
  readonly answer: number;
  readonly explanation: string;
};

type QuestionSetProps = {
  readonly questions: readonly AskedQuestion[];
  /** "practice" marks each answer at once. "exam" checks them all together against the pass mark. */
  readonly mode: "practice" | "exam";
  /** The pass mark, in percent. Used by the exam. */
  readonly passThreshold?: number;
};

type Picks = Readonly<Record<string, number>>;

export function QuestionSet({ questions, mode, passThreshold = 80 }: QuestionSetProps) {
  const [picks, setPicks] = useState<Picks>({});
  const [checked, setChecked] = useState(false);

  const isExam = mode === "exam";
  const answered = questions.filter((question) => picks[question.questionId] !== undefined).length;
  const allAnswered = answered === questions.length;
  const right = questions.filter((question) => picks[question.questionId] === question.answer).length;
  const percent = questions.length === 0 ? 0 : Math.round((right / questions.length) * 100);
  const passed = percent >= passThreshold;
  const reset = () => {
    setPicks({});
    setChecked(false);
  };

  return (
    <div className={styles.questions}>
      <ol className={styles.questionList}>
        {questions.map((question) => {
          const picked = picks[question.questionId];
          // In practice an answer is final once picked. In the exam it can change until everything is checked.
          const revealed = isExam ? checked : picked !== undefined;
          return (
            <li key={question.questionId} className={styles.question}>
              <p className={styles.questionPrompt}>{question.prompt}</p>
              <div className={styles.choices}>
                {question.options.map((option, index) => {
                  const isPicked = picked === index;
                  const marked = !revealed ? "" : index === question.answer ? styles.optionRight : isPicked ? styles.optionWrong : "";
                  return (
                    <button
                      key={option}
                      type="button"
                      className={`${styles.option} ${!revealed && isPicked ? styles.optionHeld : ""} ${marked}`}
                      aria-pressed={isPicked}
                      disabled={revealed}
                      onClick={() => setPicks((current) => ({ ...current, [question.questionId]: index }))}
                    >
                      {option}
                      {revealed && index === question.answer && <span className={styles.mark}>Right answer</span>}
                      {revealed && isPicked && index !== question.answer && <span className={styles.mark}>Your answer</span>}
                    </button>
                  );
                })}
              </div>
              {revealed && picked !== undefined && (
                <p className={`${styles.verdict} ${picked === question.answer ? styles.verdictRight : styles.verdictWrong}`} role="status">
                  {picked === question.answer ? (
                    <CircleCheck aria-hidden="true" size={16} className={styles.icon} />
                  ) : (
                    <CircleAlert aria-hidden="true" size={16} className={styles.icon} />
                  )}
                  <span>
                    {picked === question.answer ? "Right." : "Not quite."} {question.explanation}
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {isExam && !checked && (
        <div className={styles.questionActions}>
          <button type="button" className={styles.primaryButton} disabled={!allAnswered} onClick={() => setChecked(true)}>
            Check my answers
          </button>
          <p className={styles.hint}>
            {answered} of {questions.length} answered. The pass mark is {passThreshold} percent.
          </p>
        </div>
      )}

      {isExam && checked && (
        <div className={styles.questionActions}>
          <p className={`${styles.score} ${passed ? styles.verdictRight : styles.verdictWrong}`} role="status">
            {passed ? (
              <CircleCheck aria-hidden="true" size={18} className={styles.icon} />
            ) : (
              <CircleAlert aria-hidden="true" size={18} className={styles.icon} />
            )}
            <span>
              {right} of {questions.length} right, {percent} percent. {passed ? "Passed." : `Not passed yet. The pass mark is ${passThreshold} percent.`}
            </span>
          </p>
          <button type="button" className={styles.smallButton} onClick={reset}>
            Try again
          </button>
        </div>
      )}

      {!isExam && allAnswered && questions.length > 0 && (
        <div className={styles.questionActions}>
          <p className={styles.score} role="status">
            You got {right} of {questions.length}.
          </p>
          <button type="button" className={styles.smallButton} onClick={reset}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
