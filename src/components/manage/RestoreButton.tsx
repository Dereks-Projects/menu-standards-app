/*
 * Location: menu-standards-app/src/components/manage/RestoreButton.tsx
 *
 * The Restore button on one row of the "Archived" list at the bottom of
 * "All groups" (src/app/admin/page.tsx, decision 116). One press brings an
 * archived group or outlet back as it was. The press is saved by
 * src/app/api/groups/manage/route.ts, which checks it against the rules
 * again, and the page is then loaded again so the list comes from what
 * was saved.
 *
 * Restoring asks nothing first: it erases nothing, and archiving it again
 * undoes it.
 *
 * Only the Admin sees this button (decision 88). The password gate is a
 * door and a cost control, not user accounts.
 */

"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import styles from "./Manage.module.css";

const MANAGE_API_PATH = "/api/groups/manage";

/** The longest error message shown on screen. */
const MAX_MESSAGE_LENGTH = 300;

const ErrorReplySchema = z.object({ error: z.string().trim().min(1) });

type RestoreButtonProps = {
  readonly groupSlug: string;
  /** Null restores the whole group. */
  readonly outletSlug: string | null;
  /** The group's or outlet's name, so each button says what it restores. */
  readonly name: string;
};

export function RestoreButton({ groupSlug, outletSlug, name }: RestoreButtonProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function restore() {
    if (busy) {
      return;
    }
    setBusy(true);
    setProblem(null);
    let failure: string;
    try {
      const response = await fetch(MANAGE_API_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "restore", groupSlug, outletSlug }),
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.ok) {
        // The saved index is the truth. Loading the page again shows it. The button stays off until then.
        window.location.reload();
        return;
      }
      if (response.status === 401) {
        failure = "This device is locked. Unlock it and try again.";
      } else {
        let reply: unknown = null;
        try {
          reply = await response.json();
        } catch {
          // A reply that is not JSON is handled by its status below.
        }
        const error = ErrorReplySchema.safeParse(reply);
        failure = error.success ? error.data.error : `It could not be restored (error ${response.status}). Try again.`;
      }
    } catch {
      failure = "Could not reach the server. Check the connection and try again.";
    }
    setProblem(failure.length > MAX_MESSAGE_LENGTH ? `${failure.slice(0, MAX_MESSAGE_LENGTH)}...` : failure);
    setBusy(false);
  }

  return (
    <>
      <button type="button" className={styles.secondaryButton} disabled={busy} aria-label={busy ? `Restoring ${name}` : `Restore ${name}`} onClick={() => restore()}>
        {busy && <LoaderCircle aria-hidden="true" size={16} className={styles.spin} />}
        {busy ? "Restoring" : "Restore"}
      </button>
      {problem !== null && (
        <p className={styles.notice} role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
