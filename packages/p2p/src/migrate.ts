import { Option, Schema } from "effect";
import { Ticket } from "./ticket";
import { ReviewVisual } from "./visual";

// Records written by an earlier protocol version, and how each becomes the
// current shape. This is a MIGRATION, not a compatibility path: the app reads
// the current shape only; an old record is rewritten into it once — on the
// log, for everyone — and what cannot be rewritten is evicted. We know every
// shape we have ever written, so "cannot" should be rare.
//
// Adding a field to a record: add its default here, in the one function that
// knows the old shape, and bump PROTOCOL_VERSION. Nothing else learns the old
// shape.

/** Protocol 16 named the fields that hold reasons for what they hold:
 *  a decision's `userWhy` and `agentWhy` became `userReason` and
 *  `agentReason`, the `why` of a guess, a fork and an answer's option became
 *  `reason`, and a question's `whys` (every missing reason) became `missing`. */
const RENAMED: Readonly<Record<string, string>> = { userWhy: "userReason", agentWhy: "agentReason", whys: "missing" };
/** Where a `why` was a reason: in these, by the key they sit under. */
const WHY_UNDER = new Set(["guess", "forks", "options"]);
/** A review's Visual in words this build no longer reads (its blocks were
 *  renamed before it shipped): dropped, so the review reads without one,
 *  as not drawn yet, rather than not at all. */
const isVisual = Schema.is(ReviewVisual);
const unreadVisual = (key: string, value: unknown): boolean =>
  key === "visual" && typeof value === "object" && value !== null && "context" in value && !isVisual(value);

/** A record, anything holding one, as protocol 16 names its reasons: the
 *  same value back when nothing in it was renamed. Run before decoding: a
 *  struct drops fields it does not know, so an old record would otherwise
 *  decode, its reasons quietly gone. */
export const reasonsRenamed = (raw: unknown, under?: string): unknown => {
  if (Array.isArray(raw)) {
    const items = raw.map((item) => reasonsRenamed(item, under));
    return items.some((item, at) => item !== raw[at]) ? items : raw;
  }
  if (typeof raw !== "object" || raw === null) return raw;
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (unreadVisual(key, value)) {
      changed = true;
      continue;
    }
    const named = RENAMED[key] ?? (key === "why" && under !== undefined && WHY_UNDER.has(under) ? "reason" : key);
    const inner = reasonsRenamed(value, key);
    if (named !== key || inner !== value) changed = true;
    out[named] = inner;
  }
  return changed ? out : raw;
};

/** A ticket as protocols 2 and 3 wrote it: no `structureAt` (4 added it;
 *  `closed`, `from`, `whenClosed` were optional from the start, and the
 *  older kinds and statuses are subsets of today's). */
const LegacyTicket = Schema.Struct({
  ...Ticket.fields,
  structureAt: Schema.optional(Schema.Finite),
});

const current = Schema.decodeUnknownOption(Ticket);
const legacy = Schema.decodeUnknownOption(LegacyTicket);

export interface Read<A> {
  readonly value: A;
  /** true when the record had to be rewritten into the current shape */
  readonly migrated: boolean;
}

/** Read a ticket from a view row or a log entry: the current shape as it is,
 *  an older shape rewritten — the author's structure clock starts at the
 *  ticket's last change, the only time it had — or nothing. */
export const readTicket = (raw: unknown): Read<Ticket> | null => {
  const renamed = reasonsRenamed(raw);
  const now = current(renamed);
  if (Option.isSome(now)) return { value: now.value, migrated: renamed !== raw };
  const old = legacy(renamed);
  if (Option.isNone(old)) return null;
  const ticket = old.value;
  return { value: { ...ticket, structureAt: ticket.structureAt ?? ticket.updatedAt }, migrated: true };
};

/** The kinds of view row a migration exists for, by key prefix. */
export const migrateRow = (prefix: string, raw: unknown): Read<unknown> | null => (prefix === "ticket" ? readTicket(raw) : null);

/** A log entry we could not decode: the migrated entry, when its record has
 *  an older shape we know. */
export const migrateOp = (raw: unknown): { readonly op: "ticket"; readonly ticket: Ticket } | null => {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (record.op !== "ticket") return null;
  const read = readTicket(record.ticket);
  return read ? { op: "ticket", ticket: read.value } : null;
};
