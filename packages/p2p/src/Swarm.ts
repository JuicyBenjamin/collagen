import { Context, Duration, Effect, Layer, Schedule, Schema } from "effect";
import Hyperswarm from "hyperswarm";
import DHT from "hyperdht";
import Corestore from "corestore";
import ProtomuxWakeup from "protomux-wakeup";
import Protomux from "protomux";
import c from "compact-encoding";
import b4a from "b4a";
import { EnvelopeFromJson, PROTOCOL_VERSION, type Bootstrap, type Frame } from "./schema";
import { PeerNotConnected } from "./errors";
import type { Identity } from "./types";

export class SwarmConfig extends Context.Service<SwarmConfig, {
  readonly identity: Identity;
  readonly bootstrap?: Bootstrap;
  /** Directory for this identity's Corestore (the rooms' logs). */
  readonly storage: string;
}>()("p2p/SwarmConfig") {}

/** Minimal structural view of a hyperswarm connection (the lib ships no types). */
interface SwarmConnection {
  on(event: "error", cb: (err: Error) => void): SwarmConnection;
  on(event: "close", cb: () => void): SwarmConnection;
  destroy(error?: Error): void;
  readonly remotePublicKey: Buffer;
  readonly isInitiator: boolean;
  readonly rawBytesRead: number;
  readonly rawBytesWritten: number;
  readonly rawStream?: { remoteHost?: string; remotePort?: number };
}

interface PeerInfo {
  readonly publicKey: Buffer;
  readonly topics: ReadonlyArray<Buffer>;
  readonly attempts: number;
  readonly proven: boolean;
  readonly banned: boolean;
}

/** What a room plugs into the swarm for its topic. All callbacks are
 *  effects run by the swarm; a room never touches connections. */
export interface TopicHooks {
  /** A frame addressed to this topic arrived from `key`. */
  readonly onFrame: (key: string, frame: Frame) => Effect.Effect<void>;
  /** `key` was discovered on this topic and is connected: introduce
   *  ourselves (idempotent — called again on every discovery sweep). */
  readonly greet: (key: string) => Effect.Effect<void>;
  /** `key`'s connection is gone (or the swarm was recreated). */
  readonly onPeerGone: (key: string) => Effect.Effect<void>;
}

/** The one thing read out of a frame we cannot otherwise read: which protocol
 *  version wrote it. A greet always carries it, so a peer on another version
 *  is told to update instead of just never appearing. Kept deliberately dumb
 *  — no schema, no shapes, nothing to maintain across versions. */
export const protocolOf = (json: string): string | null => {
  try {
    const decoded = JSON.parse(json) as { frame?: { profile?: { protocol?: unknown } } };
    const protocol = decoded.frame?.profile?.protocol;
    return typeof protocol === "string" ? protocol : null;
  } catch {
    return null;
  }
};

const decodeEnvelope = Schema.decodeUnknownEffect(EnvelopeFromJson);
const encodeEnvelope = Schema.encodeEffect(EnvelopeFromJson);

/**
 * One Hyperswarm per identity — ONE DHT node per keypair, however many rooms.
 * Rooms are topics on it; a peer you share several rooms with is one
 * connection carrying frames for each. (Two DHT nodes announcing the same
 * key made the relayed handshakes land on the wrong node and connections
 * time out — see the 2026-09-07 entry in the docs' status page.)
 *
 * dht-rpc is pinned to 6.28.0, and hyperdht to 6.37.0 so it cannot pull in
 * its own newer dht-rpc (package.json). With dht-rpc 6.29.0 and later, peers
 * on one LAN mostly fail to connect to each other: in a bisect on 2026-12-11
 * against the office network, a new peer on 6.29+ reached none of its LAN
 * peers in six runs, and on 6.28.0 reached them within a second every time.
 * Check two machines on one LAN before lifting the pin.
 */
/** How the swarm stands now — what a person or an AI asking why a room is
 *  quiet needs (cli room-connection): its connections, whether this machine
 *  is reachable directly, and the peers whose build speaks another protocol. */
export interface SwarmHealth {
  readonly open: number;
  readonly connecting: number;
  /** null until the DHT has looked */
  readonly firewalled: boolean | null;
  /** peers whose frames name another protocol, by key: the one they speak */
  readonly otherProtocol: ReadonlyMap<string, string>;
}

/** The peers found on one topic (a room's), and how reaching them goes:
 *  what tells "nobody is online" from "they are, and cannot be reached". */
export interface TopicPeers {
  /** peers the DHT found on the topic */
  readonly found: number;
  /** of those, connected now */
  readonly open: number;
  /** of those, with an attempt in flight */
  readonly connecting: number;
  /** attempts that closed without opening since each peer's last connection */
  readonly failed: number;
  /** why the last attempt failed: the error's code, else its message */
  readonly why: string | null;
}

export class Swarm extends Context.Service<Swarm>()("p2p/Swarm", {
  make: Effect.gen(function* () {
    const config = yield* SwarmConfig;
    const services = yield* Effect.context<never>();
    const runFork = Effect.runForkWith(services);

    /** Per connected peer: how to send one envelope (a Protomux message). */
    const connByKey = new Map<string, { send: (json: string) => void }>();
    const store = new Corestore(config.storage);
    yield* Effect.acquireRelease(
      Effect.promise(() => store.ready() as Promise<void>),
      () => Effect.promise(() => store.close() as Promise<void>).pipe(Effect.ignore),
    );
    // How a room's log tells a peer which writers have written: one channel
    // for every log, on every connection. Without it a peer hears only of
    // the writers its signed copy of the log names — so a newcomer let in
    // while the room's creator is offline never learns the member who let
    // them in wrote anything, and waits to be admitted forever.
    const wakeup = new ProtomuxWakeup();
    yield* Effect.addFinalizer(() => Effect.sync(() => void wakeup.destroy()));
    const hooksByTopic = new Map<string, TopicHooks>();
    /** the topics we announce and look up (rooms); the rest are only listened on */
    const announced = new Set<string>();
    /** peers whose build is the odd one out, and the protocol it speaks (said once) */
    const mismatched = new Map<string, string>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const discoveries = new Map<string, any>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let swarm: any = null;
    /** per peer, why the last attempt to reach them failed; cleared when one opens */
    const lastFailure = new Map<string, string>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const watched = new WeakSet<any>();
    /** Hyperswarm keeps an attempt's error to itself: hear it on every
     *  attempt, so a room can say why its peers are not reached. */
    const watchAttempts = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const attempt of swarm._allConnections as Iterable<any>) {
        if (watched.has(attempt)) continue;
        watched.add(attempt);
        const key = b4a.toString(attempt.remotePublicKey, "hex");
        attempt.on("error", (error: Error & { code?: string }) => {
          if (!(swarm.connections as Set<unknown>).has(attempt)) lastFailure.set(key, error.code ?? error.message);
        });
      }
    };

    const forEachHook = (run: (topicHex: string, hooks: TopicHooks) => Effect.Effect<void>) =>
      Effect.forEach([...hooksByTopic.entries()], ([topicHex, hooks]) => run(topicHex, hooks), { discard: true });

    /** Rooms the peer was discovered on that we are in → greet there. The
     *  hooks make greeting idempotent, so this can run on every sweep. */
    const greetKnownTopics = (key: string) =>
      Effect.suspend(() => {
        if (!connByKey.has(key)) return Effect.void;
        const info = (swarm.peers as Map<string, PeerInfo>).get(key);
        if (!info) return Effect.void;
        return Effect.forEach(
          info.topics,
          (topic) => {
            const hooks = hooksByTopic.get(b4a.toString(topic, "hex"));
            return hooks ? hooks.greet(key) : Effect.void;
          },
          { discard: true },
        );
      });

    const onData = (key: string, json: string) =>
      decodeEnvelope(json).pipe(
        Effect.flatMap(({ topic, frame }) => {
          const hooks = hooksByTopic.get(topic);
          return hooks ? hooks.onFrame(key, frame) : Effect.logDebug(`frame for a room we're not in (${topic.slice(0, 8)}) from ${key.slice(0, 8)}`);
        }),
        Effect.catchTag("SchemaError", (error) =>
          // A frame we cannot read is dropped — one protocol version at a
          // time, no shims. But it must not look like a peer that simply
          // never showed up: if it names a version, say so, once per peer.
          Effect.suspend(() => {
            const theirs = protocolOf(json);
            if (theirs === null || theirs === PROTOCOL_VERSION || mismatched.has(key)) {
              return Effect.logWarning(`dropped invalid frame from ${key.slice(0, 8)}: ${String(error.issue).slice(0, 120)}`);
            }
            mismatched.set(key, theirs);
            return Effect.logWarning(
              `${key.slice(0, 8)} speaks collagen protocol ${theirs}, we speak ${PROTOCOL_VERSION} — nothing between you gets through until the older side updates (npm i -g @collagen/cli)`,
            );
          }),
        ),
      );

    const onConnection = (conn: SwarmConnection, info: PeerInfo) => {
      const key = b4a.toString(info.publicKey, "hex");
      const who = `${key.slice(0, 12)} ${conn.isInitiator ? "out" : "in"} ${conn.rawStream?.remoteHost ?? "?"}:${conn.rawStream?.remotePort ?? "?"}`;
      runFork(Effect.log(`swarm connection: ${who}`));
      lastFailure.delete(key);
      // One connection carries two protocols over Protomux: Corestore
      // replication (the rooms' logs) and our envelopes. Protomux.from reuses
      // the muxer Corestore attaches, so both ride the same framing.
      const mux = Protomux.from(conn);
      store.replicate(conn);
      wakeup.addStream(conn);
      const channel = mux.createChannel({ protocol: "collagen/1" });
      if (channel === null) {
        runFork(Effect.logWarning(`duplicate collagen channel on ${who} — ignoring this connection`));
        return;
      }
      const envelopes = channel.addMessage({
        encoding: c.string,
        onmessage: (json: string) => runFork(onData(key, json)),
      });
      channel.open();
      const link = { send: (json: string) => void envelopes.send(json) };
      // a new connection to a peer we already had one with: the old one is
      // as good as gone, and what we said over it never reached them on this
      // one — the rooms start over with them, or they never see us
      const replaced = connByKey.has(key);
      connByKey.set(key, link);
      let lastError: Error | null = null;
      conn.on("error", (error) => {
        lastError = error;
      });
      conn.on("close", () => {
        // the close reason answers "why didn't they connect?" after the fact
        runFork(
          Effect.log(
            `swarm connection closed: ${who} · r${conn.rawBytesRead}/w${conn.rawBytesWritten}${lastError ? ` · ${lastError.message}` : ""}`,
          ),
        );
        // A replacement connection for the same peer may already be in the
        // book (hyperswarm reconnects overlap) — only forget the peer if the
        // closing connection is still the current one.
        if (connByKey.get(key) === link) {
          connByKey.delete(key);
          runFork(forEachHook((_, hooks) => hooks.onPeerGone(key)));
        }
      });
      // Introduce ourselves in the rooms we were both found in. Nothing is
      // said about rooms the peer wasn't discovered on — an invite is a
      // secret, and a peer learns only the rooms it is already in.
      runFork(replaced ? forEachHook((_, hooks) => hooks.onPeerGone(key)).pipe(Effect.andThen(greetKnownTopics(key))) : greetKnownTopics(key));
    };

    /** Build a swarm, attach our handler, join every registered topic. Used
     *  at start and again by the self-heal. */
    const startSwarm = () => {
      // On the local dev testnet every node is on this host, so declare the
      // DHT node reachable (as hyperdht's own testnet helper does for its
      // nodes) instead of letting it probe its NAT: the probe concludes
      // "firewalled", and hyperdht's same-host connect path then fails here
      // (the client dials the LAN address directly while the server waits for
      // a holepunch that never comes). On the public DHT, detection stays on.
      const dht = config.bootstrap ? new DHT({ bootstrap: config.bootstrap, firewalled: false }) : undefined;
      const hyperswarm = new Hyperswarm({ keyPair: config.identity.keyPair, bootstrap: config.bootstrap, dht });
      hyperswarm.on("connection", onConnection);
      // peers get their topics as discovery finds them, often after the
      // connection already exists — sweep so late topics still get a greet
      hyperswarm.on("update", watchAttempts);
      hyperswarm.on("update", () => runFork(Effect.forEach([...connByKey.keys()], greetKnownTopics, { discard: true })));
      // hyperswarm then pings every connection (a dead one times out in UDX
      // within ~15 s) and looks the rooms up again
      hyperswarm.dht.on("network-change", () => runFork(Effect.log("network changed — checking every connection")));
      swarm = hyperswarm;
      runFork(
        Effect.promise(() => hyperswarm.dht.ready() as Promise<void>).pipe(
          Effect.andThen(() =>
            Effect.log(
              `dht: local ${JSON.stringify(hyperswarm.dht.localAddress())} · remote ${JSON.stringify(hyperswarm.dht.remoteAddress())} · firewalled=${String(hyperswarm.dht.firewalled)}`,
            ),
          ),
          Effect.ignore,
        ),
      );
      for (const topicHex of announced) joinTopic(topicHex);
    };

    const joinTopic = (topicHex: string) => {
      const discovery = swarm.join(b4a.from(topicHex, "hex"), { server: true, client: true });
      discoveries.set(topicHex, discovery);
      // Fire-and-forget: flushed() resolves when fully announced; not required for readiness.
      runFork(Effect.promise(() => discovery.flushed() as Promise<void>).pipe(Effect.timeout("10 seconds"), Effect.ignore));
    };

    // hyperswarm only tears down a DHT it created itself
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const destroySwarm = (hyperswarm: any) =>
      Effect.promise(async () => {
        await hyperswarm.destroy();
        if (!hyperswarm.dht.destroyed) await hyperswarm.dht.destroy();
      });

    yield* Effect.acquireRelease(Effect.sync(startSwarm), () => destroySwarm(swarm).pipe(Effect.orDie));

    // Peers that join in the same instant can miss each other: each side's
    // topic lookup can run before the other side's announce lands, and
    // hyperswarm's own re-lookup is too infrequent to recover quickly.
    // Periodically re-running announce+lookup makes the room converge; the
    // same tick re-sweeps greetings for topics discovered since. Jittered:
    // two peers dialing each other in the same instant both lose the attempt
    // (hyperdht simultaneous open), and a fixed period keeps them in step.
    yield* Effect.gen(function* () {
      yield* Effect.sleep(Duration.millis(Math.random() * 10_000));
      yield* Effect.forEach(
        [...discoveries.values()],
        (discovery) => Effect.promise(() => discovery.refresh({ client: true, server: true }) as Promise<void>).pipe(Effect.ignore),
        { discard: true },
      );
      yield* Effect.forEach([...connByKey.keys()], greetKnownTopics, { discard: true });
    }).pipe(Effect.schedule(Schedule.spaced("10 seconds")), Effect.forkScoped);

    // Swarm health, every minute, but only logged when it changes (or when
    // starving) — so the log file can answer "why aren't they connecting?"
    // after the fact. Per known peer: short key, attempts, proven ✓, banned !.
    const healthLine = (): { line: string; known: number; open: number } => {
      const known = [...(swarm.peers as Map<string, PeerInfo>).values()];
      const open = (swarm.connections as Set<unknown>).size;
      const connects = swarm.stats.connects as {
        client: { attempted: number; opened: number; closed: number };
        server: { opened: number; closed: number };
      };
      const peersText = known
        .map((peer) => `${b4a.toString(peer.publicKey, "hex").slice(0, 8)}:a${peer.attempts}${peer.proven ? "✓" : ""}${peer.banned ? "!" : ""}`)
        .join(" ");
      const line = `swarm: ${open} open · ${swarm.connecting} connecting · ${hooksByTopic.size} topic(s) · known [${peersText || "none"}] · client ${connects.client.attempted}/${connects.client.opened}/${connects.client.closed} · server ${connects.server.opened}/${connects.server.closed}`;
      return { line, known: known.length, open };
    };

    // Self-heal: two long-running instances can discover each other yet never
    // connect — a hung connection attempt keeps the peer in hyperswarm's
    // _allConnections, which blocks rediscovery, retries AND the other side's
    // inbound attempts (duplicate tie-break). Only a fresh swarm clears it,
    // which used to mean restarting collagen. If we know of peers but hold no
    // connection for two checks in a row, recreate the swarm.
    //
    // The same hung attempt also cuts off one peer while the rest connect
    // fine, and then the swarm never starves: everyone sees a different room.
    // An attempt still not open at two checks in a row is given up, so that
    // one peer is dialled afresh without dropping anyone else.
    let lastHealth = "";
    let starving = 0;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let pending = new Set<any>();
    yield* Effect.gen(function* () {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const attempts = [...(swarm._allConnections as Iterable<any>)].filter((attempt) => !(swarm.connections as Set<unknown>).has(attempt));
      for (const attempt of attempts) {
        if (!pending.has(attempt)) continue;
        const stuck = attempt as SwarmConnection;
        yield* Effect.logWarning(`connection to ${b4a.toString(stuck.remotePublicKey, "hex").slice(0, 8)} not open after a minute — trying again`);
        stuck.on("error", () => {});
        stuck.destroy(new Error("connection attempt hung"));
      }
      pending = new Set(attempts);
      const { line, known, open } = healthLine();
      starving = known > 0 && open === 0 ? starving + 1 : 0;
      if (line !== lastHealth || starving > 0) {
        lastHealth = line;
        yield* Effect.log(line);
      }
      if (starving < 2) return;
      starving = 0;
      yield* Effect.logWarning(`${known} peer(s) known but none connected for 2 min — recreating the swarm`);
      yield* destroySwarm(swarm).pipe(Effect.timeout("15 seconds"), Effect.ignore);
      const gone = [...connByKey.keys()];
      connByKey.clear();
      discoveries.clear();
      yield* Effect.forEach(gone, (key) => forEachHook((_, hooks) => hooks.onPeerGone(key)), { discard: true });
      yield* Effect.sync(startSwarm);
    }).pipe(Effect.schedule(Schedule.spaced("60 seconds")), Effect.forkScoped);

    /** Be in a room: announce+look up its topic and route its frames to the
     *  hooks. Scoped — closing the scope leaves the topic. */
    const join = Effect.fn("Swarm.join")(function* (topic: Buffer, hooks: TopicHooks) {
      const topicHex = b4a.toString(topic, "hex");
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          hooksByTopic.set(topicHex, hooks);
          announced.add(topicHex);
          joinTopic(topicHex);
        }),
        () =>
          Effect.gen(function* () {
            hooksByTopic.delete(topicHex);
            announced.delete(topicHex);
            const discovery = discoveries.get(topicHex);
            discoveries.delete(topicHex);
            if (discovery) yield* Effect.promise(() => discovery.destroy() as Promise<void>).pipe(Effect.timeout("5 seconds"), Effect.ignore);
          }),
      );
      // peers already connected through other rooms may be in this one too
      yield* Effect.forEach([...connByKey.keys()], greetKnownTopics, { discard: true });
      return topicHex;
    });

    /** Hear frames addressed to `topicHex` without announcing or looking it
     *  up: for what two peers already connected say to each other outside
     *  any room. Scoped. */
    const listen = (topicHex: string, hooks: TopicHooks) =>
      Effect.acquireRelease(
        Effect.sync(() => void hooksByTopic.set(topicHex, hooks)),
        () => Effect.sync(() => void hooksByTopic.delete(topicHex)),
      );

    /** Send one frame to one peer, addressed to a room. Failures other than
     *  "not connected" are logged, not fatal — a peer mid-teardown behaves
     *  like a lost packet. */
    const write = (key: string, topicHex: string, frame: Frame) =>
      Effect.suspend(() => {
        const conn = connByKey.get(key);
        if (!conn) return Effect.fail(new PeerNotConnected({ peerKey: key }));
        return encodeEnvelope({ topic: topicHex, frame }).pipe(
          Effect.flatMap((json) => Effect.sync(() => conn.send(json))),
          // warn, not debug: a silently dropped frame looks exactly like "peer
          // never answered" and has cost hours of misdiagnosis
          Effect.catch((error) => Effect.logWarning(`frame write failed (${frame.kind}): ${String(error).slice(0, 160)}`)),
        );
      });

    /** How the swarm stands now. */
    const health = Effect.sync(
      (): SwarmHealth => ({
        open: swarm ? (swarm.connections as Set<unknown>).size : 0,
        connecting: swarm ? (swarm.connecting as number) : 0,
        firewalled: swarm?.dht?.firewalled === undefined || !swarm.dht.bootstrapped ? null : Boolean(swarm.dht.firewalled),
        otherProtocol: new Map(mismatched),
      }),
    );

    /** The peers found on one topic, and how reaching them goes. */
    const peersOn = (topicHex: string) =>
      Effect.sync((): TopicPeers => {
        const onTopic = swarm ? [...(swarm.peers as Map<string, PeerInfo>).values()].filter((peer) => peer.topics.some((topic) => b4a.toString(topic, "hex") === topicHex)) : [];
        const keys = onTopic.map((peer) => b4a.toString(peer.publicKey, "hex"));
        const open = keys.filter((key) => connByKey.has(key));
        const why = keys.map((key) => lastFailure.get(key)).find((reason) => reason !== undefined) ?? null;
        return {
          found: onTopic.length,
          open: open.length,
          connecting: onTopic.filter((peer, index) => !connByKey.has(keys[index]!) && (swarm._allConnections.has(peer.publicKey) as boolean)).length,
          failed: onTopic.filter((_, index) => !connByKey.has(keys[index]!)).reduce((sum, peer) => sum + peer.attempts, 0),
          why,
        };
      });

    return {
      identity: config.identity,
      /** This identity's Corestore — rooms keep their logs in namespaces of it. */
      store,
      /** Given to every log this identity opens (openRoomLog), so all of them wake peers over the swarm's connections. */
      wakeup,
      join,
      listen,
      write,
      health,
      peersOn,
    } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
