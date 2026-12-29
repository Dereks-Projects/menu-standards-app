/*
 * Location: menu-standards-app/src/components/program/FlagsPanel.tsx
 *
 * The checker's flags on the program home, and the way to clear them
 * (decision 105). The page that shows it is
 * src/app/admin/[group]/[outlet]/page.tsx, and every change is saved by
 * src/app/api/program/flags/route.ts as a new version of the program.
 *
 * What the panel shows, top to bottom:
 * 1. Every open flag, blockers first: where it is, the exact words, and
 *    why. Under each, one question: are these words right, and on whose
 *    word. The choices are "Not yet", the chef, the manager, or "Me", the
 *    Admin.
 * 2. Save. Nothing changes until it is pressed. Every choice on the
 *    screen is saved together, as one new version.
 * 3. Cleared flags, each with whose word cleared it and when, and a box
 *    to open it again.
 *
 * Clearing confirms words. It does not change them. Three kinds of flag
 * offer no choice, because no one may wave them through: an allergen or
 * diet claim, text that reads like a planted instruction, and a piece the
 * checker could not read. The page works that out on the server, and the
 * route checks it again before anything is saved, so this screen decides
 * nothing by itself.
 *
 * Only the Admin sees this panel (decision 88). The password gate is a
 * door and a cost control, not user accounts.
 *
 * A flag's words were written from an uploaded menu, which is untrusted
 * input. They are only ever shown as text.
 *
 * After a save the page is loaded again, so the version, the status, and
 * both lists all come from the saved program, never from this screen.
 */

"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { z } from "zod";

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
  /** Whose word cleared it, and when. Null while the flag is open. */
  readonly cleared: { readonly by: FlagClearedBy; readonly at: string } | null;
};

type FlagsPanelProps = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The program version on screen. The route refuses a save from an older one. */
  readonly version: number;
  /** Open flags, blockers first. */
  readonly open: readonly FlagRow[];
  /** Cleared flags, in the order the checker raised them. */
  readonly cleared: readonly FlagRow[];
};

/** The choices under an open flag, in the order shown. */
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

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function shorten(message: string): string {
  return message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH)}...` : message;
}

/* Small pieces */

const noSubscription = () => () => {};

/** False on the server and during hydration, true afterward, so dates show in this device's time zone. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

/** " on Dec 29, 2026", once the browser can say the date in its own time zone. Nothing before that, so the sentence still reads. */
function OnDate({ iso }: { readonly iso: string }) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return null;
  }
  return (
    <>
      {" on "}
      <time dateTime={iso}>{DATE_FORMAT.format(Date.parse(iso))}</time>
    </>
  );
}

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

/** The top of one flag: what it is, where it is, the words, and why. */
function FlagBody({ flag, cleared }: { readonly flag: FlagRow; readonly cleared: boolean }) {
  const isBlocker = flag.severity === "blocker";
  const chipClass = cleared ? styles.chipDone : isBlocker ? styles.chipBlocked : styles.chipWaiting;
  return (
    <>
      <p className={styles.flagTop}>
        <span className={`${styles.chip} ${chipClass ?? ""}`}>{cleared ? "Cleared" : isBlocker ? "Blocker" : "Review"}</span>
        {flag.href === null ? (
          <span className={styles.flagPlace}>{flag.place}</span>
        ) : (
          <Link href={flag.href} className={styles.flagPlace}>
            {flag.place}
          </Link>
        )}
      </p>
      {flag.words !== null && <p className={styles.flagWords}>&ldquo;{flag.words}&rdquo;</p>}
      <p className={styles.flagReason}>{flag.reason}</p>
    </>
  );
}

/* The panel */

export function FlagsPanel({ groupSlug, outletSlug, version, open, cleared }: FlagsPanelProps) {
  /** Open flags the Admin has marked to clear, and on whose word. */
  const [picks, setPicks] = useState<Readonly<Record<string, FlagClearedBy>>>({});
  /** Cleared flags the Admin has marked to open again. */
  const [reopens, setReopens] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const toClear = open.filter((flag) => picks[flag.flagId] !== undefined).length;
  const toReopen = cleared.filter((flag) => reopens.includes(flag.flagId)).length;
  const hasChanges = toClear + toReopen > 0;
  const canConfirmAny = open.some((flag) => flag.canConfirm);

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

  function toggleReopen(flagId: string) {
    setNotice(null);
    setReopens((current) => (current.includes(flagId) ? current.filter((id) => id !== flagId) : [...current, flagId]));
  }

  function fail(text: string, options: { locked?: boolean; stale?: boolean } = {}) {
    setNotice({ text, locked: options.locked ?? false, stale: options.stale ?? false });
  }

  /** Sends every choice on the screen as one save. Returns true when the server saved it. */
  async function send(): Promise<boolean> {
    const changes = [
      ...open.flatMap((flag) => {
        const by = picks[flag.flagId];
        return by === undefined ? [] : [{ action: "clear", flagId: flag.flagId, by }];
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
    if (busy || !hasChanges) {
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

  const waiting = [toClear > 0 ? `${toClear} to clear` : "", toReopen > 0 ? `${toReopen} to open again` : ""].filter((part) => part.length > 0);
  const hint = hasChanges
    ? `${waiting.join(" and ")}. Nothing is saved until you press Save.`
    : canConfirmAny
      ? "Choose who confirmed each flag, then press Save."
      : "";

  return (
    <div className={styles.flagsPanel}>
      {open.length > 0 && (
        <ul className={styles.flags}>
          {open.map((flag) => {
            const choice = picks[flag.flagId] ?? null;
            const name = `confirm-${flag.flagId}`;
            return (
              <li key={flag.flagId} className={`${styles.flag} ${flag.severity === "blocker" ? (styles.flagBlocker ?? "") : ""}`}>
                <FlagBody flag={flag} cleared={false} />
                {flag.canConfirm ? (
                  <fieldset className={styles.confirm} disabled={busy}>
                    <legend className={styles.confirmLegend}>Are these words right? Confirmed by:</legend>
                    <div className={styles.choices}>
                      <label className={styles.choice}>
                        <input
                          type="radio"
                          className={styles.choiceInput}
                          name={name}
                          autoComplete="off"
                          checked={choice === null}
                          onChange={() => pick(flag.flagId, null)}
                        />
                        <span>Not yet</span>
                      </label>
                      {BY_ORDER.map((by) => (
                        <label key={by} className={`${styles.choice} ${styles.choiceActs ?? ""}`}>
                          <input
                            type="radio"
                            className={styles.choiceInput}
                            name={name}
                            autoComplete="off"
                            checked={choice === by}
                            onChange={() => pick(flag.flagId, by)}
                          />
                          <span>{BY_CHOICE[by]}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <p className={styles.flagLocked}>
                    {flag.words === null
                      ? "The checker could not read this, so there are no words to confirm. Build again."
                      : "This kind of flag cannot be confirmed. It needs new words, or a new build."}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {cleared.length > 0 && (
        <section className={styles.clearedGroup} aria-labelledby="cleared-title">
          <h3 id="cleared-title" className={styles.clearedTitle}>
            Cleared: {plural(cleared.length, "flag", "flags")}
          </h3>
          <ul className={styles.flags}>
            {cleared.map((flag) => (
              <li key={flag.flagId} className={styles.flag}>
                <FlagBody flag={flag} cleared />
                {flag.cleared !== null && (
                  <p className={styles.clearedBy}>
                    Confirmed by {BY_RECORD[flag.cleared.by]}
                    <OnDate iso={flag.cleared.at} />.
                  </p>
                )}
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
              </li>
            ))}
          </ul>
        </section>
      )}

      {(canConfirmAny || cleared.length > 0) && (
        <div className={styles.saveBar}>
          <button type="button" className={styles.saveButton} disabled={busy || !hasChanges} onClick={save}>
            {busy && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
            {busy ? "Saving" : "Save"}
          </button>
          <p className={styles.saveHint} role="status">
            {hint}
          </p>
        </div>
      )}
      {notice !== null && <NoticeLine notice={notice} />}
    </div>
  );
}
