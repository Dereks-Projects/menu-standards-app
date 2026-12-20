/*
 * Location: menu-standards-app/src/lib/engine/versions.ts
 *
 * A program's version history. Every save of a program is a new version:
 * a new file in storage that never overwrites an earlier one, and one new
 * stamp in the program's own history saying who saved it and why
 * (decision 5).
 *
 * In version 1 the last save wins. The app has one editor, the Admin
 * (decision 88), so two people never save at the same moment. Storage
 * still refuses to write a version number that already exists, so even a
 * double click can never overwrite a saved version.
 *
 * Like the rest of the engine, this file never touches storage. It works
 * out the next stamp, and the caller saves the program.
 */

import type { VersionStamp } from "@/lib/schemas/common";
import { type Program, PROGRAM_VERSIONS_MAX } from "@/lib/schemas/program";

/** The longest note a version stamp holds, as common.ts holds it. */
const NOTE_MAX = 200;

export type NextVersion = {
  /** The number this save is stored as: 1 for a first build, then 2, 3, and so on. */
  readonly version: number;
  /** The program's history with the new stamp added, oldest first. */
  readonly versions: VersionStamp[];
  /** When the program was first built. Kept by every later version. */
  readonly createdAt: string;
};

/**
 * The stamp for the next save of a program. "previous" is the program's
 * newest saved version, or null for a first build.
 *
 * A program keeps its newest 200 stamps. If it ever passes that, the
 * oldest stamps drop off the list. Their files stay in storage.
 */
export function nextVersion(
  previous: Pick<Program, "versions" | "createdAt"> | null,
  author: VersionStamp["author"],
  note: string,
  now: Date,
): NextVersion {
  const earlier = previous?.versions ?? [];
  const version = earlier.reduce((highest, stamp) => Math.max(highest, stamp.version), 0) + 1;
  const stamp: VersionStamp = { version, createdAt: now.toISOString(), author, note: note.trim().slice(0, NOTE_MAX) };
  return {
    version,
    versions: [...earlier, stamp].slice(-PROGRAM_VERSIONS_MAX),
    createdAt: previous?.createdAt ?? stamp.createdAt,
  };
}
