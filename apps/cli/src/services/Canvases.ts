import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ELEMENTS, type CanvasElement, type CanvasPresence } from "@collagen/review-web/canvasData";
import { Context, Effect, Layer, Queue, SubscriptionRef } from "effect";
import { HttpRouter, HttpServerResponse, type HttpServerRequest } from "effect/http";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { configDir, IdentityService } from "./Identity";
import { localHost } from "./ReviewView";

// Canvases: endless surfaces where people and their AIs lay designs out side
// by side. Collagen keeps each one as a Yjs document, saved beside its name,
// and is the hub of its live room: every page that has it open syncs with
// collagen over the standard Yjs sync and awareness messages, so collagen
// always answers from its own copy, whoever else is there or not. A
// person's AI has a seat of its own in the room's awareness, under their
// name and colour, so everyone sees its cursor move as it works.
//
// One machine for now. Other machines come in over the collagen room later,
// as more of the same messages.

/** A canvas as collagen keeps it beside its document. */
export interface Canvas {
  readonly id: string;
  /** The collagen room it belongs to. */
  readonly roomId: string;
  readonly name: string;
  readonly createdAt: string;
}

const canvasOk = (value: unknown): value is Canvas => {
  if (typeof value !== "object" || value === null) return false;
  const canvas = value as Record<string, unknown>;
  return ["id", "roomId", "name", "createdAt"].every((key) => typeof canvas[key] === "string");
};

const readCanvas = (path: string): Canvas | undefined => {
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8"));
    return canvasOk(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

/** The Yjs message kinds, as y-websocket numbers them. */
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

/** How long an AI's cursor stays after its last move. */
const AGENT_STAYS_MS = 90_000;

/** A page with the canvas open. */
interface Peer {
  readonly send: (message: Uint8Array) => void;
  /** The awareness clients this page speaks for, taken away when it goes. */
  readonly controlled: Set<number>;
}

/** An AI's place in the room: its own awareness client. */
interface Seat {
  readonly awareness: awarenessProtocol.Awareness;
  leaves: ReturnType<typeof setTimeout>;
}

interface LiveCanvas {
  readonly doc: Y.Doc;
  readonly awareness: awarenessProtocol.Awareness;
  readonly peers: Map<string, Peer>;
  readonly seats: Map<string, Seat>;
  saveTimer: ReturnType<typeof setTimeout> | undefined;
}

/** A person's colour, the same on every page and for their AI. */
export const colorOf = (pubkey: string): string => `hsl(${createHash("sha256").update(pubkey).digest().readUInt16BE(0) % 360} 70% 45%)`;

const syncMessage = (write: (encoder: encoding.Encoder) => void): Uint8Array => {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  write(encoder);
  return encoding.toUint8Array(encoder);
};

const awarenessMessage = (update: Uint8Array): Uint8Array => {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(encoder, update);
  return encoding.toUint8Array(encoder);
};

export const makeCanvases = (dir: string) =>
  Effect.gen(function* () {
    mkdirSync(dir, { recursive: true });
    const canvases = new Map<string, Canvas>();
    for (const file of readdirSync(dir).filter((entry) => entry.endsWith(".json"))) {
      const canvas = readCanvas(join(dir, file));
      if (canvas) canvases.set(canvas.id, canvas);
    }
    const docPath = (id: string) => join(dir, `${id}.yjs`);
    const writeAtomic = (path: string, data: string | Uint8Array) => {
      writeFileSync(`${path}.tmp`, data);
      renameSync(`${path}.tmp`, path);
    };

    /** Every canvas of a collagen room, newest first. */
    const list = (roomId: string): ReadonlyArray<Canvas> =>
      [...canvases.values()].filter((canvas) => canvas.roomId === roomId).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const get = (id: string): Canvas | undefined => canvases.get(id);
    /** A room's canvas by the start of its id or its name; undefined when none or more than one. */
    const find = (roomId: string, query: string): Canvas | undefined => {
      const wanted = query.trim().toLowerCase();
      const found = list(roomId).filter((canvas) => canvas.id.startsWith(wanted) || canvas.name.toLowerCase() === wanted);
      return found.length === 1 ? found[0] : undefined;
    };

    const create = (roomId: string, name: string): Canvas => {
      const canvas: Canvas = { id: randomUUID(), roomId, name, createdAt: new Date().toISOString() };
      writeAtomic(join(dir, `${canvas.id}.json`), JSON.stringify(canvas, null, 2));
      canvases.set(canvas.id, canvas);
      return canvas;
    };

    // --- the live rooms ---------------------------------------------------

    const live = new Map<string, LiveCanvas>();
    const save = (id: string, room: LiveCanvas) => {
      clearTimeout(room.saveTimer);
      room.saveTimer = undefined;
      writeAtomic(docPath(id), Y.encodeStateAsUpdateV2(room.doc));
    };

    const roomOf = (id: string): LiveCanvas => {
      const open = live.get(id);
      if (open) return open;
      const doc = new Y.Doc();
      if (existsSync(docPath(id))) Y.applyUpdateV2(doc, new Uint8Array(readFileSync(docPath(id))));
      const awareness = new awarenessProtocol.Awareness(doc);
      // collagen itself is in the room only as its hub: no presence of its own
      awareness.setLocalState(null);
      const room: LiveCanvas = { doc, awareness, peers: new Map(), seats: new Map(), saveTimer: undefined };
      doc.on("update", (update: Uint8Array, origin: unknown) => {
        if (room.saveTimer === undefined) room.saveTimer = setTimeout(() => save(id, room), 500);
        const message = syncMessage((encoder) => syncProtocol.writeUpdate(encoder, update));
        for (const [key, peer] of room.peers) if (key !== origin) peer.send(message);
      });
      awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
        const changed = [...added, ...updated, ...removed];
        const speaker = typeof origin === "string" ? room.peers.get(origin) : undefined;
        if (speaker) {
          for (const client of [...added, ...updated]) speaker.controlled.add(client);
          for (const client of removed) speaker.controlled.delete(client);
        }
        const message = awarenessMessage(awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
        for (const peer of room.peers.values()) peer.send(message);
      });
      live.set(id, room);
      return room;
    };

    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        for (const [id, room] of live) {
          for (const seat of room.seats.values()) {
            clearTimeout(seat.leaves);
            seat.awareness.destroy();
          }
          if (room.saveTimer !== undefined) save(id, room);
        }
      }),
    );

    /** The designs on a canvas, in the order they were placed. */
    const elements = (id: string): ReadonlyArray<CanvasElement> =>
      [...roomOf(id).doc.getMap<CanvasElement>(ELEMENTS).values()].sort((left, right) => left.at.localeCompare(right.at));

    /** Puts a design on a canvas, or replaces the one with its id. */
    const place = (id: string, element: CanvasElement) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<CanvasElement>(ELEMENTS).set(element.id, element), "collagen");
    };

    /** Where an AI is and what it does on a canvas, under its person's name.
     *  Its cursor goes after a while with nothing new. */
    const presence = (id: string, seatKey: string, said: CanvasPresence) => {
      const room = roomOf(id);
      let seat = room.seats.get(seatKey);
      if (!seat) {
        const awareness = new awarenessProtocol.Awareness(new Y.Doc());
        awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) =>
          awarenessProtocol.applyAwarenessUpdate(room.awareness, awarenessProtocol.encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed]), "collagen"),
        );
        seat = { awareness, leaves: setTimeout(() => undefined, 0) };
        room.seats.set(seatKey, seat);
      }
      const current = seat;
      clearTimeout(current.leaves);
      current.awareness.setLocalState(said);
      current.leaves = setTimeout(() => {
        current.awareness.setLocalState(null);
        current.awareness.destroy();
        room.seats.delete(seatKey);
      }, AGENT_STAYS_MS);
    };

    /** How many pages have a canvas open right now. */
    const watching = (id: string): number => live.get(id)?.peers.size ?? 0;

    // --- the socket ---------------------------------------------------------

    /** A page's live link to its canvas. Only a page served from here — its
     *  Origin this very host — may open one. */
    const socket = (request: HttpServerRequest.HttpServerRequest) =>
      Effect.gen(function* () {
        const host = request.headers["host"];
        if (!localHost(host) || request.headers["origin"] !== `http://${host}`) return HttpServerResponse.text("forbidden", { status: 403 });
        const { id } = yield* HttpRouter.params;
        if (!id || !canvases.has(id)) return HttpServerResponse.text("no such canvas", { status: 404 });
        const room = roomOf(id);
        const upgraded = yield* request.upgrade;
        const write = (yield* upgraded.writer).write;
        const reader = yield* upgraded.reader;
        // Yjs speaks from its own callbacks: they queue, one writer sends in order
        const outbox = yield* Queue.unbounded<Uint8Array>();
        yield* Effect.forever(Effect.flatMap(Queue.take(outbox), write)).pipe(Effect.ignore, Effect.forkScoped);
        const key = randomUUID();
        const peer: Peer = { send: (message) => void Queue.offerUnsafe(outbox, message), controlled: new Set() };
        room.peers.set(key, peer);
        peer.send(syncMessage((encoder) => syncProtocol.writeSyncStep1(encoder, room.doc)));
        const present = [...room.awareness.getStates().keys()];
        if (present.length > 0) peer.send(awarenessMessage(awarenessProtocol.encodeAwarenessUpdate(room.awareness, present)));

        yield* Effect.gen(function* () {
          for (;;) {
            for (const message of yield* reader.pull) {
              if (typeof message === "string") continue;
              const decoder = decoding.createDecoder(message);
              const kind = decoding.readVarUint(decoder);
              if (kind === MESSAGE_SYNC) {
                const encoder = encoding.createEncoder();
                encoding.writeVarUint(encoder, MESSAGE_SYNC);
                syncProtocol.readSyncMessage(decoder, encoder, room.doc, key);
                if (encoding.length(encoder) > 1) peer.send(encoding.toUint8Array(encoder));
              } else if (kind === MESSAGE_AWARENESS) {
                awarenessProtocol.applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(decoder), key);
              }
            }
          }
        }).pipe(Effect.ignoreCause);

        room.peers.delete(key);
        awarenessProtocol.removeAwarenessStates(room.awareness, [...peer.controlled], "collagen");
        if (room.saveTimer !== undefined) save(id, room);
        return HttpServerResponse.empty();
      }).pipe(
        Effect.scoped,
        Effect.orElseSucceed(() => HttpServerResponse.text("bad request", { status: 400 })),
      );

    const routes = HttpRouter.add("GET", "/_canvas/:id", socket);

    return { list, get, find, create, elements, place, presence, watching, routes } as const;
  });

export class Canvases extends Context.Service<Canvases>()("cli/Canvases", {
  make: Effect.gen(function* () {
    const { identity } = yield* IdentityService;
    return yield* makeCanvases(join(configDir, `canvases-${identity.profile}`));
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}

/** The canvas socket, for the instance's own HTTP server. */
export const CanvasRoutes = Layer.unwrap(
  Effect.gen(function* () {
    return (yield* Canvases).routes;
  }),
);

/** The person's name and colour as a canvas page shows them. */
export const canvasSelf = Effect.gen(function* () {
  const { identity, nameRef } = yield* IdentityService;
  return { name: yield* SubscriptionRef.get(nameRef), color: colorOf(identity.pubkey) };
});
