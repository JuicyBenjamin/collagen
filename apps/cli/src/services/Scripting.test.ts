import { describe, expect, it } from "vitest";
import { Effect, Layer, Option, PubSub, Stream, SubscriptionRef } from "effect";
import { deriveThreadId, NotWritable, type DriveAction, type LocalState, type Member, type Peer, type RoomMessage, type Ticket, type Attachment, type ReviewContext, type Unseen, type ReviewComment, type Acl, EMPTY_ACL, type NoteTurn, type SteeringNote, type Conversation } from "@collagen/p2p";
import { Inbox } from "./Inbox";
import { StateStore } from "./StateStore";
import { Rooms, type RoomHandle } from "./Rooms";
import { Scripting } from "./Scripting";

const here = { protocol: "2", aiStatus: "ok" as const, away: false };
const peers: Peer[] = [
  { key: "k-bob", name: "bob", ai: "claude-code", projects: [{ name: "sandbox", path: "/x" }], ...here },
  { key: "k-carol", name: "carol", ai: "codex", projects: [{ name: "sandbox", path: "/y" }], ...here },
  { key: "k-dave", name: "dave", ai: null, projects: [], ...here },
];

type Sent = { peerKey: string; intent: string; findings: string; agent?: string; conversation?: Conversation };
const roomsStub = (sent: Array<Sent>) =>
  Layer.effect(
    Rooms,
    Effect.gen(function* () {
      const roster = yield* SubscriptionRef.make<ReadonlyArray<Peer>>(peers);
      const inbound = yield* PubSub.unbounded<RoomMessage>();
      const sendTo = (
        peerKey: string,
        payload: { project: string; intent: string; findings: string; agent?: string; conversation?: Conversation },
      ) =>
        peerKey === "k-dave"
          ? Effect.fail(new NotWritable({ roomId: "testroom" }))
          : Effect.sync(() => {
              sent.push({ peerKey, intent: payload.intent, findings: payload.findings, ...(payload.agent ? { agent: payload.agent } : {}), ...(payload.conversation ? { conversation: payload.conversation } : {}) });
              const message: RoomMessage = {
                id: `m-${sent.length}`,
                threadId: deriveThreadId("me", peerKey, payload.project),
                from: "me",
                fromName: "tester",
                to: peerKey,
                project: payload.project,
                intent: payload.intent,
                findings: payload.findings,
                ts: 1,
              };
              return message;
            });
      const tickets = yield* SubscriptionRef.make<ReadonlyMap<string, Ticket>>(new Map());
      const meta = yield* SubscriptionRef.make({ name: "test room", ts: 0 });
      const drives = yield* PubSub.unbounded<{ from: string; action: DriveAction }>();
      const trace = yield* SubscriptionRef.make<ReadonlyArray<RoomMessage>>([]);
      const attachments = yield* SubscriptionRef.make<ReadonlyArray<Attachment>>([]);
      const reviews = yield* SubscriptionRef.make<ReadonlyArray<ReviewContext>>([]);
      const comments = yield* SubscriptionRef.make<ReadonlyArray<ReviewComment>>([]);
      const members = yield* SubscriptionRef.make<ReadonlyArray<Member>>([]);
      const logKey = yield* SubscriptionRef.make<string | null>("log");
      const writable = yield* SubscriptionRef.make(true);
      const room = {
        roster,
        members,
        meta,
        trace,
        logKey,
        encryptionKey: yield* SubscriptionRef.make<string | null>(null),
        refusal: yield* SubscriptionRef.make<string | null>(null),
        createInvite: () => Effect.succeed("devnet-testroom.invite"),
        useInvite: () => Effect.succeed("in" as const),
        writable,
        connection: Effect.succeed({ logOpen: true, invited: false, onTopic: 0, strangers: [], admitFailed: [], swarm: { open: 0, connecting: 0, firewalled: null, otherProtocol: new Map() }, peers: { found: 0, open: 0, connecting: 0, failed: 0, why: null } }),
        rename: (_name: string) => Effect.void,
        drives: Stream.fromPubSub(drives),
        sendDrive: (_key: string, _action: DriveAction) => Effect.succeed(undefined),
        transcriptRequests: Stream.empty,
        transcripts: Stream.empty,
        requestTranscripts: () => Effect.succeed(0),
        sendTranscript: () => Effect.succeed(undefined),
        attachments,
        attach: () => Effect.succeed(undefined),
        comments,
        comment: () => Effect.succeed(undefined),
        awaiting: yield* SubscriptionRef.make<{ readonly room: string } | null>(null),
        acl: yield* SubscriptionRef.make<Acl>(EMPTY_ACL),
        setRole: () => Effect.die("not in this test"),
        removeRole: () => Effect.die("not in this test"),
        grant: () => Effect.die("not in this test"),
        admit: () => Effect.die("not in this test"),
        decline: () => Effect.die("not in this test"),
        remove: () => Effect.die("not in this test"),
        notes: yield* SubscriptionRef.make<ReadonlyArray<SteeringNote>>([]),
        noteTurns: yield* SubscriptionRef.make<ReadonlyArray<NoteTurn>>([]),
        note: () => Effect.succeed(undefined),
        noteTurn: () => Effect.succeed(undefined),
        fetchRequests: Stream.empty,
        fetchAttachment: () => Effect.succeed(undefined),
        attachmentsIn: Stream.empty,
        sendAttachment: () => Effect.succeed(undefined),
        canvasIn: Stream.empty,
        sendCanvas: () => Effect.succeed(undefined),
        tickets,
        shareTicket: (ticket: Ticket) => Effect.succeed(ticket),
        reviews,
        unseen: yield* SubscriptionRef.make<ReadonlyArray<Unseen>>([]),
        shareReview: () => Effect.succeed(undefined),
        messages: Stream.fromPubSub(inbound).pipe(Stream.map((message) => ({ seq: 0, message }))),
        sendTo,
        updateProfile: Effect.void,
        carryDevices: () => Effect.void,
        letInAtDoor: () => Effect.void,
      };
      const handle: RoomHandle = { id: "testroom", room };
      const handles = yield* SubscriptionRef.make<ReadonlyArray<RoomHandle>>([handle]);
      const focused = yield* SubscriptionRef.make("testroom");
      return {
        handles,
        focused,
        current: Effect.succeed(handle),
        setFocus: (_id: string) => Effect.succeed(true),
        join: (_entry: { id: string; name: string; nameTs?: number }, _focus: boolean) => Effect.succeed(handle),
        leave: (_id: string) => Effect.succeed("left" as const),
        summaries: Effect.succeed([]),
        summaryChanges: Stream.empty,
        watch: <A,>(select: (h: RoomHandle) => Stream.Stream<A>) => select(handle),
        connectionOf: () => Effect.succeed(null),
      };
    }),
  );

/** StateStore backed by a plain SubscriptionRef — no filesystem. */
const stateStoreStub = Layer.effect(
  StateStore,
  Effect.gen(function* () {
    const state = yield* SubscriptionRef.make<LocalState>({ preferredAi: null, rooms: {} });
    return {
      state,
      update: (change: (s: LocalState) => LocalState) => SubscriptionRef.update(state, change).pipe(Effect.asVoid),
      get: SubscriptionRef.get(state),
    };
  }),
);

const make = () => {
  const sent: Array<Sent> = [];
  const layer = Scripting.layer.pipe(
    Layer.provideMerge(Layer.mergeAll(roomsStub(sent), Inbox.layer)),
    Layer.provideMerge(stateStoreStub),
  );
  return { sent, layer };
};

const run = <A>(layer: Layer.Layer<Scripting | Inbox>, body: Effect.Effect<A, unknown, unknown>) =>
  Effect.runPromise(body.pipe(Effect.provide(layer as Layer.Layer<never>)) as Effect.Effect<A>);

describe("Scripting", () => {
  it("describe renders the language card with mounted collagen tools", async () => {
    const { layer } = make();
    const card = await run(
      layer,
      Effect.gen(function* () {
        const scripting = yield* Scripting;
        return scripting.describe();
      }),
    );
    expect(card).toContain("collagen.listRoom");
    expect(card).toContain("collagen.sendToPeer");
    expect(card).toContain("collagen.getMessages");
  });

  it("executes a fan-out plan: list room, message every sandbox peer, bounded", async () => {
    const { layer, sent } = make();
    const result = await run(
      layer,
      Effect.gen(function* () {
        const scripting = yield* Scripting;
        return yield* Effect.promise(() =>
          scripting.execute(`
            const room = await collagen.listRoom();
            const targets = room.peers.filter(p => p.projects.indexOf("sandbox") !== -1);
            const outcomes = await Promise.all(
              targets.slice(0, 5).map(p => collagen.sendToPeer({
                peer: p.name,
                project: "sandbox",
                intent: "ask-review",
                findings: "please look at average()",
              })));
            return { asked: outcomes.length };
          `),
        );
      }),
    );
    expect(result.status).toBe("ok");
    expect((result as { output: { asked: number } }).output).toEqual({ asked: 2 });
    expect(sent.map((delivery) => delivery.peerKey).sort()).toEqual(["k-bob", "k-carol"]);
  });

  it("a script's sends name the agent that ran it, as its tool calls do", async () => {
    const { layer, sent } = make();
    await run(
      layer,
      Effect.gen(function* () {
        const scripting = yield* Scripting;
        yield* Effect.promise(() => scripting.execute(`return await collagen.sendToPeer({ peer: "bob", project: "sandbox", intent: "ping", findings: "hi" });`, undefined, { agent: "Codex", conversation: { ai: "codex", id: "th-1" } }));
        yield* Effect.promise(() => scripting.execute(`return await collagen.sendToPeer({ peer: "bob", project: "sandbox", intent: "ping", findings: "hi" });`));
      }),
    );
    expect(sent.map((message) => message.agent)).toEqual(["Codex", undefined]);
    expect(sent.map((message) => message.conversation)).toEqual([{ ai: "codex", id: "th-1" }, undefined]);
  });

  it("rejects unbounded loops at validation, before anything runs", async () => {
    const { layer, sent } = make();
    const result = await run(
      layer,
      Effect.gen(function* () {
        const scripting = yield* Scripting;
        return yield* Effect.promise(() =>
          scripting.execute(`
            while (true) { await collagen.listRoom(); }
          `),
        );
      }),
    );
    expect(result.status).toBe("invalid");
    expect(sent).toHaveLength(0);
  });

  it("surfaces peer errors as data, not exceptions", async () => {
    const { layer } = make();
    const result = await run(
      layer,
      Effect.gen(function* () {
        const scripting = yield* Scripting;
        return yield* Effect.promise(() =>
          scripting.execute(`
            const r = await collagen.sendToPeer({ peer: "dave", project: "sandbox", intent: "ping", findings: "hi" });
            return r;
          `),
        );
      }),
    );
    expect(result.status).toBe("ok");
    expect((result as { output: { delivered: boolean } }).output.delivered).toBe(false);
  });
});
