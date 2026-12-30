/*
 * Location: menu-standards-app/src/components/program/LinksPanel.tsx
 *
 * The Links section of the program home (decision 107): where the Admin
 * makes the secret links to an outlet's program, and cancels them. The
 * page that shows it is src/app/admin/[group]/[outlet]/page.tsx, and
 * every press is saved by src/app/api/links/route.ts.
 *
 * What the panel shows, top to bottom:
 * 1. Making a link, while the program can be shared: a label for the
 *    Admin's own list, a choice of Client (never expires) or Demo (30
 *    days), and two buttons, one for an employee link and one for a
 *    manager link.
 * 2. A link that was just made, with a Copy button, in place of the form
 *    until the Admin presses Done. This is the only time its address is
 *    shown. The server keeps a fingerprint of the code and not the code,
 *    so the address cannot be shown again. A lost link is canceled and a
 *    new one is made.
 * 3. Every link the outlet has: who it is for, whether it is working, and
 *    a way to cancel it. Canceling asks once more first, because it
 *    cannot be undone.
 *
 * Every link is read only (decision 2). While a blocker is open no link
 * can be made, and the links already out are paused: a visitor is told
 * the program is being updated (decision 3).
 *
 * Only the Admin sees this panel (decision 88). The password gate is a
 * door and a cost control, not user accounts.
 *
 * This screen decides nothing by itself. The page works out where each
 * link stands on the server, and the route checks every request again.
 * The checks made here only save a round trip. A label is shown as text.
 *
 * A new link's address lives only in this screen's memory. It is never
 * put in the page's own address, in storage on this device, or in a log.
 * After a link is canceled, or when the Admin presses Done, the page is
 * loaded again, so the list always comes from what was saved.
 */

"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { type ChangeEvent, type FocusEvent, useState, useSyncExternalStore } from "react";
import { z } from "zod";

import { UNLOCK_PATH } from "@/lib/auth/access";
import type { LinkRow, LinkStanding, OutletAudience } from "@/lib/links/links";
import type { LinkKind } from "@/lib/schemas/links";

import programStyles from "./Program.module.css";

import styles from "./LinksPanel.module.css";

const LINKS_API_PATH = "/api/links";

/** The longest label, as the server holds it (src/lib/links/links.ts). */
const LABEL_MAX = 120;

/** The longest error message shown on screen. */
const MAX_MESSAGE_LENGTH = 300;

type LinksPanelProps = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  /** The program version on screen. The route refuses to make a link from an older one. */
  readonly version: number;
  /** True when the program can be shared now: the checker has read it, and no blocker is open. */
  readonly shareable: boolean;
  /** The outlet's links, the ones in use first. */
  readonly links: readonly LinkRow[];
};

const AUDIENCE_NAMES: Readonly<Record<LinkRow["audience"], string>> = {
  student: "Employee link",
  manager: "Manager link",
  director: "Director link",
};

const STANDING_NAMES: Readonly<Record<LinkStanding, string>> = {
  working: "Working",
  paused: "Paused",
  expired: "Expired",
  canceled: "Canceled",
};

const CreatedReplySchema = z.object({ linkId: z.string().min(1), path: z.string().regex(/^\/(?:learn|share)\/[A-Za-z0-9_-]{32,64}$/) });
const ErrorReplySchema = z.object({ error: z.string().trim().min(1) });

/** A link that was just made: who it is for, and its whole address. */
type FreshLink = { readonly audience: OutletAudience; readonly url: string };

/** The one request on its way: making a link for an audience, or canceling one link. */
type Sending = { readonly action: "make"; readonly audience: OutletAudience } | { readonly action: "cancel"; readonly linkId: string };

type Notice = { readonly text: string; readonly locked: boolean; readonly stale: boolean };

function shorten(message: string): string {
  return message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH)}...` : message;
}

/** A label as the server will store it, near enough to count: single spaces, no space at either end. */
function spaced(text: string): string {
  return text.replace(/\s+/g, " ").trim();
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

/** " Made Dec 29, 2026.", once the browser can say the date in its own time zone. Nothing before that, so the line still reads. */
function Dated({ word, iso }: { readonly word: string; readonly iso: string }) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return null;
  }
  return (
    <>
      {" "}
      {word} <time dateTime={iso}>{DATE_FORMAT.format(Date.parse(iso))}</time>.
    </>
  );
}

function NoticeLine({ notice }: { readonly notice: Notice }) {
  return (
    <div className={programStyles.notice} role="alert">
      <CircleAlert aria-hidden="true" size={16} className={programStyles.noticeIcon} />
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
            <button type="button" className={programStyles.inlineButton} onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </>
        )}
      </p>
    </div>
  );
}

/** How long a link lasts, in words: "Client, never expires", "Demo, 12 days left", or "Demo". */
function lasts(link: LinkRow): string {
  if (link.kind === "client") {
    return "Client, never expires";
  }
  if (link.daysLeft === null) {
    return "Demo";
  }
  return `Demo, ${link.daysLeft} ${link.daysLeft === 1 ? "day" : "days"} left`;
}

function standingClass(standing: LinkStanding): string {
  if (standing === "working") {
    return programStyles.chipDone ?? "";
  }
  return standing === "paused" ? (programStyles.chipWaiting ?? "") : "";
}

/* The panel */

export function LinksPanel({ groupSlug, outletSlug, version, shareable, links }: LinksPanelProps) {
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<LinkKind>("client");
  /** The request on its way, or null. Every control stays off until it is answered. */
  const [busy, setBusy] = useState<Sending | null>(null);
  const [fresh, setFresh] = useState<FreshLink | null>(null);
  const [copied, setCopied] = useState(false);
  /** The link the Admin has asked to cancel, until he confirms or keeps it. */
  const [canceling, setCanceling] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const isBusy = busy !== null;
  const labelLength = spaced(label).length;
  const labelTooLong = labelLength > LABEL_MAX;
  // One thing at a time: a new link takes the form's place on screen until the Admin has it.
  const canMake = shareable && !isBusy && fresh === null && !labelTooLong;

  function fail(text: string, options: { locked?: boolean; stale?: boolean } = {}) {
    setNotice({ text, locked: options.locked ?? false, stale: options.stale ?? false });
  }

  /** Sends one request. Returns the server's answer when it saved, or null after saying why it did not. */
  async function send(body: Record<string, unknown>, failed: string): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(LINKS_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ groupSlug, outletSlug, ...body }),
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      fail("Could not reach the server. Check the connection and try again.");
      return null;
    }

    let reply: unknown = null;
    try {
      reply = await response.json();
    } catch {
      // A reply that is not JSON is handled by its status below.
    }
    if (response.ok && reply !== null) {
      return reply;
    }
    if (response.status === 401) {
      fail("This device is locked. Unlock it, then come back to this tab and try again.", { locked: true });
      return null;
    }
    const error = ErrorReplySchema.safeParse(reply);
    fail(shorten(error.success ? error.data.error : `${failed} (error ${response.status}). Try again.`), { stale: response.status === 409 });
    return null;
  }

  /** Makes one link and shows its address, this once. */
  async function make(audience: OutletAudience) {
    if (!canMake) {
      return;
    }
    setBusy({ action: "make", audience });
    setNotice(null);
    try {
      const reply = await send({ action: "create", version, audience, kind, label }, "The link could not be made");
      if (reply === null) {
        return;
      }
      const created = CreatedReplySchema.safeParse(reply);
      if (!created.success) {
        fail("The link was made, but its address did not come back. Reload the page, cancel that link, and make a new one.", { stale: true });
        return;
      }
      setFresh({ audience, url: `${window.location.origin}${created.data.path}` });
      setCopied(false);
      setLabel("");
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    if (fresh === null) {
      return;
    }
    try {
      await navigator.clipboard.writeText(fresh.url);
      setCopied(true);
    } catch {
      fail("The link could not be copied for you. Select it in the box and copy it by hand.");
    }
  }

  /** Cancels one link, then loads the page again. The controls stay off through the reload. */
  async function cancel(linkId: string) {
    if (isBusy) {
      return;
    }
    setBusy({ action: "cancel", linkId });
    setNotice(null);
    let saved = false;
    try {
      saved = (await send({ action: "cancel", linkId }, "The link could not be canceled")) !== null;
    } finally {
      if (!saved) {
        setBusy(null);
      }
    }
    if (saved) {
      // The saved list is the truth. Loading the page again shows it.
      window.location.reload();
    }
  }

  const makeButton = (audience: OutletAudience, text: string) => {
    const making = busy !== null && busy.action === "make" && busy.audience === audience;
    return (
      <button type="button" className={programStyles.saveButton} disabled={!canMake} onClick={() => make(audience)}>
        {making && <LoaderCircle aria-hidden="true" size={16} className={programStyles.spin} />}
        {making ? "Making the link" : text}
      </button>
    );
  };

  return (
    <div className={styles.panel}>
      {shareable && fresh === null && (
        <div className={styles.make}>
          <div className={styles.field}>
            <label htmlFor="link-label" className={programStyles.confirmLegend}>
              Label, for your own list
            </label>
            <input
              id="link-label"
              type="text"
              className={styles.labelInput}
              value={label}
              disabled={isBusy}
              autoComplete="off"
              placeholder="Lido, GM"
              aria-describedby="link-label-help"
              onChange={(event: ChangeEvent<HTMLInputElement>) => setLabel(event.currentTarget.value)}
            />
            <p id="link-label-help" className={`${programStyles.fixHelp} ${labelTooLong ? (programStyles.fixHelpOver ?? "") : ""}`}>
              {labelTooLong ? `${labelLength} of ${LABEL_MAX} characters. Shorten the label.` : "Optional. Only you see it. It says who you gave the link to."}
            </p>
          </div>

          <fieldset className={programStyles.confirm} disabled={isBusy}>
            <legend className={programStyles.confirmLegend}>How long does it last?</legend>
            <div className={programStyles.choices}>
              <label className={`${programStyles.choice} ${programStyles.choiceActs ?? ""}`}>
                <input type="radio" className={programStyles.choiceInput} name="link-kind" autoComplete="off" checked={kind === "client"} onChange={() => setKind("client")} />
                <span>Client, never expires</span>
              </label>
              <label className={`${programStyles.choice} ${programStyles.choiceActs ?? ""}`}>
                <input type="radio" className={programStyles.choiceInput} name="link-kind" autoComplete="off" checked={kind === "demo"} onChange={() => setKind("demo")} />
                <span>Demo, 30 days</span>
              </label>
            </div>
          </fieldset>

          <div className={styles.buttons}>
            {makeButton("student", "Make an employee link")}
            {makeButton("manager", "Make a manager link")}
          </div>
        </div>
      )}

      {fresh !== null && (
        <div className={styles.fresh} role="status">
          <p className={styles.freshTitle}>
            <CircleCheck aria-hidden="true" size={16} className={styles.freshIcon} />
            <span>{AUDIENCE_NAMES[fresh.audience]} made. Copy it now.</span>
          </p>
          <p className={styles.freshNote}>This is the only time the link is shown. If it is lost, cancel it below and make a new one.</p>
          <div className={styles.freshRow}>
            <input
              type="text"
              className={styles.urlInput}
              value={fresh.url}
              readOnly
              aria-label="The new link"
              autoComplete="off"
              spellCheck={false}
              onFocus={(event: FocusEvent<HTMLInputElement>) => event.currentTarget.select()}
            />
            <button type="button" className={programStyles.saveButton} onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <button type="button" className={programStyles.textButton} onClick={() => window.location.reload()}>
            Done. I have the link
          </button>
        </div>
      )}

      {notice !== null && <NoticeLine notice={notice} />}

      {links.length > 0 && (
        <ul className={programStyles.flags}>
          {links.map((link) => {
            const inUse = link.standing === "working" || link.standing === "paused";
            const cancelingThis = busy !== null && busy.action === "cancel" && busy.linkId === link.linkId;
            return (
              <li key={link.linkId} className={programStyles.flag}>
                <p className={programStyles.flagTop}>
                  <span className={`${programStyles.chip} ${standingClass(link.standing)}`}>{STANDING_NAMES[link.standing]}</span>
                  <span className={programStyles.flagPlace}>{AUDIENCE_NAMES[link.audience]}</span>
                </p>
                <p className={programStyles.flagWords}>{link.label === "" ? "No label" : link.label}</p>
                <p className={programStyles.flagReason}>
                  {lasts(link)}.
                  <Dated word="Made" iso={link.createdAt} />
                  {link.canceledAt !== null && <Dated word="Canceled" iso={link.canceledAt} />}
                  {link.standing === "expired" && link.expiresAt !== null && <Dated word="Expired" iso={link.expiresAt} />}
                </p>
                {link.standing === "paused" && <p className={programStyles.flagReason}>Paused while a blocker is open. A visitor is told the program is being updated.</p>}
                {inUse &&
                  (canceling === link.linkId ? (
                    <div className={styles.cancelAsk}>
                      <p className={programStyles.confirmLegend}>Cancel this link? It stops working at once, and it cannot be turned back on.</p>
                      <div className={styles.buttons}>
                        <button type="button" className={programStyles.saveButton} disabled={isBusy} onClick={() => cancel(link.linkId)}>
                          {cancelingThis && <LoaderCircle aria-hidden="true" size={16} className={programStyles.spin} />}
                          {cancelingThis ? "Canceling" : "Yes, cancel it"}
                        </button>
                        <button type="button" className={programStyles.textButton} disabled={isBusy} onClick={() => setCanceling(null)}>
                          Keep it
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={programStyles.textButton}
                      disabled={isBusy}
                      onClick={() => {
                        setNotice(null);
                        setCanceling(link.linkId);
                      }}
                    >
                      Cancel this link
                    </button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
