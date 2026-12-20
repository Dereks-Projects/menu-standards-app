/*
 * Location: menu-standards-app/src/components/formats/PracticeTool.tsx
 *
 * The practice tools inside a lesson (decision 81): eight tools, one for
 * each kind in src/lib/schemas/practice.ts. A lesson is a written piece,
 * and after a part of it the reader practices what that part taught.
 *
 *   Flip     tap a card to turn it over
 *   Match    tap one from each side to join a pair
 *   Sort     place each card under a heading, one card at a time
 *   Rank     tap the cards in order
 *   Spot     pick out every card that fits
 *   Compare  two items side by side, then pick a side for each question
 *   Build    choose each part of one item
 *   Call     a guest says something, and the server picks the answer
 *
 * Every tool works by tapping, so it works the same on a phone as on a
 * desk. Nothing is dragged. Every answer comes from the tool itself, which
 * code built from the menu's own facts (decision 74). Nothing is sent
 * anywhere and nothing is recorded: the app is static (decision 88), so a
 * tool forgets its answers when the page is left.
 *
 * Right and wrong are always shown with a word and an icon, never by color
 * alone. Cards are put in a mixed order that is the same on every visit
 * (mixed-order.ts), and a tool never arrives already solved.
 */

"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { type ReactNode, useState } from "react";

import {
  type BuildTool,
  type CallTool,
  type CompareTool,
  type FlipTool,
  type MatchTool,
  PRACTICE_KIND_NAMES,
  type PracticeTool as Tool,
  type RankTool,
  type SortTool,
  type SpotTool,
} from "@/lib/schemas/practice";

import { mixedOrder } from "./mixed-order";

import styles from "./Formats.module.css";

/* Small pieces */

function Verdict({ right, children }: { readonly right: boolean; readonly children: ReactNode }) {
  return (
    <p className={`${styles.verdict} ${right ? styles.verdictRight : styles.verdictWrong}`} role="status">
      {right ? (
        <CircleCheck aria-hidden="true" size={16} className={styles.icon} />
      ) : (
        <CircleAlert aria-hidden="true" size={16} className={styles.icon} />
      )}
      <span>{children}</span>
    </p>
  );
}

function Again({ onClick }: { readonly onClick: () => void }) {
  return (
    <button type="button" className={styles.smallButton} onClick={onClick}>
      Try again
    </button>
  );
}

type Mark = "right" | "wrong" | "missed" | "plain";

/** The class for an option once its answer is known. */
function markClass(state: Mark): string {
  if (state === "right") {
    return `${styles.optionRight}`;
  }
  if (state === "wrong") {
    return `${styles.optionWrong}`;
  }
  if (state === "missed") {
    return `${styles.optionMissed}`;
  }
  return "";
}

/* Flip */

function Flip({ tool }: { readonly tool: FlipTool }) {
  const [position, setPosition] = useState(0);
  const [turned, setTurned] = useState(false);
  const card = tool.cards[position] ?? tool.cards[0];
  if (card === undefined) {
    return null;
  }
  const move = (step: number) => {
    setPosition((current) => (current + step + tool.cards.length) % tool.cards.length);
    setTurned(false);
  };
  return (
    <div className={styles.toolBody}>
      <button type="button" className={`${styles.flipCard} ${turned ? styles.flipCardBack : ""}`} onClick={() => setTurned((current) => !current)}>
        <span className={styles.flipSide}>{turned ? "Answer" : "Tap to turn over"}</span>
        <span className={styles.flipText}>{turned ? card.back : card.front}</span>
      </button>
      <div className={styles.stepper}>
        <button type="button" className={styles.smallButton} onClick={() => move(-1)}>
          Back
        </button>
        <span className={styles.count}>
          Card {position + 1} of {tool.cards.length}
        </span>
        <button type="button" className={styles.smallButton} onClick={() => move(1)}>
          Next
        </button>
      </div>
    </div>
  );
}

/* Match */

function Match({ tool }: { readonly tool: MatchTool }) {
  // Never line each card up with its partner.
  const rightOrder = mixedOrder(
    tool.pairs.length,
    tool.toolId,
    tool.pairs.map((_, index) => index),
  );
  const [joined, setJoined] = useState<readonly number[]>([]);
  const [held, setHeld] = useState<number | null>(null);
  const [missed, setMissed] = useState(false);
  const done = joined.length === tool.pairs.length;

  const pickRight = (pair: number) => {
    if (held === null) {
      return;
    }
    if (pair === held) {
      setJoined((current) => [...current, pair]);
      setMissed(false);
    } else {
      setMissed(true);
    }
    setHeld(null);
  };

  return (
    <div className={styles.toolBody}>
      <div className={styles.matchGrid}>
        <ul className={styles.matchSide}>
          {tool.pairs.map((pair, index) => (
            <li key={pair.left}>
              <button
                type="button"
                className={`${styles.option} ${joined.includes(index) ? styles.optionRight : ""} ${held === index ? styles.optionHeld : ""}`}
                disabled={joined.includes(index)}
                aria-pressed={held === index}
                onClick={() => {
                  setHeld(index);
                  setMissed(false);
                }}
              >
                {pair.left}
              </button>
            </li>
          ))}
        </ul>
        <ul className={styles.matchSide}>
          {rightOrder.map((index) => (
            <li key={tool.pairs[index]?.right ?? index}>
              <button
                type="button"
                className={`${styles.option} ${joined.includes(index) ? styles.optionRight : ""}`}
                disabled={joined.includes(index) || held === null}
                onClick={() => pickRight(index)}
              >
                {tool.pairs[index]?.right}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {missed && <Verdict right={false}>Not a pair. Pick one on the left and try again.</Verdict>}
      {done && <Verdict right>Every pair is joined.</Verdict>}
      {!done && !missed && <p className={styles.hint}>{held === null ? "Pick one on the left first." : "Now pick its partner on the right."}</p>}
      {done && (
        <Again
          onClick={() => {
            setJoined([]);
            setHeld(null);
          }}
        />
      )}
    </div>
  );
}

/* Sort */

function Sort({ tool }: { readonly tool: SortTool }) {
  const order = mixedOrder(tool.cards.length, tool.toolId);
  const [picks, setPicks] = useState<readonly number[]>([]);
  const [showLast, setShowLast] = useState(false);
  const position = picks.length;
  const lastCard = position > 0 ? tool.cards[order[position - 1] ?? 0] : undefined;
  const lastPick = picks[position - 1];
  const card = tool.cards[order[position] ?? -1];
  const rightCount = picks.filter((pick, index) => tool.cards[order[index] ?? -1]?.bucket === pick).length;

  if (showLast && lastCard !== undefined && lastPick !== undefined) {
    const right = lastCard.bucket === lastPick;
    return (
      <div className={styles.toolBody}>
        <p className={styles.sortCard}>{lastCard.label}</p>
        <Verdict right={right}>
          {right ? "Right." : "Not quite."} It goes under {tool.buckets[lastCard.bucket]}.
        </Verdict>
        <button type="button" className={styles.smallButton} onClick={() => setShowLast(false)}>
          {card === undefined ? "See the result" : "Next card"}
        </button>
      </div>
    );
  }

  if (card === undefined) {
    return (
      <div className={styles.toolBody}>
        <Verdict right={rightCount === tool.cards.length}>
          You placed {rightCount} of {tool.cards.length} correctly.
        </Verdict>
        <dl className={styles.answerKey}>
          {tool.buckets.map((bucket, index) => (
            <div key={bucket}>
              <dt>{bucket}</dt>
              <dd>
                {tool.cards
                  .filter((entry) => entry.bucket === index)
                  .map((entry) => entry.label)
                  .join(", ")}
              </dd>
            </div>
          ))}
        </dl>
        <Again onClick={() => setPicks([])} />
      </div>
    );
  }

  return (
    <div className={styles.toolBody}>
      <p className={styles.count}>
        Card {position + 1} of {tool.cards.length}
      </p>
      <p className={styles.sortCard}>{card.label}</p>
      <div className={styles.choices}>
        {tool.buckets.map((bucket, index) => (
          <button
            key={bucket}
            type="button"
            className={styles.option}
            onClick={() => {
              setPicks((current) => [...current, index]);
              setShowLast(true);
            }}
          >
            {bucket}
          </button>
        ))}
      </div>
    </div>
  );
}

/* Rank */

function Rank({ tool }: { readonly tool: RankTool }) {
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [checked, setChecked] = useState(false);
  const answer = tool.items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (tool.order === "highest_first" ? b.item.value - a.item.value : a.item.value - b.item.value));
  // Never show the cards already in the right order.
  const order = mixedOrder(
    tool.items.length,
    tool.toolId,
    answer.map((entry) => entry.index),
  );
  const allPicked = picked.length === tool.items.length;
  const right = allPicked && answer.every((entry, index) => picked[index] === entry.index);

  const toggle = (index: number) => {
    setPicked((current) => (current.includes(index) ? current.filter((entry) => entry !== index) : [...current, index]));
  };

  if (checked) {
    return (
      <div className={styles.toolBody}>
        <Verdict right={right}>{right ? "Right. That is the order." : "Not quite. This is the order."}</Verdict>
        <ol className={styles.rankAnswer}>
          {answer.map((entry) => (
            <li key={entry.item.label}>
              <span>{entry.item.label}</span>
              <span className={styles.rankShown}>{entry.item.shown}</span>
            </li>
          ))}
        </ol>
        <Again
          onClick={() => {
            setPicked([]);
            setChecked(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className={styles.toolBody}>
      <ul className={styles.choices}>
        {order.map((index) => {
          const place = picked.indexOf(index);
          return (
            <li key={tool.items[index]?.label ?? index}>
              <button
                type="button"
                className={`${styles.option} ${place >= 0 ? styles.optionHeld : ""}`}
                aria-pressed={place >= 0}
                onClick={() => toggle(index)}
              >
                {place >= 0 && <span className={styles.rankPlace}>{place + 1}</span>}
                {tool.items[index]?.label}
              </button>
            </li>
          );
        })}
      </ul>
      <p className={styles.hint}>Tap the cards in order. Tap a card again to take it back.</p>
      <button type="button" className={styles.smallButton} disabled={!allPicked} onClick={() => setChecked(true)}>
        Check the order
      </button>
    </div>
  );
}

/* Spot */

function Spot({ tool }: { readonly tool: SpotTool }) {
  const order = mixedOrder(tool.cards.length, tool.toolId);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [checked, setChecked] = useState(false);
  const hits = tool.cards.filter((card) => card.hit).length;
  const found = picked.filter((index) => tool.cards[index]?.hit === true).length;
  const wrong = picked.length - found;

  return (
    <div className={styles.toolBody}>
      <ul className={styles.choices}>
        {order.map((index) => {
          const card = tool.cards[index];
          if (card === undefined) {
            return null;
          }
          const isPicked = picked.includes(index);
          const state: Mark = !checked ? "plain" : card.hit && isPicked ? "right" : card.hit ? "missed" : isPicked ? "wrong" : "plain";
          return (
            <li key={card.label}>
              <button
                type="button"
                className={`${styles.option} ${!checked && isPicked ? styles.optionHeld : ""} ${markClass(state)}`}
                aria-pressed={isPicked}
                disabled={checked}
                onClick={() => setPicked((current) => (isPicked ? current.filter((entry) => entry !== index) : [...current, index]))}
              >
                {card.label}
                {state === "right" && <span className={styles.mark}>Right</span>}
                {state === "wrong" && <span className={styles.mark}>Not this one</span>}
                {state === "missed" && <span className={styles.mark}>Missed</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {checked ? (
        <>
          <Verdict right={found === hits && wrong === 0}>
            You found {found} of {hits}
            {wrong > 0 ? `, with ${wrong} that did not fit.` : "."}
          </Verdict>
          <Again
            onClick={() => {
              setPicked([]);
              setChecked(false);
            }}
          />
        </>
      ) : (
        <button type="button" className={styles.smallButton} disabled={picked.length === 0} onClick={() => setChecked(true)}>
          Check my picks
        </button>
      )}
    </div>
  );
}

/* Compare */

function Compare({ tool }: { readonly tool: CompareTool }) {
  const [answers, setAnswers] = useState<Readonly<Record<number, "left" | "right">>>({});
  return (
    <div className={styles.toolBody}>
      <table className={styles.compare}>
        <thead>
          <tr>
            <td />
            <th scope="col">{tool.left}</th>
            <th scope="col">{tool.right}</th>
          </tr>
        </thead>
        <tbody>
          {tool.rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{row.left}</td>
              <td>{row.right}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ol className={styles.compareQuestions}>
        {tool.questions.map((question, index) => {
          const picked = answers[index];
          const sideMark = (side: "left" | "right"): Mark => (side === question.answer ? "right" : picked === side ? "wrong" : "plain");
          return (
            <li key={question.prompt}>
              <p className={styles.questionPrompt}>{question.prompt}</p>
              <div className={styles.choices}>
                {(["left", "right"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    className={`${styles.option} ${picked === undefined ? "" : markClass(sideMark(side))}`}
                    disabled={picked !== undefined}
                    onClick={() => setAnswers((current) => ({ ...current, [index]: side }))}
                  >
                    {side === "left" ? tool.left : tool.right}
                  </button>
                ))}
              </div>
              {picked !== undefined && (
                <Verdict right={picked === question.answer}>
                  {picked === question.answer ? "Right." : "Not quite."} It is {question.answer === "left" ? tool.left : tool.right}.
                </Verdict>
              )}
            </li>
          );
        })}
      </ol>
      {Object.keys(answers).length === tool.questions.length && <Again onClick={() => setAnswers({})} />}
    </div>
  );
}

/* Build */

function Build({ tool }: { readonly tool: BuildTool }) {
  const [picks, setPicks] = useState<Readonly<Record<number, number>>>({});
  const [checked, setChecked] = useState(false);
  const allPicked = tool.slots.every((_, index) => picks[index] !== undefined);
  const allRight = tool.slots.every((slot, index) => picks[index] === slot.answer);

  return (
    <div className={styles.toolBody}>
      <p className={styles.sortCard}>{tool.subject}</p>
      <ol className={styles.compareQuestions}>
        {tool.slots.map((slot, slotIndex) => (
          <li key={slot.label}>
            <p className={styles.questionPrompt}>{slot.label}</p>
            <div className={styles.choices}>
              {slot.options.map((option, optionIndex) => {
                const isPicked = picks[slotIndex] === optionIndex;
                const state: Mark = !checked ? "plain" : optionIndex === slot.answer ? "right" : isPicked ? "wrong" : "plain";
                return (
                  <button
                    key={option}
                    type="button"
                    className={`${styles.option} ${!checked && isPicked ? styles.optionHeld : ""} ${markClass(state)}`}
                    aria-pressed={isPicked}
                    disabled={checked}
                    onClick={() => setPicks((current) => ({ ...current, [slotIndex]: optionIndex }))}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      {checked ? (
        <>
          <Verdict right={allRight}>{allRight ? "Right." : "Not quite. The right parts are marked."}</Verdict>
          <p className={styles.result}>{tool.result}</p>
          <Again
            onClick={() => {
              setPicks({});
              setChecked(false);
            }}
          />
        </>
      ) : (
        <button type="button" className={styles.smallButton} disabled={!allPicked} onClick={() => setChecked(true)}>
          Check it
        </button>
      )}
    </div>
  );
}

/* Call */

function Call({ tool }: { readonly tool: CallTool }) {
  const [picked, setPicked] = useState<number | null>(null);
  const choice = picked === null ? undefined : tool.options[picked];
  return (
    <div className={styles.toolBody}>
      <p className={styles.guest}>
        <span className={styles.guestLabel}>The guest says</span>
        {tool.guest}
      </p>
      <div className={styles.choices}>
        {tool.options.map((option, index) => (
          <button
            key={option.text}
            type="button"
            className={`${styles.option} ${picked === index ? markClass(option.right ? "right" : "wrong") : ""}`}
            aria-pressed={picked === index}
            onClick={() => setPicked(index)}
          >
            {option.text}
          </button>
        ))}
      </div>
      {choice !== undefined && (
        <Verdict right={choice.right}>
          {choice.right ? "Right." : "Not quite."} {choice.why}
        </Verdict>
      )}
    </div>
  );
}

/* The tool, whatever its kind */

function ToolBody({ tool }: { readonly tool: Tool }) {
  switch (tool.kind) {
    case "flip":
      return <Flip tool={tool} />;
    case "match":
      return <Match tool={tool} />;
    case "sort":
      return <Sort tool={tool} />;
    case "rank":
      return <Rank tool={tool} />;
    case "spot":
      return <Spot tool={tool} />;
    case "compare":
      return <Compare tool={tool} />;
    case "build":
      return <Build tool={tool} />;
    case "call":
      return <Call tool={tool} />;
  }
}

export function PracticeTool({ tool }: { readonly tool: Tool }) {
  return (
    <section className={styles.tool} aria-label={`Practice: ${tool.title}`}>
      <p className={styles.toolKind}>Practice: {PRACTICE_KIND_NAMES[tool.kind]}</p>
      <h3 className={styles.toolTitle}>{tool.title}</h3>
      <p className={styles.toolSetup}>{tool.setup}</p>
      <p className={styles.toolPrompt}>{tool.prompt}</p>
      <ToolBody tool={tool} />
    </section>
  );
}
