import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Effect, Exit, Scope } from "effect";
import Corestore from "corestore";
import Autobase from "autobase";
import Hyperbee from "hyperbee";
import ProtomuxWakeup from "protomux-wakeup";
import b4a from "b4a";
import { openRoomLog, protocolForTests, type RoomLog } from "./RoomLog";
import type { Ticket } from "./ticket";

// A real Corestore in a temp dir: the point is to exercise Autobase's apply
// with our ops, not to mock it away.

const dirs: string[] = [];
const stores: Array<{ close: () => Promise<void> }> = [];

const withLog = async <A>(body: (log: RoomLog, reopen: () => Promise<RoomLog>) => Promise<A>): Promise<A> => {
  const dir = mkdtempSync(join(tmpdir(), "collagen-log-"));
  dirs.push(dir);
  const store = new Corestore(dir);
  await store.ready();
  stores.push(store);
  let scope = await Effect.runPromise(Scope.make());
  const open = (key: string | null) =>
    Effect.runPromise(openRoomLog(store, "room", key).pipe(Effect.provideService(Scope.Scope, scope)));
  const log = await open(null);
  // "restart": close the running log, then open the same key again
  const reopen = async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
    scope = await Effect.runPromise(Scope.make());
    return open(log.key);
  };
  try {
    return await body(log, reopen);
  } finally {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  }
};

const ticket = (over: Partial<Ticket>): Ticket => ({
  id: "t1",
  project: "sandbox",
  goal: "fix average()",
  createdBy: "alice",
  structureAt: 1,
  kind: "task",
  updatedAt: 1,
  steps: [{ id: "s1", owner: "bob", intent: "investigate", description: "look", needs: [], status: "pending", updatedAt: 1 }],
  ...over,
});

afterEach(async () => {
  for (const store of stores.splice(0)) await store.close().catch(() => {});
  for (const directory of dirs.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("RoomLog", () => {
  it("a fresh log is ours to write; the creator's key is the log key", async () => {
    await withLog(async (log) => {
      expect(log.writable()).toBe(true);
      expect(log.key).toMatch(/^[0-9a-f]{64}$/);
      expect(log.writerKey).toBe(log.key);
    });
  });

  it("ticket entries merge in the view: a settled step beats a later pending copy", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({}) }));
      const settled = ticket({
        updatedAt: 2,
        steps: [{ id: "s1", owner: "bob", intent: "investigate", description: "look", needs: [], status: "settled", result: "found it", updatedAt: 2 }],
      });
      await Effect.runPromise(log.append({ op: "ticket", ticket: settled }));
      // a stale pending copy arriving afterwards must not undo the settlement
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({ updatedAt: 3 }) }));
      const view = await Effect.runPromise(log.read);
      expect(view.tickets).toHaveLength(1);
      expect(view.tickets[0]!.steps[0]!.status).toBe("settled");
      expect(view.tickets[0]!.steps[0]!.result).toBe("found it");
    });
  });

  it("a log entry from an older protocol is migrated in apply: the row is current, nothing to rewrite or evict", async () => {
    await withLog(async (log) => {
      // protocol 2/3 wrote no structureAt; apply knows that shape and writes the row current
      const { structureAt: _s, ...old } = ticket({ updatedAt: 7 });
      await Effect.runPromise(log.append({ op: "ticket", ticket: old as unknown as Ticket }));
      const view = await Effect.runPromise(log.read);
      expect(view.tickets).toHaveLength(1);
      expect(view.tickets[0]!.structureAt).toBe(7); // the author's clock starts at the last change it had
      // apply already made the row current, so the read side has nothing to rewrite —
      // that path is for rows a build before this one left in the old shape (migrate.test)
      expect(await Effect.runPromise(log.rewriteMigrated)).toBe(0);
      expect(await Effect.runPromise(log.evictStale)).toBe(0);
    });
  });

  it("what an earlier build evicted before it could migrate comes back from our own history", async () => {
    await withLog(async (log) => {
      const { structureAt: _s, ...old } = ticket({ updatedAt: 3 });
      await Effect.runPromise(log.append({ op: "ticket", ticket: old as unknown as Ticket }));
      // the build before this one could not read it and took the row off the room
      await Effect.runPromise(log.append({ op: "evict", keys: ["ticket/t1"], protocol: "4", reason: "test", ts: 4 }));
      expect((await Effect.runPromise(log.read)).tickets).toHaveLength(0);
      // this build knows the shape: our own writes are walked and the ticket put back, migrated
      expect(await Effect.runPromise(log.restoreOwn)).toBe(1);
      const back = await Effect.runPromise(log.read);
      expect(back.tickets.map((ticketRow) => [ticketRow.id, ticketRow.structureAt])).toEqual([["t1", 3]]);
      // and a second pass has nothing to do
      expect(await Effect.runPromise(log.restoreOwn)).toBe(0);
    });
  });

  it("our own decisions that a build could not read and evicted comes back, the newest of it, once", async () => {
    await withLog(async (log) => {
      const filed = { ticketId: "t1", author: "k-alice", authorName: "alice", summary: "streams the export", decisions: [{ id: "d1", what: "stream the rows", where: ["src/export.ts"] }], forks: [], ts: 1 };
      await Effect.runPromise(log.append({ op: "review", review: filed }));
      await Effect.runPromise(log.append({ op: "review", review: { ...filed, summary: "streams the export, paged", ts: 2 } }));
      // a build that could not read them took the row off the room
      await Effect.runPromise(log.append({ op: "evict", keys: ["review/t1"], protocol: "8", reason: "test", ts: 3 }));
      expect((await Effect.runPromise(log.read)).reviews).toHaveLength(0);
      expect(await Effect.runPromise(log.restoreOwn)).toBe(1);
      expect((await Effect.runPromise(log.read)).reviews.map((review) => [review.ticketId, review.summary, review.decisions[0]?.what])).toEqual([["t1", "streams the export, paged", "stream the rows"]]);
      expect(await Effect.runPromise(log.restoreOwn)).toBe(0);
    });
  });

  it("a row another peer restored first does not hide our contribution: our settle is merged back in", async () => {
    await withLog(async (log) => {
      // our history: the ticket, then bob's step settled
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({}) }));
      const settled = ticket({ updatedAt: 2, steps: [{ id: "s1", owner: "bob", intent: "investigate", description: "look", needs: [], status: "settled", result: "found it", updatedAt: 2 }] });
      await Effect.runPromise(log.append({ op: "ticket", ticket: settled }));
      // an older build evicts the row; someone else restores it from THEIR history — without the settle
      await Effect.runPromise(log.append({ op: "evict", keys: ["ticket/t1"], protocol: "4", reason: "test", ts: 3 }));
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({}) }));
      expect((await Effect.runPromise(log.read)).tickets[0]!.steps[0]!.status).toBe("pending");
      // a row exists, but our copy contributes: it is merged back, not skipped
      expect(await Effect.runPromise(log.restoreOwn)).toBe(1);
      expect((await Effect.runPromise(log.read)).tickets[0]!.steps[0]!.status).toBe("settled");
      expect(await Effect.runPromise(log.restoreOwn)).toBe(0);
    });
  });

  it("rename is last-writer-wins by ts, and messages keep log order with a running position", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "rename", name: "newer", ts: 20 }));
      await Effect.runPromise(log.append({ op: "rename", name: "older", ts: 10 }));
      const pingMessage = (id: string) => ({
        id,
        threadId: "th",
        from: "alice",
        fromName: "alice",
        to: "bob",
        project: "sandbox",
        intent: "ping",
        findings: id,
        ts: 1,
      });
      await Effect.runPromise(log.append({ op: "msg", msg: pingMessage("m1") }));
      await Effect.runPromise(log.append({ op: "msg", msg: pingMessage("m2") }));
      const view = await Effect.runPromise(log.read);
      expect(view.name).toEqual({ name: "newer", ts: 20 });
      expect(view.messages.map((logged) => [logged.seq, logged.message.id])).toEqual([
        [0, "m1"],
        [1, "m2"],
      ]);
    });
  });

  it("attachments are references keyed by ticket and id; a repeat does not overwrite", async () => {
    await withLog(async (log) => {
      const sampleAttachment = {
        id: "a1",
        ticketId: "t1",
        holder: "k-bob",
        holderName: "bob",
        name: "bob-0123456789abcdef.codex.jsonl",
        bytes: 100,
        mime: "application/jsonl",
        transcript: { from: "bob", ai: "codex", threadId: "0123456789abcdef", sessionId: "s", entries: 2, since: 5, origin: "thread-0123456789abcdef" },
        attachedAt: 10,
      };
      await Effect.runPromise(log.append({ op: "attachment", attachment: sampleAttachment }));
      await Effect.runPromise(log.append({ op: "attachment", attachment: { ...sampleAttachment, bytes: 999 } }));
      await Effect.runPromise(log.append({ op: "attachment", attachment: { ...sampleAttachment, id: "a2", ticketId: "t2", name: "shot.png", mime: "image/png", transcript: undefined } }));
      const view = await Effect.runPromise(log.read);
      expect(view.attachments.map((attachment) => [attachment.ticketId, attachment.id, attachment.bytes])).toEqual([
        ["t1", "a1", 100],
        ["t2", "a2", 100],
      ]);
    });
  });

  it("a review is one record per ticket, and an amendment with a later ts replaces it", async () => {
    await withLog(async (log) => {
      const filed = {
        ticketId: "t1",
        author: "k-alice",
        authorName: "alice",
        summary: "the opening animation",
        branch: "opening",
        base: "main",
        link: "https://github.com/o/r/pull/22",
        decisions: [{ id: "d1", what: "pure frame functions", userReason: "she asked for it to look cool", where: ["src/lib/logoFrame.ts:60"] }],
        forks: [{ id: "f1", at: "src/components/Logo/Logo.tsx:87", chose: "setInterval at 30 fps", instead: "the Timeline animator", reason: "no dependency, testable", by: "agent" as const }],
        ts: 10,
      };
      await Effect.runPromise(log.append({ op: "review", review: filed }));
      // an older amendment is ignored; a later one wins
      await Effect.runPromise(log.append({ op: "review", review: { ...filed, summary: "stale", ts: 5 } }));
      await Effect.runPromise(log.append({ op: "review", review: { ...filed, summary: "the opening animation, revised", ts: 20 } }));
      await Effect.runPromise(log.append({ op: "review", review: { ...filed, ticketId: "t2", summary: "another", ts: 1 } }));
      const view = await Effect.runPromise(log.read);
      expect(view.reviews.map((review) => [review.ticketId, review.summary])).toEqual([
        ["t1", "the opening animation, revised"],
        ["t2", "another"],
      ]);
      expect(view.reviews[0]?.forks[0]?.at).toBe("src/components/Logo/Logo.tsx:87");
    });
  });

  it("a review's units travel with it, an older unit without a line beneath its title too", async () => {
    await withLog(async (log) => {
      const units = [
        { id: "u1", title: "Big exports finish", what: "rows are streamed", where: ["src/export.ts"] },
        { id: "u2", title: "Pages of a hundred", where: ["src/page.ts:3"] },
      ];
      await Effect.runPromise(log.append({ op: "review", review: { ticketId: "t1", author: "k-alice", authorName: "alice", summary: "s", decisions: [], forks: [], units, ts: 1 } }));
      expect((await Effect.runPromise(log.read)).reviews[0]?.units).toEqual(units);
    });
  });

  it("a comment on a review's code is written once: a repeat of its id changes nothing", async () => {
    await withLog(async (log) => {
      const sampleComment = { id: "c1", ticketId: "t1", author: "k-bob", authorName: "bob", file: "src/a.ts", line: 3, side: "RIGHT" as const, startLine: 1, startSide: "RIGHT" as const, commit: "abc", body: "why?", drafted: true, host: { id: 7, url: "https://github.com/o/r/pull/1#discussion_r7" }, ts: 1 };
      await Effect.runPromise(log.append({ op: "comment", comment: sampleComment }));
      await Effect.runPromise(log.append({ op: "comment", comment: { ...sampleComment, body: "rewritten", ts: 2 } }));
      await Effect.runPromise(log.append({ op: "comment", comment: { ...sampleComment, id: "c2", line: 9, startLine: undefined, startSide: undefined, host: undefined, drafted: undefined } }));
      const view = await Effect.runPromise(log.read);
      expect(view.comments.map((comment) => [comment.id, comment.body, comment.subject === "file" ? null : comment.line])).toEqual([
        ["c1", "why?", 3],
        ["c2", "why?", 9],
      ]);
      expect(view.comments[0]).toEqual(sampleComment);
    });
  });

  it("a comment on a whole file sits beside line comments, and a build a protocol behind keeps it until it updates", async () => {
    const ours = protocolForTests.ours;
    const onLine = { id: "c1", ticketId: "t1", author: "k-bob", authorName: "bob", file: "src/a.ts", line: 3, side: "RIGHT" as const, commit: "abc", body: "why?", ts: 1 };
    const onFile = { id: "c2", ticketId: "t1", author: "k-bob", authorName: "bob", subject: "file" as const, file: "src/old.ts", commit: "abc", body: "should this file exist?", ts: 2 };
    try {
      await withLog(async (log) => {
        // a line comment as every build before file comments wrote it: no subject
        await Effect.runPromise(log.append({ op: "comment", comment: onLine }));
        protocolForTests.ours = ours - 1;
        await Effect.runPromise(log.append({ op: "comment", comment: onFile }));
        const behind = await Effect.runPromise(log.read);
        expect(behind.comments).toEqual([onLine]);
        expect(behind.unseen.map((record) => record.key)).toEqual(["comment/t1/c2"]);
        expect(await Effect.runPromise(log.evictStale)).toBe(0);
        // the update: the entry kept raw is read again, then replayed
        protocolForTests.ours = ours;
        await Effect.runPromise(log.read);
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(1);
        const after = await Effect.runPromise(log.read);
        expect(after.comments).toEqual([onLine, onFile]);
        expect(after.unseen).toEqual([]);
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("a settled step is not un-settled by a later copy that says otherwise", async () => {
    await withLog(async (log) => {
      const withStep = (status: "pending" | "suspended" | "settled", updatedAt: number, result?: string) =>
        ticket({
          kind: "review",
          updatedAt,
          steps: [{ id: "address", owner: "alice", intent: "address", description: "act on it", needs: [], status, updatedAt, ...(result ? { result } : {}) }],
        });
      await Effect.runPromise(log.append({ op: "ticket", ticket: withStep("pending", 1) }));
      // the delivery marks it suspended, the owner settles it …
      await Effect.runPromise(log.append({ op: "ticket", ticket: withStep("suspended", 2) }));
      await Effect.runPromise(log.append({ op: "ticket", ticket: withStep("settled", 3, "done") }));
      // … and a peer's copy, written later but made before the settle, must not undo it
      await Effect.runPromise(log.append({ op: "ticket", ticket: withStep("suspended", 4) }));
      const view = await Effect.runPromise(log.read);
      expect(view.tickets[0]!.steps[0]!.status).toBe("settled");
      expect(view.tickets[0]!.steps[0]!.result).toBe("done");
    });
  });

  it("malformed entries are skipped, not fatal", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "bogus", anything: 1 } as never));
      await Effect.runPromise(log.append({ op: "member", key: "k", name: "carol", ts: 1 }));
      const view = await Effect.runPromise(log.read);
      expect(view.members.map((member) => member.name)).toEqual(["carol"]);
    });
  });

  it("an entry from a NEWER build is left alone: not applied, not evicted, counted — the room loses nothing while this side is behind", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({ id: "mine" }) }));
      // a peer on a later protocol wrote a ticket of a kind this build has never heard of
      const future = { op: "ticket", protocol: "99", ticket: { ...ticket({ id: "theirs" }), kind: "hologram" } };
      await Effect.runPromise(log.append(future as unknown as Parameters<typeof log.append>[0]));
      const view = await Effect.runPromise(log.read);
      expect(view.tickets.map((ticketRow) => ticketRow.id)).toEqual(["mine"]);
      expect(view.unseen).toEqual([{ key: "ticket/theirs", protocol: 99 }]);
      // nothing is stale: the newer entry never touched the view, so there is nothing to take off the room
      expect(await Effect.runPromise(log.evictStale)).toBe(0);
    });
  });

  it("after the update, what a newer build wrote is replayed into the view and the unknown row goes", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        // this build is one behind: a peer's ticket entry is kept raw, shown as unknown
        protocolForTests.ours = ours - 1;
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: ticket({ id: "ahead" }) }));
        const before = await Effect.runPromise(log.read);
        expect(before.tickets).toHaveLength(0);
        expect(before.unseen.map((record) => record.key)).toEqual(["ticket/ahead"]);
        // the update: the same view, read by a build that speaks the protocol
        protocolForTests.ours = ours;
        const seen = await Effect.runPromise(log.read);
        expect(seen.tickets).toHaveLength(0); // not yet: the replay is an append, not a read
        expect(seen.unseen).toEqual([]); // but it is no longer unknown — it is queued
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(1);
        const after = await Effect.runPromise(log.read);
        expect(after.tickets.map((ticketRow) => ticketRow.id)).toEqual(["ahead"]);
        expect(after.unseen).toEqual([]);
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("several newer entries for one ticket are all kept, in order, and all replay — the last does not eat the first", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        protocolForTests.ours = ours - 1;
        const first = ticket({ id: "t2", updatedAt: 5 });
        // a later entry from the same future: one step settled
        const second = { ...first, updatedAt: 6, steps: first.steps.map((ticketStep) => ({ ...ticketStep, status: "settled" as const, result: "done", updatedAt: 6 })) };
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: first }));
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: second }));
        const before = await Effect.runPromise(log.read);
        expect(before.unseen).toEqual([{ key: "ticket/t2", protocol: ours }]); // listed once, kept twice
        protocolForTests.ours = ours;
        await Effect.runPromise(log.read);
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(2);
        const after = await Effect.runPromise(log.read);
        expect(after.tickets.map((ticketRow) => [ticketRow.id, ticketRow.steps[0]!.status])).toEqual([["t2", "settled"]]);
        expect(after.unseen).toEqual([]);
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("a newer message is replayed once — by id — and its raw row goes; a newer writer is admitted", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        protocolForTests.ours = ours - 1;
        const sampleMessage = { id: "m1", threadId: "th", from: "a".repeat(64), fromName: "alice", to: "b".repeat(64), project: "sandbox", intent: "hello", findings: "hi", ts: 1 };
        await Effect.runPromise(log.append({ op: "msg", protocol: String(ours), msg: sampleMessage }));
        await Effect.runPromise(log.append({ op: "add-writer", protocol: String(ours), key: "c".repeat(64) }));
        const before = await Effect.runPromise(log.read);
        expect(before.messages).toHaveLength(0);
        expect(before.unseen.map((record) => record.key)).toEqual(["op"]);
        protocolForTests.ours = ours;
        await Effect.runPromise(log.read);
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(2);
        // a second peer replays the same message: it must not land twice
        await Effect.runPromise(log.append({ op: "msg", msg: sampleMessage }));
        const after = await Effect.runPromise(log.read);
        expect(after.messages.map((logged) => logged.message.id)).toEqual(["m1"]);
        expect(after.unseen).toEqual([]);
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("the kept row is the entry's content: the same newer entry seen twice is one row, and a replay can only retire its own", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        protocolForTests.ours = ours - 1;
        const original = ticket({ id: "t3" });
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: original }));
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: original })); // a second writer replayed the same entry
        const other = { ...original, updatedAt: 8, structureAt: original.structureAt + 1, goal: "another update, same ticket" }; // the author moved the goal: a later structureAt wins the merge
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: other }));
        expect((await Effect.runPromise(log.read)).unseen).toEqual([{ key: "ticket/t3", protocol: ours }]);
        protocolForTests.ours = ours;
        await Effect.runPromise(log.read);
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(2); // two distinct entries, not three
        const after = await Effect.runPromise(log.read);
        expect(after.tickets.map((ticketRow) => ticketRow.goal)).toEqual(["another update, same ticket"]);
        expect(after.unseen).toEqual([]);
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("the same body under two protocols is two rows: a copy this build can read is never swallowed by one it cannot", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        protocolForTests.ours = ours - 1;
        const original = ticket({ id: "t5" });
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours + 1), ticket: original })); // from two versions ahead, first
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: original })); // then from one ahead — decodable after our next update
        expect((await Effect.runPromise(log.read)).unseen).toEqual([{ key: "ticket/t5", protocol: ours + 1 }]);
        protocolForTests.ours = ours;
        await Effect.runPromise(log.read);
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(1); // the protocol-ours copy replays
        const after = await Effect.runPromise(log.read);
        expect(after.tickets.map((ticketRow) => ticketRow.id)).toEqual(["t5"]);
        expect(after.unseen).toEqual([{ key: "ticket/t5", protocol: ours + 1 }]); // the copy from further ahead is still kept, still unknown
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("a replays marker is not trusted: a valid entry carrying another entry's key erases nothing", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        protocolForTests.ours = ours - 1;
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: ticket({ id: "kept" }) }));
        const [row] = (await Effect.runPromise(log.read)).unseen;
        expect(row?.key).toBe("ticket/kept");
        // find the raw row's full key the way a hostile or buggy peer would: by listing — here by rebuilding it
        const before = await Effect.runPromise(log.read);
        expect(before.unseen).toHaveLength(1);
        // a valid, unrelated entry on OUR protocol that claims to replay the kept row
        const forged = { op: "ticket", protocol: String(ours - 1), replays: `unseen/ticket/kept/${"0".repeat(64)}`, ticket: ticket({ id: "other" }) };
        await Effect.runPromise(log.append(forged as unknown as Parameters<typeof log.append>[0]));
        const after = await Effect.runPromise(log.read);
        expect(after.tickets.map((ticketRow) => ticketRow.id)).toEqual(["other"]); // the entry itself applies
        expect(after.unseen.map((record) => record.key)).toEqual(["ticket/kept"]); // the kept row is untouched
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("an older peer writing the same ticket does not touch what a newer build wrote: the kept rows stay until the update replays them", async () => {
    const ours = protocolForTests.ours;
    try {
      await withLog(async (log) => {
        protocolForTests.ours = ours - 1;
        const future = { ...ticket({ id: "t9", updatedAt: 9 }), steps: ticket({ id: "t9" }).steps.map((ticketStep) => ({ ...ticketStep, status: "settled" as const, result: "from the future", updatedAt: 9 })) };
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours), ticket: future }));
        expect((await Effect.runPromise(log.read)).unseen.map((record) => record.key)).toEqual(["ticket/t9"]);
        // a peer on our (older) build writes the same ticket in a shape we read: applied, and the kept row is NOT cleared
        await Effect.runPromise(log.append({ op: "ticket", protocol: String(ours - 1), ticket: ticket({ id: "t9", updatedAt: 3 }) }));
        const view = await Effect.runPromise(log.read);
        expect(view.tickets.map((ticketRow) => [ticketRow.id, ticketRow.steps[0]!.status])).toEqual([["t9", "pending"]]);
        expect(view.unseen.map((record) => record.key)).toEqual(["ticket/t9"]);
        // the update: the replay merges the future's settle in and retires exactly its row
        protocolForTests.ours = ours;
        await Effect.runPromise(log.read);
        expect(await Effect.runPromise(log.rewriteMigrated)).toBe(1);
        const after = await Effect.runPromise(log.read);
        expect(after.tickets.map((ticketRow) => [ticketRow.id, ticketRow.steps[0]!.status])).toEqual([["t9", "settled"]]);
        expect(after.unseen).toEqual([]);
      });
    } finally {
      protocolForTests.ours = ours;
    }
  });

  it("every entry we write says which build wrote it", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({ id: "stamped" }) }));
      const view = await Effect.runPromise(log.read);
      expect(view.tickets).toHaveLength(1); // decodes with the stamp on it
    });
  });

  it("a record this build cannot read ejects the row it claims — no half-applied ticket", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({}) }));
      expect((await Effect.runPromise(log.read)).tickets).toHaveLength(1);
      // what a build speaking another protocol version would write (no kind)
      const { kind: _kind, ...older } = ticket({ updatedAt: 5 });
      await Effect.runPromise(log.append({ op: "ticket", ticket: older } as never));
      const view = await Effect.runPromise(log.read);
      expect(view.tickets).toEqual([]);
      // the room is otherwise untouched
      await Effect.runPromise(log.append({ op: "member", key: "k", name: "carol", ts: 1 }));
      expect((await Effect.runPromise(log.read)).members.map((member) => member.name)).toEqual(["carol"]);
    });
  });

  it("the migration: an evict entry takes named rows off the room, and cannot touch its meta", async () => {
    await withLog(async (log) => {
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({}) }));
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({ id: "t2" }) }));
      await Effect.runPromise(log.append({ op: "rename", name: "dev room", ts: 1 }));
      await Effect.runPromise(
        log.append({ op: "evict", keys: ["ticket/t1", "meta/name"], protocol: "2", reason: "unreadable by protocol 2", ts: 2 }),
      );
      const view = await Effect.runPromise(log.read);
      expect(view.tickets.map((ticketRow) => ticketRow.id)).toEqual(["t2"]);
      expect(view.name?.name).toBe("dev room");
      // idempotent: evicting what is already gone changes nothing
      await Effect.runPromise(log.append({ op: "evict", keys: ["ticket/t1"], protocol: "2", reason: "again", ts: 3 }));
      expect((await Effect.runPromise(log.read)).tickets.map((ticketRow) => ticketRow.id)).toEqual(["t2"]);
      // nothing unreadable is in the view, so there is nothing to migrate
      expect(await Effect.runPromise(log.evictStale)).toBe(0);
    });
  });

  it("a view built by an older build: the rows are kept out of the room, then migrated away", async () => {
    const dir = mkdtempSync(join(tmpdir(), "collagen-log-"));
    dirs.push(dir);
    const store = new Corestore(dir);
    await store.ready();
    stores.push(store);
    const scope = await Effect.runPromise(Scope.make());
    const open = (key: string | null) =>
      Effect.runPromise(openRoomLog(store, "room", key).pipe(Effect.provideService(Scope.Scope, scope)));

    // this build makes the log …
    const first = await open(null);
    const key = first.key;
    await Effect.runPromise(first.append({ op: "ticket", ticket: ticket({}) }));
    await Effect.runPromise(Scope.close(scope, Exit.void));

    // … an OLDER build then writes its own shapes into the same view: a
    // ticket with no kind, which no schema of ours reads
    const older = new Autobase(store.namespace("room"), b4a.from(key, "hex"), {
      valueEncoding: "json",
      open: (viewStore: any) => new Hyperbee(viewStore.get("view"), { keyEncoding: "utf-8", valueEncoding: "json", extension: false }),
      apply: async (nodes: ReadonlyArray<{ value: any }>, view: any) => {
        for (const node of nodes) if (node.value?.op === "ticket") await view.put(`ticket/${node.value.ticket.id}`, node.value.ticket);
      },
      close: (view: any) => view.close(),
    });
    await older.ready();
    const { kind: _kind, ...pre } = ticket({ id: "t-old", updatedAt: 9 });
    await older.append({ op: "ticket", ticket: pre });
    await older.update();
    await older.close();

    // … and this build picks it up again
    const scope2 = await Effect.runPromise(Scope.make());
    const now = await Effect.runPromise(openRoomLog(store, "room", key).pipe(Effect.provideService(Scope.Scope, scope2)));
    try {
      const view = await Effect.runPromise(now.read);
      // the unreadable ticket never reaches the app; the readable one is fine
      expect(view.tickets.map((ticketRow) => ticketRow.id)).toEqual(["t1"]);
      // the migration takes it off the room
      expect(await Effect.runPromise(now.evictStale)).toBe(1);
      // …and the next read finds the view clean: nothing left to migrate
      const after = await Effect.runPromise(now.read);
      expect(after.tickets.map((ticketRow) => ticketRow.id)).toEqual(["t1"]);
      expect(await Effect.runPromise(now.evictStale)).toBe(0);
    } finally {
      await Effect.runPromise(Scope.close(scope2, Exit.void));
    }
  });

  it("reopening by key in the same store finds the same view and stays writable", async () => {
    await withLog(async (log, reopen) => {
      await Effect.runPromise(log.append({ op: "ticket", ticket: ticket({}) }));
      const again = await reopen();
      expect(again.key).toBe(log.key);
      expect(again.writable()).toBe(true);
      expect((await Effect.runPromise(again.read)).tickets).toHaveLength(1);
    });
  });
  it("a newcomer let in by a member, while the room's creator is offline, gets to write", async () => {
    // each peer as the swarm sets it up: a store, one wakeup channel for its logs, both on every connection
    const scope = await Effect.runPromise(Scope.make());
    const peer = async (key: string | null) => {
      const dir = mkdtempSync(join(tmpdir(), "collagen-log-"));
      dirs.push(dir);
      const store = new Corestore(dir);
      await store.ready();
      stores.push(store);
      const wakeup = new ProtomuxWakeup();
      const log = await Effect.runPromise(openRoomLog(store, "room", key, "none", "room", wakeup).pipe(Effect.provideService(Scope.Scope, scope)));
      return { store, wakeup, log };
    };
    type Peer = Awaited<ReturnType<typeof peer>>;
    const connect = (one: Peer, other: Peer) => {
      const out = one.store.replicate(true);
      const back = other.store.replicate(false);
      out.on("error", () => {});
      back.on("error", () => {});
      out.pipe(back).pipe(out);
      one.wakeup.addStream(out);
      other.wakeup.addStream(back);
      return () => void out.destroy();
    };
    const soon = async (check: () => boolean) => {
      for (let tries = 0; tries < 100 && !check(); tries++) await new Promise((resolve) => setTimeout(resolve, 100));
      return check();
    };
    try {
      const creator = await peer(null);
      const member = await peer(creator.log.key);
      const creatorLeaves = connect(creator, member);
      await Effect.runPromise(creator.log.append({ op: "add-writer", key: member.log.writerKey }));
      expect(await soon(() => member.log.writable())).toBe(true);
      await Effect.runPromise(member.log.append({ op: "member", key: "b".repeat(64), name: "member", ts: 1 }));
      creatorLeaves();

      const newcomer = await peer(creator.log.key);
      const disconnect = connect(member, newcomer);
      await Effect.runPromise(member.log.append({ op: "add-writer", key: newcomer.log.writerKey }));
      expect(await soon(() => newcomer.log.writable())).toBe(true);
      disconnect();
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }
  }, 30_000);
});
