/*
 * Location: menu-standards-app/src/components/program/FlagsPanel.tsx
 *
 * The checker's flags on the Review tab of the Program screen
 * (decision 109), and the two ways to settle them: clear a flag whose
 * words are right (decision 105), or fix words that are wrong
 * (decision 106). The page that shows it is
 * src/app/admin/[group]/[outlet]/review/page.tsx, and every change is
 * saved by src/app/api/program/flags/route.ts as a new version of the
 * program.
 *
 * What the panel shows, top to bottom:
 * 1. Blockers to settle. Each is a card: where it is, the exact words,
 *    and why it was flagged. Under that, one question, "What do you want
 *    to do?", with two buttons. "The words are right" asks on whose word:
 *    not yet, the chef, the manager, or "Me", the Admin. "Fix the words"
 *    opens the whole piece the flag sits on in a box: the paragraph, the
 *    card's line, or one side of a role play. The Admin types the right
 *    words and says whose they are.
 * 2. Worth a look: the flags that stop nothing. Each is one line until it
 *    is opened, and then it is the same card.
 * 3. Settled flags, shown when asked for, each with whose word closed it
 *    and when. A cleared flag can be opened again. A fixed flag shows the
 *    words as they stand now, and they can be changed again.
 * 4. Save. Nothing changes until it is pressed. Every choice and every fix
 *    on the screen is saved together, as one new version.
 *
 * Clearing confirms words and never changes them. Three kinds of flag
 * offer no way to confirm, because no one may wave them through: an
 * allergen or diet claim, text that reads like a planted instruction, and
 * a piece the checker could not read. The first two can be fixed. The page
 * works all of that out on the server, and the route checks it again
 * before anything is saved, so this screen decides nothing by itself. The
 * checks it makes on a fix (empty, unchanged, too long) only save a round
 * trip. The route makes the real ones.
 *
 * Only the Admin sees this panel (decision 88). The password gate is a
 * door and a cost control, not user accounts.
 *
 * A flag's words were written from an uploaded menu, which is untrusted
 * input. They are only ever shown as text, and so are the words of a fix.
 *
 * Color (decision 109): nothing here is colored but the accent. A settled
 * flag says "Cleared" or "Fixed" in words, with a small mark beside the
 * word.
 *
 * After a save the page is loaded again, so the version, the counts, and
 * every list come from the saved program, never from this screen.
 */

"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { type ChangeEvent, useState } from "react";
import { z } from "zod";

import { LocalDate } from "@/components/ui/LocalDate";
import { UNLOCK_PATH } from "@/lib/auth/access";
import type { FlagClearedBy } from "@/lib/schemas/program";

import styles from "./Program.module.css";

const FLAGS_API_PATH = "/api/program/flags";

/** The longest error message shown on screen. */
const MAX_MESSAGE_LENGTH = 300;

/** One flag, as the page hands it to this panel. Everything in it is worked out on the server. */
export type FlagRow = {
  readonly flagId: string;
  readonly severity: "blocker" | "review";
  /** Where the flagged words are, in words: 'Lesson "Red wines", part 2, paragraph 1'. */
  readonly place: string;
  /** The page that shows them, or null when there is no page to open. */
  readonly href: string | null;
  /** The flagged words, or null for a piece the checker could not read. */
  readonly words: string | null;
  readonly reason: string;
  /** True when a person's word can clear this flag. */
  readonly canConfirm: boolean;
  /**
   * The piece of writing a fix would replace, or null when the words
   * cannot be fixed here. "text" is the whole piece as it stands now,
   * "max" the most characters its place holds, and "points" is true for a
   * list of short points with a semicolon between them. Flags on the same
   * piece share "piece", and one fix closes them all.
   */
  readonly fix: { readonly text: string; readonly max: number; readonly points: boolean; readonly piece: string } | null;
  /** Whose word closed it, when, and whether its words were fixed. Null while the flag is open. */
  readonly cleared: { readonly by: FlagClearedBy; readonly at: string; readonly fixed: boolean } | null;
};

type FlagsPanelProps = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The program version on screen. The route refuses a save from an older one. */
  readonly version: number;
  /** Open flags, blockers first. */
  readonly open: readonly FlagRow[];
  /** Cleared and fixed flags, in the order the checker raised them. */
  readonly cleared: readonly FlagRow[];
};

/** The choices of whose word it is, in the order shown. */
const BY_ORDER: readonly FlagClearedBy[] = ["chef", "manager", "admin"];

const BY_CHOICE: Readonly<Record<FlagClearedBy, string>> = {
  chef: "The chef",
  manager: "The manager",
  admin: "Me",
};

const BY_RECORD: Readonly<Record<FlagClearedBy, string>> = {
  chef: "the chef",
  manager: "the manager",
  admin: "the Admin",
};

const ErrorReplySchema = z.object({ error: z.string().trim().min(1) });

/** A fix being written: the words so far, and whose they are once that is chosen. */
type FixDraft = { readonly text: string; readonly by: FlagClearedBy | null };

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function shorten(message: string): string {
  return message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH)}...` : message;
}

/** "a", "a and b", or "a, b, and c". */
function listed(parts: readonly string[]): string {
  if (parts.length <= 2) {
    return parts.join(" and ");
  }
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1] ?? ""}`;
}

/** Words as the server will store them, near enough to compare and count: single spaces, no space at either end. */
function spaced(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** What still keeps a fix from being saved, in words for the screen, or null when it is ready. The route checks again. */
function fixWaitsOn(flag: FlagRow, draft: FixDraft): string | null {
  if (flag.fix === null) {
    return null;
  }
  const words = spaced(draft.text);
  if (words.length === 0) {
    return "Type the right words.";
  }
  if (words === spaced(flag.fix.text)) {
    return "Change the words.";
  }
  if (words.length > flag.fix.max) {
    return `Shorten the words to ${flag.fix.max} characters.`;
  }
  if (draft.by === null) {
    return "Choose whose words these are.";
  }
  return null;
}

/* Small pieces */

type Notice = { readonly text: string; readonly locked: boolean; readonly stale: boolean };

function NoticeLine({ notice }: { readonly notice: Notice }) {
  return (
    <div className={styles.notice} role="alert">
      <CircleAlert aria-hidden="true" size={16} className={styles.noticeIcon} />
      <p>
        {notice.text}
        {notice.locked && (
          <>
            {" "}
            <Link href={UNLOCK_PATH} target="_blank" rel="noopener">
              Unlock in a new tab
            </Link>
          </>
        )}
        {notice.stale && (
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

/** The top of one flag: where it is, the words, and why. A settled flag says how it was settled, in a word with a small mark. */
function FlagBody({ flag }: { readonly flag: FlagRow }) {
  const closed = flag.cleared;
  const wasFixed = closed !== null && closed.fixed;
  return (
    <>
      <p className={styles.flagTop}>
        {closed !== null && (
          <span className={styles.mark}>
            <span aria-hidden="true" className={`${styles.markDot} ${styles.markDone ?? ""}`} />
            {closed.fixed ? "Fixed" : "Cleared"}
          </span>
        )}
        {flag.href === null ? (
          <span className={styles.flagPlace}>{flag.place}</span>
        ) : (
          <Link href={flag.href} className={styles.flagPlace}>
            {flag.place}
          </Link>
        )}
      </p>
      {flag.words !== null && (
        <p className={styles.flagWords}>
          {wasFixed && <span className={styles.flagWordsLabel}>Flagged: </span>}
          &ldquo;{flag.words}&rdquo;
        </p>
      )}
      <p className={styles.flagReason}>
        <span className={styles.flagWordsLabel}>Why it was flagged: </span>
        {flag.reason}
      </p>
      {wasFixed && flag.fix !== null && (
        <p className={styles.flagWords}>
          <span className={styles.flagWordsLabel}>Now: </span>
          &ldquo;{flag.fix.text}&rdquo;
        </p>
      )}
    </>
  );
}

type WhoseProps = {
  readonly name: string;
  readonly legend: string;
  readonly value: FlagClearedBy | null;
  /** True when "Not yet" is offered, for a question that can be left unanswered. */
  readonly withNotYet: boolean;
  readonly disabled: boolean;
  readonly onPick: (by: FlagClearedBy | null) => void;
};

/** One question answered by naming whose word it is: the chef's, the manager's, or the Admin's. */
function Whose({ name, legend, value, withNotYet, disabled, onPick }: WhoseProps) {
  return (
    <fieldset className={styles.confirm} disabled={disabled}>
      <legend className={styles.confirmLegend}>{legend}</legend>
      <div className={styles.choices}>
        {withNotYet && (
          <label className={styles.choice}>
            <input type="radio" className={styles.choiceInput} name={name} autoComplete="off" checked={value === null} onChange={() => onPick(null)} />
            <span>Not yet</span>
          </label>
        )}
        {BY_ORDER.map((by) => (
          <label key={by} className={`${styles.choice} ${styles.choiceActs ?? ""}`}>
            <input type="radio" className={styles.choiceInput} name={name} autoComplete="off" checked={value === by} onChange={() => onPick(by)} />
            <span>{BY_CHOICE[by]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type FixBoxProps = {
  readonly flag: FlagRow;
  readonly draft: FixDraft;
  /** How many other flags sit on the same words. The fix closes them too. */
  readonly others: number;
  readonly disabled: boolean;
  readonly onChange: (draft: FixDraft) => void;
  readonly onCancel: () => void;
};

/** The box a fix is written in: the whole piece, whose words they are, and what still keeps it from being saved. */
function FixBox({ flag, draft, others, disabled, onChange, onCancel }: FixBoxProps) {
  if (flag.fix === null) {
    return null;
  }
  const id = `fix-${flag.flagId}`;
  const length = spaced(draft.text).length;
  const tooLong = length > flag.fix.max;
  const waitsOn = fixWaitsOn(flag, draft);
  return (
    <div className={styles.fixBox}>
      <label htmlFor={id} className={styles.confirmLegend}>
        The right words:
      </label>
      <textarea
        id={id}
        className={styles.fixInput}
        rows={4}
        value={draft.text}
        disabled={disabled}
        autoComplete="off"
        aria-describedby={`${id}-help`}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange({ ...draft, text: event.currentTarget.value })}
      />
      <p id={`${id}-help`} className={`${styles.fixHelp} ${tooLong ? (styles.fixHelpOver ?? "") : ""}`}>
        {length} of {flag.fix.max} characters. This replaces the whole piece, not only the flagged words.
        {flag.fix.points && " Put a semicolon between points."}
        {others > 0 && ` ${plural(others, "other flag sits", "other flags sit")} on these same words. This fix closes ${others === 1 ? "it" : "them"} too.`}
      </p>
      <Whose
        name={`whose-${flag.flagId}`}
        legend="Whose words are these?"
        value={draft.by}
        withNotYet={false}
        disabled={disabled}
        onPick={(by) => onChange({ ...draft, by })}
      />
      <div className={styles.fixActions}>
        <button type="button" className={styles.textButton} disabled={disabled} onClick={onCancel}>
          Cancel the fix
        </button>
        {waitsOn !== null && (
          <p className={styles.fixWaits} role="status">
            {waitsOn}
          </p>
        )}
      </div>
    </div>
  );
}

/* The panel */

export function FlagsPanel({ groupSlug, outletSlug, version, open, cleared }: FlagsPanelProps) {
  /** Open flags the Admin has marked to clear, and on whose word. */
  const [picks, setPicks] = useState<Readonly<Record<string, FlagClearedBy>>>({});
  /** Cleared flags the Admin has marked to open again. */
  const [reopens, setReopens] = useState<readonly string[]>([]);
  /** Fixes being written, by the flag each was opened from. */
  const [fixes, setFixes] = useState<Readonly<Record<string, FixDraft>>>({});
  /** Open flags whose "The words are right" question is showing. */
  const [asking, setAsking] = useState<readonly string[]>([]);
  /** Flags worth a look that have been opened. Each is one line until then. */
  const [opened, setOpened] = useState<readonly string[]>([]);
  /** True while the settled flags are showing. */
  const [showSettled, setShowSettled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const all = [...open, ...cleared];
  const blockers = open.filter((flag) => flag.severity === "blocker");
  const looks = open.filter((flag) => flag.severity !== "blocker");
  const fixing = all.filter((flag) => flag.fix !== null && fixes[flag.flagId] !== undefined);
  /** The pieces being fixed. Every other flag on one of them is closed by that fix, so it offers nothing of its own. */
  const fixingPieces = new Set(fixing.map((flag) => flag.fix?.piece ?? ""));
  const coveredByFix = (flag: FlagRow): boolean => fixes[flag.flagId] === undefined && flag.fix !== null && fixingPieces.has(flag.fix.piece);

  const toClear = open.filter((flag) => picks[flag.flagId] !== undefined && !coveredByFix(flag)).length;
  const toReopen = cleared.filter((flag) => reopens.includes(flag.flagId)).length;
  const unfinished = fixing.filter((flag) => fixWaitsOn(flag, fixes[flag.flagId] ?? { text: "", by: null }) !== null).length;
  const toFix = fixing.length - unfinished;
  const hasChanges = toClear + toReopen + toFix > 0;
  const canSave = hasChanges && unfinished === 0;
  const offersAnything = all.some((flag) => flag.canConfirm || flag.fix !== null || (flag.cleared !== null && !flag.cleared.fixed));

  function pick(flagId: string, by: FlagClearedBy | null) {
    setNotice(null);
    setPicks((current) => {
      const next: Record<string, FlagClearedBy> = { ...current };
      if (by === null) {
        delete next[flagId];
      } else {
        next[flagId] = by;
      }
      return next;
    });
  }

  /** Shows or hides the question under "The words are right". Hiding it takes the answer back. */
  function toggleAsking(flagId: string) {
    if (asking.includes(flagId)) {
      pick(flagId, null);
      setAsking((current) => current.filter((id) => id !== flagId));
    } else {
      setAsking((current) => [...current, flagId]);
    }
  }

  function toggleOpened(flagId: string) {
    setOpened((current) => (current.includes(flagId) ? current.filter((id) => id !== flagId) : [...current, flagId]));
  }

  function toggleReopen(flagId: string) {
    setNotice(null);
    setReopens((current) => (current.includes(flagId) ? current.filter((id) => id !== flagId) : [...current, flagId]));
  }

  /** Opens the fix box for a flag, starting from the words as they stand. A flag being fixed is not also cleared. */
  function startFix(flag: FlagRow) {
    if (flag.fix === null) {
      return;
    }
    const text = flag.fix.text;
    setNotice(null);
    setFixes((current) => ({ ...current, [flag.flagId]: { text, by: null } }));
    pick(flag.flagId, null);
  }

  function changeFix(flagId: string, draft: FixDraft) {
    setNotice(null);
    setFixes((current) => ({ ...current, [flagId]: draft }));
  }

  function cancelFix(flagId: string) {
    setNotice(null);
    setFixes((current) => {
      const next: Record<string, FixDraft> = { ...current };
      delete next[flagId];
      return next;
    });
  }

  function fail(text: string, options: { locked?: boolean; stale?: boolean } = {}) {
    setNotice({ text, locked: options.locked ?? false, stale: options.stale ?? false });
  }

  /** Sends every choice and every fix on the screen as one save. Returns true when the server saved it. */
  async function send(): Promise<boolean> {
    const changes = [
      ...open.flatMap((flag) => {
        const by = picks[flag.flagId];
        return by === undefined || coveredByFix(flag) ? [] : [{ action: "clear", flagId: flag.flagId, by }];
      }),
      ...fixing.flatMap((flag) => {
        const draft = fixes[flag.flagId];
        return draft === undefined || draft.by === null ? [] : [{ action: "fix", flagId: flag.flagId, by: draft.by, text: draft.text }];
      }),
      ...cleared.filter((flag) => reopens.includes(flag.flagId)).map((flag) => ({ action: "reopen", flagId: flag.flagId })),
    ];

    let response: Response;
    try {
      response = await fetch(FLAGS_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ groupSlug, outletSlug, version, changes }),
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      fail("Could not reach the server. Check the connection and try again.");
      return false;
    }

    if (response.ok) {
      return true;
    }
    if (response.status === 401) {
      fail("This device is locked. Unlock it, then come back to this tab and press Save again. Your choices are still here.", {
        locked: true,
      });
      return false;
    }
    let reply: unknown = null;
    try {
      reply = await response.json();
    } catch {
      // A reply that is not JSON is handled by its status below.
    }
    const error = ErrorReplySchema.safeParse(reply);
    fail(shorten(error.success ? error.data.error : `Saving failed (error ${response.status}). Try again.`), {
      stale: response.status === 409,
    });
    return false;
  }

  /** One press of Save. The controls stay off until it finishes, and through the reload after a save. */
  async function save() {
    if (busy || !canSave) {
      return;
    }
    setBusy(true);
    setNotice(null);
    let saved = false;
    try {
      saved = await send();
    } finally {
      if (!saved) {
        setBusy(false);
      }
    }
    if (saved) {
      // The saved program is the truth. Loading the page again shows its new version, status, and flags.
      window.location.reload();
    }
  }

  const waiting = [toClear > 0 ? `${toClear} to clear` : "", toFix > 0 ? `${toFix} to fix` : "", toReopen > 0 ? `${toReopen} to open again` : ""].filter(
    (part) => part.length > 0,
  );
  const hint =
    unfinished > 0
      ? `Finish ${unfinished === 1 ? "the fix" : "each fix"} first, or cancel it. Nothing is saved until you press Save.`
      : hasChanges
        ? `${listed(waiting)}. Nothing is saved until you press Save.`
        : open.length > 0 && offersAnything
          ? "Confirm or fix each flag, then press Save."
          : "";

  /** What one flag offers under its words: the fix box while a fix is being written, a note while another flag's fix covers it, or its own controls. */
  function controls(flag: FlagRow) {
    const draft = fixes[flag.flagId];
    if (draft !== undefined && flag.fix !== null) {
      const piece = flag.fix.piece;
      const others = open.filter((other) => other.flagId !== flag.flagId && other.fix !== null && other.fix.piece === piece).length;
      return (
        <FixBox
          flag={flag}
          draft={draft}
          others={others}
          disabled={busy}
          onChange={(next) => changeFix(flag.flagId, next)}
          onCancel={() => cancelFix(flag.flagId)}
        />
      );
    }
    if (coveredByFix(flag)) {
      return <p className={styles.flagLocked}>A fix is being written for these same words on another flag. Saving it closes this flag too.</p>;
    }
    const fixButton = flag.fix !== null && (
      <button type="button" className={flag.cleared === null ? styles.choiceButton : styles.textButton} disabled={busy} onClick={() => startFix(flag)}>
        {flag.cleared === null ? "Fix the words" : "Change the words again"}
      </button>
    );
    if (flag.cleared !== null) {
      return flag.cleared.fixed ? (
        fixButton
      ) : (
        <label className={`${styles.choice} ${styles.choiceActs ?? ""}`}>
          <input
            type="checkbox"
            className={styles.choiceInput}
            autoComplete="off"
            checked={reopens.includes(flag.flagId)}
            disabled={busy}
            onChange={() => toggleReopen(flag.flagId)}
          />
          <span>Open this flag again</span>
        </label>
      );
    }
    const isAsking = flag.canConfirm && (asking.includes(flag.flagId) || picks[flag.flagId] !== undefined);
    return (
      <>
        {!flag.canConfirm && (
          <p className={styles.flagLocked}>
            {flag.words === null
              ? "The checker could not read this, so there are no words to confirm. Build again."
              : flag.fix !== null
                ? "This kind of flag cannot be confirmed. Fix the words, or build again."
                : "This kind of flag cannot be confirmed. It needs new words, so build again."}
          </p>
        )}
        {(flag.canConfirm || flag.fix !== null) && (
          <div className={styles.flagAsk}>
            <p className={styles.confirmLegend}>What do you want to do?</p>
            <div className={styles.flagAskButtons}>
              {flag.canConfirm && (
                <button type="button" className={styles.choiceButton} aria-expanded={isAsking} disabled={busy} onClick={() => toggleAsking(flag.flagId)}>
                  The words are right
                </button>
              )}
              {fixButton}
            </div>
          </div>
        )}
        {isAsking && (
          <Whose
            name={`confirm-${flag.flagId}`}
            legend="Confirmed by:"
            value={picks[flag.flagId] ?? null}
            withNotYet
            disabled={busy}
            onPick={(by) => pick(flag.flagId, by)}
          />
        )}
      </>
    );
  }

  const settledWord = plural(cleared.length, "settled flag", "settled flags");

  return (
    <div className={styles.flagsPanel}>
      {blockers.length > 0 && (
        <section className={styles.flagGroup} aria-labelledby="blockers-title">
          <h2 id="blockers-title" className={styles.sectionTitle}>
            {blockers.length === 1 ? "Blocker to settle" : "Blockers to settle"}
          </h2>
          <ul className={styles.flags}>
            {blockers.map((flag) => (
              <li key={flag.flagId} className={styles.flag}>
                <FlagBody flag={flag} />
                {controls(flag)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {looks.length > 0 && (
        <section className={styles.flagGroup} aria-labelledby="looks-title">
          <h2 id="looks-title" className={styles.sectionTitle}>
            Worth a look
          </h2>
          <ul className={styles.looks}>
            {looks.map((flag) => {
              const isOpen = opened.includes(flag.flagId);
              return (
                <li key={flag.flagId} className={styles.look}>
                  <div className={styles.lookTop}>
                    <span className={styles.lookPlace}>{flag.place}</span>
                    <button type="button" className={styles.textButton} aria-expanded={isOpen} onClick={() => toggleOpened(flag.flagId)}>
                      {isOpen ? "Close" : "Open"}
                    </button>
                  </div>
                  {isOpen && (
                    <div className={styles.flag}>
                      <FlagBody flag={flag} />
                      {controls(flag)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {showSettled && cleared.length > 0 && (
        <section className={styles.flagGroup} aria-labelledby="cleared-title">
          <h2 id="cleared-title" className={styles.sectionTitle}>
            Settled
          </h2>
          <ul className={styles.flags}>
            {cleared.map((flag) => (
              <li key={flag.flagId} className={styles.flag}>
                <FlagBody flag={flag} />
                {flag.cleared !== null && (
                  <p className={styles.clearedBy}>
                    {flag.cleared.fixed ? "Words from" : "Confirmed by"} {BY_RECORD[flag.cleared.by]}
                    <LocalDate iso={flag.cleared.at} before=" on " />.
                  </p>
                )}
                {controls(flag)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(offersAnything || cleared.length > 0) && (
        <div className={styles.saveBar}>
          {cleared.length > 0 && (
            <button type="button" className={styles.textButton} aria-expanded={showSettled} onClick={() => setShowSettled((current) => !current)}>
              {showSettled ? `Hide the ${settledWord}` : `Show the ${settledWord}`}
            </button>
          )}
          {offersAnything && (
            <div className={styles.saveSide}>
              <p className={styles.saveHint} role="status">
                {hint}
              </p>
              <button type="button" className={styles.saveButton} disabled={busy || !canSave} onClick={save}>
                {busy && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
                {busy ? "Saving" : "Save"}
              </button>
            </div>
          )}
        </div>
      )}
      {notice !== null && <NoticeLine notice={notice} />}
    </div>
  );
}
