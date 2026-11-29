// Data read again comes back as all-new objects, even where nothing in it
// changed. Drawn as it comes, every list on the page took each part for a new
// one and drew it from nothing: the whole diff went and came back each time
// the review moved (a comment left, a draft). Read again, it keeps the very
// objects it had wherever a part is the same, so only what changed is drawn.

/** An object as data reads: no class of its own (a Map, a Date) to compare inside. */
const plain = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** `next`, its parts that equal `last`'s the very objects `last` had — and
 *  `last` itself when nothing in it changed. Lists are matched place by place. */
export function sameParts<T>(last: unknown, next: T): T {
  if (Object.is(last, next) || typeof last !== "object" || typeof next !== "object" || last === null || next === null) return next;
  if (Array.isArray(next)) {
    if (!Array.isArray(last)) return next;
    const parts = next.map((part, index) => sameParts(last[index], part));
    return (parts.length === last.length && parts.every((part, index) => part === last[index]) ? last : parts) as T;
  }
  if (Array.isArray(last) || !plain(last) || !plain(next)) return next;
  const before = last as Record<string, unknown>;
  const keys = Object.keys(next);
  let same = keys.length === Object.keys(before).length;
  const parts: Record<string, unknown> = {};
  for (const key of keys) {
    parts[key] = sameParts(before[key], (next as Record<string, unknown>)[key]);
    if (!(key in before) || parts[key] !== before[key]) same = false;
  }
  return (same ? last : parts) as T;
}
