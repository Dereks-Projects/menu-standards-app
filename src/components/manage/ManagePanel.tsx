/*
 * Location: menu-standards-app/src/components/manage/ManagePanel.tsx
 *
 * The Manage screen for one group (decision 116): where the Admin changes
 * names, archives, restores, and deletes. The page that shows it is
 * src/app/admin/[group]/manage/page.tsx, and every press is saved by
 * src/app/api/groups/manage/route.ts.
 *
 * What the panel shows depends on where the group stands:
 * - In use: three boxes.
 *   1. Names: the group's name and type, and each outlet's name and
 *      description, with one Save button. A single restaurant has one
 *      name. The web address never changes (decision 19).
 *   2. Archive: one button for each outlet, and one for the whole group.
 *      Archiving asks once more first, because a team's links stop
 *      opening until it is restored.
 *   3. Archived: the group's archived outlets, each with Restore and
 *      Delete. This box is the only place an outlet's delete is offered.
 * - Archived: a line that says so with a Restore button, and under it
 *   "Delete for good".
 * - A delete that was cut short: a line that says so, and one button to
 *   finish it. Nothing else is offered, because some of its files may
 *   already be erased.
 *
 * Deleting cannot be undone, so it is the hardest thing here to do: only
 * something already archived can be deleted, the box lists what will be
 * erased, and its red button stays off until the name is typed exactly.
 *
 * Only the Admin sees this panel (decision 88). The password gate is a
 * door and a cost control, not user accounts.
 *
 * This screen decides nothing by itself. The page works out what the
 * group offers on the server (src/lib/tenants/manage-view.ts), and the
 * route checks every request again against the rules
 * (src/lib/tenants/manage-group.ts). The checks made here only save a
 * round trip. Every name is shown as text.
 *
 * After a change is saved the page is loaded again, so the screen always
 * comes from what was saved. After a whole group is deleted there is no
 * page left to show, so the Admin is taken to "All groups".
 */

"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { z } from "zod";

import { LocalDate } from "@/components/ui/LocalDate";
import { UNLOCK_PATH } from "@/lib/auth/access";
import type { ArchivedOutlet, ManageView } from "@/lib/tenants/manage-view";

import styles from "./Manage.module.css";

const MANAGE_API_PATH = "/api/groups/manage";
const ALL_GROUPS_PATH = "/admin";

/** The longest name and description, as the server holds them (src/lib/tenants/manage-group.ts). */
const NAME_MAX = 120;
const DESCRIPTION_MAX = 200;

/** The longest error message shown on screen. */
const MAX_MESSAGE_LENGTH = 300;

const ErrorReplySchema = z.object({ error: z.string().trim().min(1) });

/** The box a failed request is reported in, so the words appear beside the button that was pressed. */
type Place = "top" | "names" | "archive" | "archived";

type Notice = { readonly place: Place; readonly text: string; readonly locked: boolean };

/** The names as typed. An outlet is kept by its slug. */
type Names = {
  readonly group: string;
  readonly kind: ManageView["kind"];
  readonly outlets: Readonly<Record<string, { readonly name: string; readonly description: string }>>;
};

function namesOf(view: ManageView): Names {
  return {
    group: view.name,
    kind: view.kind,
    outlets: Object.fromEntries(view.outlets.map((outlet) => [outlet.slug, { name: outlet.name, description: outlet.description }])),
  };
}

/** Text as the server will store it, near enough to compare: single spaces, no space at either end. */
function spaced(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function shorten(message: string): string {
  return message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH)}...` : message;
}

/** The key of the whole group, where a key names what a button acts on. An outlet's key is its slug. */
const WHOLE = "";

/* Small pieces */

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
      </p>
    </div>
  );
}

type DeleteBoxProps = {
  /** Sets the ids inside the box apart when a page shows more than one. */
  readonly id: string;
  readonly name: string;
  /** What will be erased, one line each. */
  readonly erase: readonly string[];
  /** A whole group's box is a section of the page. An outlet's opens under its row. */
  readonly level: 2 | 3;
  /** True while this delete is on its way. */
  readonly sending: boolean;
  /** True while any request is on its way. */
  readonly disabled: boolean;
  readonly onDelete: (typed: string) => void;
  /** Closes the box. Left out for a whole group, whose box is always open. */
  readonly onCancel?: () => void;
};

/** "Delete for good": what will be erased, and a red button that stays off until the name is typed exactly. */
function DeleteBox({ id, name, erase, level, sending, disabled, onDelete, onCancel }: DeleteBoxProps) {
  const [typed, setTyped] = useState("");
  const matches = spaced(typed) === name;
  const titleId = `${id}-title`;
  const fieldId = `${id}-name`;
  const hintId = `${id}-hint`;
  const title = level === 2 ? "Delete for good" : `Delete ${name} for good`;
  return (
    <div className={styles.deleteBox} role="group" aria-labelledby={titleId}>
      {level === 2 ? (
        <h2 id={titleId} className={styles.cardTitle}>
          {title}
        </h2>
      ) : (
        <h3 id={titleId} className={styles.cardTitle}>
          {title}
        </h3>
      )}
      <p className={styles.deleteLead}>This erases {name} and everything saved for it. It cannot be undone.</p>
      <p className={`${styles.eyebrow} ${styles.eyebrowMuted}`}>What will be erased</p>
      <ul className={styles.eraseList}>
        {erase.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className={`${styles.confirm} ${styles.ruled}`}>
        <label htmlFor={fieldId} className={styles.label}>
          Type the name to confirm: <span className={styles.confirmName}>{name}</span>
        </label>
        <div className={styles.confirmRow}>
          <div className={styles.confirmField}>
            <input
              id={fieldId}
              type="text"
              className={styles.input}
              value={typed}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={disabled}
              aria-describedby={hintId}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setTyped(event.currentTarget.value)}
            />
          </div>
          <button type="button" className={styles.dangerButton} disabled={!matches || disabled} onClick={() => onDelete(typed)}>
            {sending && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
            {sending ? "Deleting" : "Delete for good"}
          </button>
          {onCancel !== undefined && (
            <button type="button" className={styles.textButton} disabled={disabled} onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
        <p id={hintId} className={styles.hint}>
          The button stays off until the name matches.
        </p>
      </div>
    </div>
  );
}

/* The panel */

export function ManagePanel({ view }: { readonly view: ManageView }) {
  const [names, setNames] = useState<Names>(() => namesOf(view));
  /** What the Admin has asked to archive, until he confirms or keeps it: WHOLE, an outlet's slug, or null. */
  const [asking, setAsking] = useState<string | null>(null);
  /** The archived outlet whose delete box is open, or null. */
  const [deleting, setDeleting] = useState<string | null>(null);
  /** The request on its way, as "action:key", or null. Every control stays off until it is answered. */
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const isBusy = busy !== null;
  const { groupSlug } = view;

  /** Sends one request. Returns true when it saved, or false after saying why it did not. */
  async function send(place: Place, body: Record<string, unknown>, failed: string): Promise<boolean> {
    const fail = (text: string, locked = false) => setNotice({ place, text, locked });
    let response: Response;
    try {
      response = await fetch(MANAGE_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ groupSlug, ...body }),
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
      fail("This device is locked. Unlock it, then come back to this tab and try again.", true);
      return false;
    }
    let reply: unknown = null;
    try {
      reply = await response.json();
    } catch {
      // A reply that is not JSON is handled by its status below.
    }
    const error = ErrorReplySchema.safeParse(reply);
    fail(shorten(error.success ? error.data.error : `${failed} (error ${response.status}). Try again.`));
    return false;
  }

  /**
   * Sends one request and, when it saved, shows what was saved: the page
   * again, or "All groups" when this page's group is gone. The controls
   * stay off until the new page arrives.
   */
  async function act(key: string, place: Place, body: Record<string, unknown>, failed: string, after: "reload" | "all-groups" = "reload") {
    if (isBusy) {
      return;
    }
    setBusy(key);
    setNotice(null);
    let saved = false;
    try {
      saved = await send(place, body, failed);
    } finally {
      if (!saved) {
        setBusy(null);
      }
    }
    if (saved) {
      if (after === "all-groups") {
        window.location.assign(ALL_GROUPS_PATH);
      } else {
        // The saved index is the truth. Loading the page again shows it.
        window.location.reload();
      }
    }
  }

  const outletSlugOf = (key: string): string | null => (key === WHOLE ? null : key);

  const archive = (key: string) => act(`archive:${key}`, "archive", { action: "archive", outletSlug: outletSlugOf(key) }, "It could not be archived");
  const restore = (key: string, place: Place) => act(`restore:${key}`, place, { action: "restore", outletSlug: outletSlugOf(key) }, "It could not be restored");
  const erase = (key: string, place: Place, confirmName: string) =>
    act(
      `delete:${key}`,
      place,
      { action: "delete", outletSlug: outletSlugOf(key), confirmName },
      "The delete did not finish",
      key === WHOLE ? "all-groups" : "reload",
    );

  /* A delete that was cut short: finishing it is all that is offered. */

  if (view.state === "deleting") {
    return (
      <div className={styles.panel}>
        <div className={`${styles.banner} ${styles.bannerDanger}`}>
          <div className={styles.bannerText}>
            <p className={styles.bannerTitle}>This delete did not finish.</p>
            <p className={styles.bannerLine}>Some of its files may already be erased, so it cannot be restored. Finish the delete to remove the rest.</p>
          </div>
          <button type="button" className={styles.dangerButton} disabled={isBusy} onClick={() => erase(WHOLE, "top", "")}>
            {busy === `delete:${WHOLE}` && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
            {busy === `delete:${WHOLE}` ? "Deleting" : "Finish deleting"}
          </button>
        </div>
        {notice !== null && <NoticeLine notice={notice} />}
      </div>
    );
  }

  /* An archived group: restore it, or delete it for good. */

  if (view.state === "archived") {
    return (
      <div className={styles.panel}>
        <div className={styles.banner}>
          <div className={styles.bannerText}>
            <p className={styles.bannerTitle}>
              Archived
              {view.archivedAt !== null && <LocalDate iso={view.archivedAt} before=" on " />}.
            </p>
            <p className={styles.bannerLine}>It is off All groups and its links are paused. Nothing has been erased.</p>
          </div>
          <button type="button" className={styles.primaryButton} disabled={isBusy} onClick={() => restore(WHOLE, "top")}>
            {busy === `restore:${WHOLE}` && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
            {busy === `restore:${WHOLE}` ? "Restoring" : "Restore"}
          </button>
        </div>
        {notice !== null && <NoticeLine notice={notice} />}
        {view.canDelete ? (
          <section className={`${styles.card} ${styles.cardDanger}`}>
            <DeleteBox
              id="delete-group"
              name={view.name}
              erase={view.erase}
              level={2}
              sending={busy === `delete:${WHOLE}`}
              disabled={isBusy}
              onDelete={(typed) => erase(WHOLE, "top", typed)}
            />
          </section>
        ) : (
          <section className={styles.card} aria-labelledby="no-delete-title">
            <h2 id="no-delete-title" className={styles.cardTitle}>
              Delete
            </h2>
            <p className={styles.note}>{view.name} is the standing test record. It can be archived, and it cannot be deleted.</p>
          </section>
        )}
      </div>
    );
  }

  /* A group in use. */

  const groupName = spaced(names.group);
  const outletNames = view.outlets.map((outlet) => names.outlets[outlet.slug] ?? { name: outlet.name, description: outlet.description });
  const missingName = groupName.length === 0 || outletNames.some((entry) => spaced(entry.name).length === 0);
  const changed =
    groupName !== view.name ||
    names.kind !== view.kind ||
    view.outlets.some((outlet, at) => {
      const entry = outletNames[at];
      return entry !== undefined && (spaced(entry.name) !== outlet.name || spaced(entry.description) !== outlet.description);
    });
  const canSave = changed && !missingName && !isBusy;

  function setOutlet(slug: string, part: "name" | "description", value: string) {
    setNames((current) => {
      const before = current.outlets[slug] ?? { name: "", description: "" };
      return { ...current, outlets: { ...current.outlets, [slug]: { ...before, [part]: value } } };
    });
  }

  function saveNames(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) {
      return;
    }
    const body = view.isSingle
      ? { action: "rename", name: names.group, outlets: [] }
      : {
          action: "rename",
          name: names.group,
          kind: names.kind,
          outlets: view.outlets.map((outlet, at) => ({ slug: outlet.slug, name: outletNames[at]?.name ?? outlet.name, description: outletNames[at]?.description ?? outlet.description })),
        };
    void act("rename", "names", body, "The names could not be saved");
  }

  /** One thing that can be archived: its name, a line about it, and its button, which asks once more before it saves. */
  function archiveRow(key: string, name: string, facts: string, label: string) {
    const sending = busy === `archive:${key}`;
    return (
      <li key={key} className={styles.row}>
        <div className={styles.rowTop}>
          <div className={styles.rowText}>
            <p className={styles.rowName}>{name}</p>
            <p className={styles.rowFacts}>{facts}</p>
          </div>
          {asking !== key && (
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={isBusy}
              aria-label={key === WHOLE ? undefined : `Archive ${name}`}
              onClick={() => {
                setNotice(null);
                setAsking(key);
              }}
            >
              {label}
            </button>
          )}
        </div>
        {asking === key && (
          <div className={styles.ask}>
            <p className={styles.askText}>
              Archive {key === WHOLE ? view.name : name}? It leaves All groups, and its links stop opening until you restore it. Nothing is erased.
            </p>
            <div className={styles.buttons}>
              <button type="button" className={styles.primaryButton} disabled={isBusy} onClick={() => archive(key)}>
                {sending && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
                {sending ? "Archiving" : "Yes, archive it"}
              </button>
              <button type="button" className={styles.textButton} disabled={isBusy} onClick={() => setAsking(null)}>
                Keep it
              </button>
            </div>
          </div>
        )}
      </li>
    );
  }

  /** One archived outlet: restore it, or open its delete box. One whose delete was cut short can only be finished. */
  function archivedRow(outlet: ArchivedOutlet) {
    const key = outlet.slug;
    const sendingDelete = busy === `delete:${key}`;
    const sendingRestore = busy === `restore:${key}`;
    if (outlet.state === "deleting") {
      return (
        <li key={key} className={styles.row}>
          <div className={styles.rowTop}>
            <div className={styles.rowText}>
              <p className={styles.rowName}>{outlet.name}</p>
              <p className={styles.rowFacts}>Its delete did not finish. Some of its files may already be erased, so it cannot be restored.</p>
            </div>
            <button
              type="button"
              className={styles.dangerButton}
              disabled={isBusy}
              aria-label={sendingDelete ? `Deleting ${outlet.name}` : `Finish deleting ${outlet.name}`}
              onClick={() => erase(key, "archived", "")}
            >
              {sendingDelete && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
              {sendingDelete ? "Deleting" : "Finish deleting"}
            </button>
          </div>
        </li>
      );
    }
    return (
      <li key={key} className={styles.row}>
        <div className={styles.rowTop}>
          <div className={styles.rowText}>
            <p className={styles.rowName}>{outlet.name}</p>
            <p className={styles.rowFacts}>
              Archived
              {outlet.archivedAt !== null && <LocalDate iso={outlet.archivedAt} before=" " />}. Its links are paused.
            </p>
          </div>
          <div className={styles.buttons}>
            {deleting !== key && (
              <button
                type="button"
                className={styles.dangerQuietButton}
                disabled={isBusy}
                aria-label={`Delete ${outlet.name}`}
                onClick={() => {
                  setNotice(null);
                  setDeleting(key);
                }}
              >
                Delete
              </button>
            )}
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={isBusy}
              aria-label={sendingRestore ? `Restoring ${outlet.name}` : `Restore ${outlet.name}`}
              onClick={() => restore(key, "archived")}
            >
              {sendingRestore && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
              {sendingRestore ? "Restoring" : "Restore"}
            </button>
          </div>
        </div>
        {deleting === key && (
          <div className={styles.deleteInRow}>
            <DeleteBox
              id={`delete-${key}`}
              name={outlet.name}
              erase={outlet.erase}
              level={3}
              sending={sendingDelete}
              disabled={isBusy}
              onDelete={(typed) => erase(key, "archived", typed)}
              onCancel={() => setDeleting(null)}
            />
          </div>
        )}
      </li>
    );
  }

  return (
    <div className={styles.panel}>
      <section className={styles.card} aria-labelledby="names-title">
        <h2 id="names-title" className={styles.cardTitle}>
          Names
        </h2>
        <p className={styles.note}>
          The web address never changes, so links you have handed out keep working. A program already built keeps the old name in its writing until you
          press Build again.
        </p>
        <form onSubmit={saveNames} noValidate>
          <fieldset className={styles.fields} disabled={isBusy}>
            {view.isSingle ? (
              <div className={styles.fieldRow}>
                <div className={styles.field}>
                  <label htmlFor="group-name" className={styles.label}>
                    Restaurant name
                  </label>
                  <input
                    id="group-name"
                    type="text"
                    className={styles.input}
                    value={names.group}
                    maxLength={NAME_MAX}
                    autoComplete="off"
                    onChange={(event: ChangeEvent<HTMLInputElement>) => {
                      const value = event.currentTarget.value;
                      setNames((current) => ({ ...current, group: value }));
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                <p className={styles.eyebrow}>The group</p>
                <div className={styles.fieldRow}>
                  <div className={styles.field}>
                    <label htmlFor="group-name" className={styles.label}>
                      Group name
                    </label>
                    <input
                      id="group-name"
                      type="text"
                      className={styles.input}
                      value={names.group}
                      maxLength={NAME_MAX}
                      autoComplete="off"
                      onChange={(event: ChangeEvent<HTMLInputElement>) => {
                        const value = event.currentTarget.value;
                        setNames((current) => ({ ...current, group: value }));
                      }}
                    />
                  </div>
                  <div className={`${styles.field} ${styles.fieldNarrow}`}>
                    <label htmlFor="group-kind" className={styles.label}>
                      Type
                    </label>
                    <select
                      id="group-kind"
                      className={styles.input}
                      value={names.kind}
                      onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                        const value = event.currentTarget.value;
                        setNames((current) => ({ ...current, kind: value === "restaurant_group" ? "restaurant_group" : "hotel" }));
                      }}
                    >
                      <option value="hotel">Hotel</option>
                      <option value="restaurant_group">Restaurant group</option>
                    </select>
                  </div>
                </div>
                {view.outlets.length > 0 && <p className={`${styles.eyebrow} ${styles.ruled}`}>Its outlets</p>}
                {view.outlets.map((outlet, at) => (
                  <div key={outlet.slug} className={styles.fieldRow}>
                    <div className={styles.field}>
                      <label htmlFor={`outlet-name-${outlet.slug}`} className={styles.label}>
                        Outlet name<span className="visually-hidden">, {outlet.name}</span>
                      </label>
                      <input
                        id={`outlet-name-${outlet.slug}`}
                        type="text"
                        className={styles.input}
                        value={outletNames[at]?.name ?? ""}
                        maxLength={NAME_MAX}
                        autoComplete="off"
                        onChange={(event: ChangeEvent<HTMLInputElement>) => setOutlet(outlet.slug, "name", event.currentTarget.value)}
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor={`outlet-description-${outlet.slug}`} className={styles.label}>
                        Description<span className="visually-hidden">, {outlet.name}</span>
                      </label>
                      <input
                        id={`outlet-description-${outlet.slug}`}
                        type="text"
                        className={styles.input}
                        value={outletNames[at]?.description ?? ""}
                        maxLength={DESCRIPTION_MAX}
                        autoComplete="off"
                        onChange={(event: ChangeEvent<HTMLInputElement>) => setOutlet(outlet.slug, "description", event.currentTarget.value)}
                      />
                    </div>
                  </div>
                ))}
              </>
            )}
          </fieldset>
          <div className={styles.actions}>
            <button type="submit" className={styles.primaryButton} disabled={!canSave}>
              {busy === "rename" && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
              {busy === "rename" ? "Saving" : "Save names"}
            </button>
            <p className={styles.hint} aria-live="polite">
              {missingName ? "A name cannot be left empty." : changed ? "You have changes that are not saved." : "Nothing to save yet."}
            </p>
          </div>
        </form>
        {notice?.place === "names" && <NoticeLine notice={notice} />}
      </section>

      <section className={styles.card} aria-labelledby="archive-title">
        <h2 id="archive-title" className={styles.cardTitle}>
          Archive
        </h2>
        <p className={styles.note}>Archiving takes it off All groups and pauses its links. Nothing is erased, and you can restore it at any time.</p>
        <ul className={styles.rows}>
          {view.outlets.map((outlet) => archiveRow(outlet.slug, outlet.name, `${outlet.linksNote}.`, "Archive"))}
          {view.isSingle
            ? archiveRow(WHOLE, view.name, `${view.wholeLinksNote}.`, "Archive")
            : archiveRow(WHOLE, "The whole group", `${view.wholeNote}. ${view.wholeLinksNote}.`, "Archive the group")}
        </ul>
        {notice?.place === "archive" && <NoticeLine notice={notice} />}
      </section>

      {view.archivedOutlets.length > 0 && (
        <section className={styles.card} aria-labelledby="archived-title">
          <h2 id="archived-title" className={styles.cardTitle}>
            Archived
          </h2>
          <p className={styles.note}>Delete is offered only here, on something already archived.</p>
          <ul className={styles.rows}>{view.archivedOutlets.map((outlet) => archivedRow(outlet))}</ul>
          {notice?.place === "archived" && <NoticeLine notice={notice} />}
        </section>
      )}
    </div>
  );
}
