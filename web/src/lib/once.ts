/**
 * A round record is written once under its own number and never changes, so it is read once per
 * page load instead of on every refresh. "Not there" (null) is never remembered: it can appear.
 */
const kept = new Map<string, unknown>();

export async function once<T>(key: string, read: () => Promise<T | null>): Promise<T | null> {
  if (kept.has(key)) return kept.get(key) as T;
  const value = await read();
  if (value !== null) kept.set(key, value);
  return value;
}
