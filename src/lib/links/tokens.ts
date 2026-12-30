/*
 * Location: menu-standards-app/src/lib/links/tokens.ts
 *
 * The codes at the end of the secret links (decision 2), and the
 * fingerprints kept in their place.
 *
 * A code is the only thing that opens a link, so three rules hold here:
 * 1. A code comes from the system's secure random source: 24 random bytes,
 *    written as 32 safe characters. That is 192 bits. Guessing one is not
 *    possible in practice, however many tries are made.
 * 2. A code is never stored. The index keeps only its SHA-256 fingerprint,
 *    so a leaked storage file cannot open anyone's program. A slow,
 *    password-style hash is not needed: those exist to protect short
 *    secrets a person chose, and a code is long and random.
 * 3. Fingerprints are compared in constant time, and every link is looked
 *    at before an answer is given, so how long a lookup takes says nothing
 *    about how close a guess was.
 *
 * Nothing here is ever logged. Server only: it uses Node's own crypto.
 */

import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

import { isWellFormedCode, type Link, LINK_CODE_LENGTH } from "@/lib/schemas/links";

/** Random bytes behind one code. Base64 turns every 3 bytes into 4 characters, so 24 bytes make 32. */
const CODE_BYTES = (LINK_CODE_LENGTH / 4) * 3;

/** A new link's identifier, for the index and the Admin's screen. It opens nothing. */
export function newLinkId(): string {
  return `link-${randomUUID()}`;
}

/** A new code: 32 characters from A to Z, a to z, 0 to 9, hyphen, and underscore. Shown once, then gone. */
export function newLinkCode(): string {
  const code = randomBytes(CODE_BYTES).toString("base64url");
  if (code.length !== LINK_CODE_LENGTH || !isWellFormedCode(code)) {
    // Not reachable with Node's own encoder. A code of the wrong shape must never go out.
    throw new Error("A new link code came out in the wrong shape.");
  }
  return code;
}

/** The fingerprint of a code: 64 hexadecimal characters. This is what the index keeps. */
export function fingerprintOf(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

/** True when two fingerprints are the same, compared in constant time. */
function sameFingerprint(left: string, right: string): boolean {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

/**
 * The link a code opens, or null. A code of the wrong shape is refused
 * before anything is worked out. Every link is compared, with no early
 * way out, so the time taken is the same whether or not one matched.
 *
 * Finding a link says nothing about whether it still works. The caller
 * checks that it was made for this kind of page, and that it has not been
 * canceled and has not expired.
 */
export function findLinkByCode(links: readonly Link[], code: string): Link | null {
  if (!isWellFormedCode(code)) {
    return null;
  }
  const fingerprint = fingerprintOf(code);
  let found: Link | null = null;
  for (const link of links) {
    if (sameFingerprint(link.codeFingerprint, fingerprint)) {
      found = link;
    }
  }
  return found;
}
