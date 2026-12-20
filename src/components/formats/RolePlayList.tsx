/*
 * Location: menu-standards-app/src/components/formats/RolePlayList.tsx
 *
 * Role play: a guest's question, a good answer, and what a good answer
 * says (decision 97). Each scenario practices one lesson, so they are
 * listed under the lesson they belong to.
 *
 * The answer stays folded shut until it is opened, so a server can say
 * their own answer out loud first, then compare. Scoring an answer by AI
 * comes later (src/app/api/roleplay/score in the build plan).
 *
 * No hooks and no browser code: the folding is the browser's own, so this
 * renders on the server and works without scripts.
 */

import styles from "./Formats.module.css";

/** One scenario, as the screen needs it. */
export type ShownScenario = {
  readonly scenarioId: string;
  readonly guestQuestion: string;
  readonly modelAnswer: string;
  /** What a good answer says, as short points. */
  readonly rubric: readonly string[];
};

/** The scenarios for one lesson. */
export type ScenarioGroup = {
  readonly lessonId: string;
  readonly lessonTitle: string;
  readonly scenarios: readonly ShownScenario[];
};

export function RolePlayList({ groups }: { readonly groups: readonly ScenarioGroup[] }) {
  return (
    <div className={styles.scenes}>
      {groups.map((group) => (
        <section key={group.lessonId} className={styles.sceneGroup} aria-label={group.lessonTitle}>
          <h3 className={styles.sceneLesson}>{group.lessonTitle}</h3>
          <ul className={styles.sceneList}>
            {group.scenarios.map((scenario) => (
              <li key={scenario.scenarioId} className={styles.scene}>
                <p className={styles.guest}>
                  <span className={styles.guestLabel}>A guest asks</span>
                  {scenario.guestQuestion}
                </p>
                <details className={styles.sceneAnswer}>
                  <summary>Show a good answer</summary>
                  <p className={styles.sceneModel}>{scenario.modelAnswer}</p>
                  <p className={styles.sceneRubricTitle}>A good answer:</p>
                  <ul className={styles.sceneRubric}>
                    {scenario.rubric.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
