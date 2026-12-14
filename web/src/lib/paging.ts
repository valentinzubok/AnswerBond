/**
 * Paging for the console. `list_answers` and `list_challenges` return at most one page (the
 * contract allows up to 50 items); these helpers decide which page holds an item, so item 20 and
 * later stay reachable. Pure, so they are tested.
 */

/** Items per page the console asks for (the contract allows up to 50). */
export const PER_PAGE = 20;

/** The offset of the page that contains item `index`. */
export function pageOffsetFor(index: number, size = PER_PAGE): number {
  if (!Number.isFinite(index) || index < 0) return 0;
  return Math.floor(index / size) * size;
}

/** Every page offset for `total` items: 21 items -> [0, 20]. */
export function pageOffsets(total: number, size = PER_PAGE): number[] {
  const out: number[] = [];
  for (let o = 0; o < Math.max(0, total); o += size) out.push(o);
  return out.length ? out : [0];
}

/** A requested offset moved onto a real page boundary inside [0, total). */
export function clampOffset(offset: number, total: number, size = PER_PAGE): number {
  if (total <= 0) return 0;
  const last = pageOffsetFor(total - 1, size);
  return Math.min(Math.max(0, pageOffsetFor(offset, size)), last);
}

/** "challenges 20–20 of 21" for the page at `offset`. */
export function pageLabel(offset: number, total: number, noun = "challenges", size = PER_PAGE): string {
  if (total <= 0) return `no ${noun} yet`;
  const from = clampOffset(offset, total, size);
  const to = Math.min(total, from + size) - 1;
  return `${noun} ${from}–${to} of ${total}`;
}

/** An index typed by a person, or -1 when it is not one of `total` items. */
export function parseIndex(text: string, total: number): number {
  if (!/^\d+$/.test(text.trim())) return -1;
  const i = Number(text.trim());
  return i < total ? i : -1;
}
