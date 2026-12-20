/*
 * Location: menu-standards-app/src/components/formats/mixed-order.ts
 *
 * Puts the cards of a practice tool in a mixed order that is the same on
 * every visit. The order is worked out from the tool's identifier, not
 * from chance, so the server and the browser always draw the same page,
 * and a reader who comes back finds the cards where they were.
 *
 * A tool can also name one order to avoid. Rank avoids the right answer,
 * and Match avoids lining each card up with its partner, so a tool never
 * arrives already solved.
 *
 * A plain file with no hooks and no browser code.
 */

/** A well-mixed number worked out from text, the same every time for the same text. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  // A final stir, so texts that differ only in their last character still land far apart.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

function sameOrder(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * The positions 0 to count - 1 in a mixed order that is the same on every
 * visit for the same seed. When the mixed order comes out equal to "avoid",
 * the first card moves to the end, so the avoided order is never returned
 * for two or more cards.
 */
export function mixedOrder(count: number, seed: string, avoid?: readonly number[]): number[] {
  const order = Array.from({ length: count }, (_, index) => index).sort(
    (a, b) => hashOf(`${seed}|${a}`) - hashOf(`${seed}|${b}`) || a - b,
  );
  if (avoid !== undefined && count > 1 && sameOrder(order, avoid)) {
    const [first, ...rest] = order;
    return first === undefined ? order : [...rest, first];
  }
  return order;
}
