/*
 * Location: menu-standards-app/src/components/formats/ExamView.tsx
 *
 * The exam screen: one exam for each track the program teaches
 * (decision 97). When a program has both a food and a beverage exam, the
 * chips at the top choose between them. Each exam is a gate with its own
 * pass mark, 80 percent unless the plan set another (decision 68).
 *
 * The questions themselves are drawn by QuestionSet. Changing track starts
 * that track's exam fresh.
 */

"use client";

import { useState } from "react";

import type { Track } from "@/lib/schemas/common";

import { type AskedQuestion, QuestionSet } from "./QuestionSet";

import styles from "./Formats.module.css";

/** One track's exam, as the screen needs it. */
export type ShownExam = {
  readonly track: Track;
  readonly passThreshold: number;
  readonly questions: readonly AskedQuestion[];
};

const TRACK_LABELS: Readonly<Record<Track, string>> = {
  food: "Food",
  beverage: "Beverage",
};

export function ExamView({ exams }: { readonly exams: readonly ShownExam[] }) {
  const [track, setTrack] = useState<Track | null>(exams[0]?.track ?? null);
  const exam = exams.find((entry) => entry.track === track) ?? exams[0];
  if (exam === undefined) {
    return <p className={styles.hint}>This program has no exam. An exam needs at least five questions on a track.</p>;
  }
  return (
    <div className={styles.deck}>
      {exams.length > 1 && (
        <div className={styles.chips} role="group" aria-label="Track">
          {exams.map((entry) => (
            <button
              key={entry.track}
              type="button"
              className={styles.chip}
              aria-pressed={entry.track === exam.track}
              onClick={() => setTrack(entry.track)}
            >
              {TRACK_LABELS[entry.track]}
            </button>
          ))}
        </div>
      )}
      <p className={styles.hint}>
        {TRACK_LABELS[exam.track]} exam: {exam.questions.length} questions. Answer every question, then check them together.
      </p>
      <QuestionSet key={exam.track} questions={exam.questions} mode="exam" passThreshold={exam.passThreshold} />
    </div>
  );
}
