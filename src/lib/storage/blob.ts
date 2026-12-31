/*
 * Location: menu-standards-app/src/lib/storage/blob.ts
 *
 * Private file storage for Menu Standards, on Vercel Blob.
 *
 * Everything a client hands us lives here: uploaded menus, what the reader
 * pulled out of them, built programs, and the index file. The store is
 * private, so no file opens by address alone. Every read goes through
 * server code holding the store's credentials.
 *
 * Credentials: on Vercel, the storage library signs in with short-lived
 * credentials that Vercel issues and renews by itself (decision 44). No
 * permanent storage key is kept on the live site. This file never reads or
 * passes credentials; the library finds them.
 *
 * Layout, organized by group and outlet:
 *
 *   index/index.json                                          the index
 *   groups/{group}/outlets/{outlet}/uploads/{name}-{random}.{ext}
 *                                                             uploaded menus
 *   groups/{group}/outlets/{outlet}/menus/{menuId}.json       reader results
 *   groups/{group}/outlets/{outlet}/plans/v{n}.json           plan versions
 *   groups/{group}/outlets/{outlet}/programs/{programId}/v{n}.json
 *                                                             program versions
 *
 * Storage adds a random ending to every uploaded file name, so names cannot
 * be guessed and two uploads never collide. Slugs never change once issued
 * (decision 19), so these paths stay valid for the life of a program.
 *
 * Listing: the command screen (src/app/admin/page.tsx) asks how many
 * menus have been read for each outlet and its latest plan version, and
 * the plan screen and route list one outlet's menus and plans.
 *
 * Erasing (decision 116): deleting a group or an outlet erases its whole
 * folder, at the bottom of this file. It is the only place a stored file
 * is ever removed. The folder is built here from checked slugs, never
 * taken as text from a request, so an erase cannot reach the index or
 * another client's files.
 *
 * Server only. Browser code never imports this file.
 */

import { BlobNotFoundError, BlobPreconditionFailedError, del, get, head, list, put } from "@vercel/blob";
import type { z } from "zod";

import { IdSchema, SlugSchema } from "@/lib/schemas/common";

/* Limits */

/** The largest menu file accepted: room for phone photos and long PDFs. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** How long a browser has to start an upload after receiving permission. */
export const UPLOAD_URL_LIFETIME_MS = 10 * 60 * 1000;

/**
 * The longest file name the browser may request, before storage adds its
 * random ending. Stored names are longer, so the reader accepts up to
 * MAX_STORED_STEM_LENGTH when it reads a file back.
 */
export const MAX_REQUESTED_STEM_LENGTH = 80;
const MAX_STORED_STEM_LENGTH = 160;

/** The largest stored record read or written. The index is far smaller. */
const MAX_JSON_BYTES = 16 * 1024 * 1024;

/** Stored records are always read fresh, so a short cache time is enough. */
const JSON_CACHE_SECONDS = 60;

/** The most files one listing page returns, which is also storage's limit. */
const LIST_PAGE_SIZE = 1000;

/** Stops a runaway listing: 50 pages is 50,000 files, far beyond version 1. */
const MAX_LIST_PAGES = 50;

/** How many files one erase request names. Storage accepts up to 1,000. */
const ERASE_BATCH_SIZE = 500;

/**
 * File types a menu may arrive as, by extension. These are the formats the
 * reader's models accept: PDF for documents, and JPEG, PNG, or WebP for
 * photos and screenshots. iPhone HEIC photos are refused.
 */
const UPLOAD_TYPES = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

export type UploadExtension = keyof typeof UPLOAD_TYPES;
export type UploadContentType = (typeof UPLOAD_TYPES)[UploadExtension];

function isUploadExtension(value: string): value is UploadExtension {
  return Object.hasOwn(UPLOAD_TYPES, value);
}

/* Paths */

export const INDEX_PATHNAME = "index/index.json";

/** A file name without its extension: letters, numbers, single hyphens. */
const FILE_STEM_PATTERN = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

const UPLOAD_PATHNAME_PATTERN = /^groups\/([^/]+)\/outlets\/([^/]+)\/uploads\/([^/]+)\.([a-z]+)$/;

const MENU_RECORD_PATHNAME_PATTERN = /^groups\/([^/]+)\/outlets\/([^/]+)\/menus\/([^/]+)\.json$/;

const PLAN_VERSION_PATHNAME_PATTERN = /^groups\/([^/]+)\/outlets\/([^/]+)\/plans\/v([1-9][0-9]{0,4})\.json$/;

/** Longer than any valid path, checked before any pattern runs. */
const MAX_PATHNAME_LENGTH = 400;

function isSlug(value: string): boolean {
  return SlugSchema.safeParse(value).success;
}

function requireSlug(value: string, label: string): string {
  if (!isSlug(value)) {
    throw new Error(`Not a valid ${label} slug.`);
  }
  return value;
}

function requireId(value: string, label: string): string {
  if (!IdSchema.safeParse(value).success) {
    throw new Error(`Not a valid ${label} identifier.`);
  }
  return value;
}

/** The folder holding everything for one group: every outlet's folder sits inside it. */
export function groupFolder(groupSlug: string): string {
  return `groups/${requireSlug(groupSlug, "group")}`;
}

/** The folder holding everything for one outlet. */
export function outletFolder(groupSlug: string, outletSlug: string): string {
  return `groups/${requireSlug(groupSlug, "group")}/outlets/${requireSlug(outletSlug, "outlet")}`;
}

/** Where an uploaded menu goes, before storage adds its random ending. */
export function menuUploadPathname(
  groupSlug: string,
  outletSlug: string,
  fileStem: string,
  extension: UploadExtension,
): string {
  if (fileStem.length > MAX_REQUESTED_STEM_LENGTH || !FILE_STEM_PATTERN.test(fileStem)) {
    throw new Error("Not a valid file name.");
  }
  return `${outletFolder(groupSlug, outletSlug)}/uploads/${fileStem}.${extension}`;
}

/** Where the reader's result for one menu is saved. */
export function menuRecordPathname(groupSlug: string, outletSlug: string, menuId: string): string {
  return `${outletFolder(groupSlug, outletSlug)}/menus/${requireId(menuId, "menu")}.json`;
}

/** Where one version of an outlet's plan is saved. Versions are never overwritten. */
export function planVersionPathname(groupSlug: string, outletSlug: string, version: number): string {
  if (!Number.isInteger(version) || version < 1 || version > 10000) {
    throw new Error("A plan version is a whole number from 1 to 10,000.");
  }
  return `${outletFolder(groupSlug, outletSlug)}/plans/v${version}.json`;
}

/** Where one version of a program is saved. Versions are never overwritten. */
export function programVersionPathname(
  groupSlug: string,
  outletSlug: string,
  programId: string,
  version: number,
): string {
  if (!Number.isInteger(version) || version < 1) {
    throw new Error("A program version is a whole number from 1 up.");
  }
  return `${outletFolder(groupSlug, outletSlug)}/programs/${requireId(programId, "program")}/v${version}.json`;
}

/** An upload address broken into its parts, after every part was checked. */
export type UploadLocation = {
  readonly groupSlug: string;
  readonly outletSlug: string;
  readonly fileStem: string;
  readonly extension: UploadExtension;
  readonly contentType: UploadContentType;
};

/**
 * Reads an upload address, whether requested by the browser or already
 * stored with its random ending. Returns null for anything outside the
 * layout: another folder, a bad slug, a dot or slash in the name, or a file
 * type the reader does not accept.
 */
export function parseMenuUploadPathname(pathname: string): UploadLocation | null {
  if (pathname.length > MAX_PATHNAME_LENGTH) {
    return null;
  }
  const match = UPLOAD_PATHNAME_PATTERN.exec(pathname);
  if (match === null) {
    return null;
  }
  const [, groupSlug, outletSlug, fileStem, extension] = match;
  if (groupSlug === undefined || outletSlug === undefined || fileStem === undefined || extension === undefined) {
    return null;
  }
  if (!isSlug(groupSlug) || !isSlug(outletSlug)) {
    return null;
  }
  if (fileStem.length > MAX_STORED_STEM_LENGTH || !FILE_STEM_PATTERN.test(fileStem)) {
    return null;
  }
  if (!isUploadExtension(extension)) {
    return null;
  }
  return {
    groupSlug,
    outletSlug,
    fileStem,
    extension,
    contentType: UPLOAD_TYPES[extension],
  };
}

/* Stored records (JSON) */

export type StoredJson<T> = {
  readonly data: T;
  /**
   * The version tag that arrived with the file. It is not the tag to
   * replace the file with: use readVersionTag for that (decision 112).
   */
  readonly etag: string;
};

/**
 * The version tag storage holds for a file right now, asked of storage
 * itself. This is the tag to hand back when replacing the file, the way
 * Vercel documents a safe replace. Returns null when the file does not
 * exist.
 *
 * It is a separate question from reading the file, because the tag that
 * arrives with a file's content was refused by storage on December 30,
 * 2026, three tries in a row, with no other writer (decision 112).
 */
export async function readVersionTag(pathname: string): Promise<string | null> {
  try {
    const found = await head(pathname);
    return found.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      return null;
    }
    throw error;
  }
}

/**
 * Reads a stored record and checks it against its schema. Always reads the
 * latest copy, skipping the cache. Returns null when the file does not
 * exist, and throws when it exists but does not match the schema, so bad
 * data stops here instead of reaching a screen.
 */
export async function readJson<S extends z.ZodType>(
  pathname: string,
  schema: S,
): Promise<StoredJson<z.output<S>> | null> {
  const result = await get(pathname, { access: "private", useCache: false });
  if (result === null) {
    return null;
  }
  if (result.statusCode !== 200 || result.stream === null) {
    throw new Error(`Storage returned no content for ${pathname}.`);
  }
  if (result.blob.size !== null && result.blob.size > MAX_JSON_BYTES) {
    await result.stream.cancel();
    throw new Error(`Stored record is too large: ${pathname}.`);
  }

  const text = await new Response(result.stream).text();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`Stored record is not valid JSON: ${pathname}.`, { cause: error });
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Stored record does not match its schema: ${pathname}.`, { cause: parsed.error });
  }
  return { data: parsed.data, etag: result.blob.etag };
}

/**
 * How a record is written:
 * - create: only if nothing exists at that address yet.
 * - replace: only if the stored copy still carries this version tag, so a
 *   change made in between is never overwritten.
 */
export type WriteMode = { readonly kind: "create" } | { readonly kind: "replace"; readonly etag: string };

/** Writes a record. Returns the new version tag. */
export async function writeJson(pathname: string, data: unknown, mode: WriteMode): Promise<{ etag: string }> {
  const body = JSON.stringify(data);
  if (new TextEncoder().encode(body).byteLength > MAX_JSON_BYTES) {
    throw new Error(`Record is too large to store: ${pathname}.`);
  }

  const shared = {
    access: "private",
    addRandomSuffix: false,
    contentType: "application/json",
    cacheControlMaxAge: JSON_CACHE_SECONDS,
  } as const;

  const result =
    mode.kind === "create"
      ? await put(pathname, body, { ...shared, allowOverwrite: false })
      : await put(pathname, body, { ...shared, allowOverwrite: true, ifMatch: mode.etag });

  return { etag: result.etag };
}

/** True when a replace failed because someone else changed the file first. */
export function isWriteConflict(error: unknown): boolean {
  return error instanceof BlobPreconditionFailedError;
}

/* Uploaded files */

export type StoredFile = {
  readonly pathname: string;
  readonly bytes: Uint8Array;
  /** Taken from storage, never from what the browser claimed. */
  readonly contentType: string;
  readonly byteSize: number;
  readonly uploadedAt: Date;
};

/**
 * Reads an uploaded file into memory, for the reader to send on
 * (decision 43). Returns null when the file does not exist. Refuses
 * anything larger than an upload can be.
 */
export async function readFile(pathname: string): Promise<StoredFile | null> {
  const result = await get(pathname, { access: "private" });
  if (result === null) {
    return null;
  }
  if (result.statusCode !== 200 || result.stream === null) {
    throw new Error(`Storage returned no content for ${pathname}.`);
  }
  if (result.blob.size !== null && result.blob.size > MAX_UPLOAD_BYTES) {
    await result.stream.cancel();
    throw new Error(`Stored file is larger than an upload can be: ${pathname}.`);
  }

  const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error(`Stored file is larger than an upload can be: ${pathname}.`);
  }

  return {
    pathname: result.blob.pathname,
    bytes,
    contentType: result.blob.contentType ?? "application/octet-stream",
    byteSize: bytes.byteLength,
    uploadedAt: result.blob.uploadedAt,
  };
}

/* Listing and counting */

/** The key per-outlet figures are stored under: "seagate/pool-bar". */
export function outletCountKey(groupSlug: string, outletSlug: string): string {
  return `${groupSlug}/${outletSlug}`;
}

type MenuRecordLocation = { readonly groupSlug: string; readonly outletSlug: string; readonly menuId: string };
type PlanVersionLocation = { readonly groupSlug: string; readonly outletSlug: string; readonly version: number };

/** Reads a reader record's address. Returns null for anything outside the layout. */
export function parseMenuRecordPathname(pathname: string): MenuRecordLocation | null {
  const match = MENU_RECORD_PATHNAME_PATTERN.exec(pathname);
  const groupSlug = match?.[1];
  const outletSlug = match?.[2];
  const menuId = match?.[3];
  if (groupSlug === undefined || outletSlug === undefined || menuId === undefined) {
    return null;
  }
  if (!isSlug(groupSlug) || !isSlug(outletSlug) || !IdSchema.safeParse(menuId).success) {
    return null;
  }
  return { groupSlug, outletSlug, menuId };
}

/** Reads a plan version's address. Returns null for anything outside the layout. */
export function parsePlanVersionPathname(pathname: string): PlanVersionLocation | null {
  const match = PLAN_VERSION_PATHNAME_PATTERN.exec(pathname);
  const groupSlug = match?.[1];
  const outletSlug = match?.[2];
  const version = Number(match?.[3]);
  if (groupSlug === undefined || outletSlug === undefined || !Number.isInteger(version)) {
    return null;
  }
  if (!isSlug(groupSlug) || !isSlug(outletSlug)) {
    return null;
  }
  return { groupSlug, outletSlug, version };
}

/** Every stored file under a prefix, a page of up to 1,000 at a time. */
async function listAll(prefix: string): Promise<{ readonly pathname: string; readonly uploadedAt: Date }[]> {
  const files: { pathname: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const result = await list({ prefix, limit: LIST_PAGE_SIZE, cursor });
    for (const blob of result.blobs) {
      files.push({ pathname: blob.pathname, uploadedAt: blob.uploadedAt });
    }
    if (!result.hasMore || result.cursor === undefined) {
      return files;
    }
    cursor = result.cursor;
  }
  throw new Error(`Storage holds more than ${MAX_LIST_PAGES * LIST_PAGE_SIZE} files under ${prefix}; listing stopped.`);
}

export type OutletFigures = {
  readonly menusRead: number;
  /** The newest plan version saved, or null when the outlet has no plan. */
  readonly latestPlanVersion: number | null;
};

/**
 * Menus read and the latest plan version for every outlet, keyed by
 * outletCountKey, from one listing of every group's files. Outlets with no
 * reads and no plans are left out.
 */
export async function summarizeOutletFiles(): Promise<ReadonlyMap<string, OutletFigures>> {
  const figures = new Map<string, { menusRead: number; latestPlanVersion: number | null }>();
  const entry = (key: string) => {
    const existing = figures.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const created = { menusRead: 0, latestPlanVersion: null as number | null };
    figures.set(key, created);
    return created;
  };
  for (const file of await listAll("groups/")) {
    const menu = parseMenuRecordPathname(file.pathname);
    if (menu !== null) {
      entry(outletCountKey(menu.groupSlug, menu.outletSlug)).menusRead += 1;
      continue;
    }
    const plan = parsePlanVersionPathname(file.pathname);
    if (plan !== null) {
      const current = entry(outletCountKey(plan.groupSlug, plan.outletSlug));
      current.latestPlanVersion = Math.max(current.latestPlanVersion ?? 0, plan.version);
    }
  }
  return figures;
}

/**
 * How many menus have been read for each outlet, keyed by outletCountKey.
 * Outlets with no reads are left out.
 */
export async function countMenuRecords(): Promise<ReadonlyMap<string, number>> {
  const counts = new Map<string, number>();
  for (const [key, figures] of await summarizeOutletFiles()) {
    if (figures.menusRead > 0) {
      counts.set(key, figures.menusRead);
    }
  }
  return counts;
}

/** One outlet's reader records, newest first, as menu identifiers with their addresses. */
export async function listMenuRecords(
  groupSlug: string,
  outletSlug: string,
): Promise<{ readonly menuId: string; readonly pathname: string; readonly uploadedAt: Date }[]> {
  const files = await listAll(`${outletFolder(groupSlug, outletSlug)}/menus/`);
  return files
    .flatMap((file) => {
      const location = parseMenuRecordPathname(file.pathname);
      return location !== null && location.groupSlug === groupSlug && location.outletSlug === outletSlug
        ? [{ menuId: location.menuId, pathname: file.pathname, uploadedAt: file.uploadedAt }]
        : [];
    })
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

/** The newest plan version saved for one outlet, or null when it has none. */
export async function latestPlanVersion(groupSlug: string, outletSlug: string): Promise<number | null> {
  const files = await listAll(`${outletFolder(groupSlug, outletSlug)}/plans/`);
  let latest: number | null = null;
  for (const file of files) {
    const location = parsePlanVersionPathname(file.pathname);
    if (location !== null && location.groupSlug === groupSlug && location.outletSlug === outletSlug) {
      latest = Math.max(latest ?? 0, location.version);
    }
  }
  return latest;
}

/* Erasing */

/**
 * Erases every file under a folder and confirms storage lists none
 * afterwards. Returns how many files were erased.
 *
 * "prefix" ends in a slash, so "groups/sea/" can never match
 * "groups/seagate/". Every address storage lists is checked against the
 * prefix again before it is named in an erase.
 *
 * Erasing is not all or nothing: a failure part way leaves some files
 * gone and some in place. Running it again erases the rest, and erasing a
 * file that is already gone is not an error. The caller marks the delete
 * as begun before calling this, so a half-erased folder is never restored
 * (src/lib/tenants/manage-group.ts).
 */
async function erasePrefix(prefix: string): Promise<number> {
  if (!prefix.startsWith("groups/") || !prefix.endsWith("/")) {
    throw new Error("Only a group's or an outlet's folder can be erased.");
  }
  const pathnames = (await listAll(prefix)).map((file) => file.pathname);
  if (pathnames.some((pathname) => !pathname.startsWith(prefix))) {
    throw new Error(`Storage listed a file outside ${prefix}; nothing was erased.`);
  }
  for (let start = 0; start < pathnames.length; start += ERASE_BATCH_SIZE) {
    await del(pathnames.slice(start, start + ERASE_BATCH_SIZE));
  }
  const left = (await listAll(prefix)).length;
  if (left > 0) {
    throw new Error(`Storage still lists ${left} files under ${prefix} after erasing.`);
  }
  return pathnames.length;
}

/** Erases everything stored for one outlet: its uploads, reads, plans, programs, and build records. */
export async function eraseOutletFiles(groupSlug: string, outletSlug: string): Promise<number> {
  return erasePrefix(`${outletFolder(groupSlug, outletSlug)}/`);
}

/** Erases everything stored for one group and every outlet in it. */
export async function eraseGroupFiles(groupSlug: string): Promise<number> {
  return erasePrefix(`${groupFolder(groupSlug)}/`);
}
