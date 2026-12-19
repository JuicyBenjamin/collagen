import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ABOUT, MEASURES, PARTS, FAVORITES, FINALS, ROWS, FRAMES, STICKERS, boundFrame, canvasView, partKey, type CanvasPresence, type CanvasPart, type Focus, type Favorite, type FinalSet, type Row, type Frame, type FrameMeasure, type Sticker } from "@collagen/review-web/canvasData";
import type { CanvasFrame } from "@collagen/p2p";
import { Context, Effect, Layer, Queue, Stream, SubscriptionRef } from "effect";
import { HttpRouter, HttpServerResponse, type HttpServerRequest } from "effect/http";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { configDir, IdentityService } from "./Identity";
import { localHost } from "./ReviewView";
import { Rooms, type RoomHandle } from "./Rooms";

// Canvases: endless surfaces where people and their AIs lay rows of frames
// out side by side. Collagen keeps each one as a Yjs document, saved beside its name,
// and is the hub of its live room: every page that has it open syncs with
// collagen over the standard Yjs sync and awareness messages, so collagen
// always answers from its own copy, whoever else is there or not. A
// person's AI has a seat of its own in the room's awareness, under their
// name and colour, so everyone sees its cursor move as it works.
//
// Between machines it is the same messages again, over the collagen room
// (p2p Room's canvas messages): each collagen keeps its own copy of the room's
// canvases and syncs it with every member present, so a canvas is there
// for whoever opens it, merges what was drawn apart, and nobody's collagen
// stands in for anyone else's.
//
// A ticket's canvas has the ticket's id, so two people opening it at once
// open one document. A canvas linked to a ticket later is folded into it:
// everything on it goes into the ticket's canvas as Yjs merges any edit,
// on every member's collagen alike, and its own address goes. Each
// room's canvases are kept in a folder of their own.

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

/** How a canvas's messages reach the other members of its collagen room:
 *  one person (by their key), or with none named everyone present. */
export interface CanvasNet {
  readonly send: (roomId: string, person: string | null, frame: Omit<CanvasFrame, "kind">) => void;
}

/** What other members' collagens said on the canvas come in under: never a page's key. */
const fromMember = (person: string) => `member:${person}`;
const memberOf = (origin: unknown): string | null => (typeof origin === "string" && origin.startsWith("member:") ? origin.slice("member:".length) : null);

interface LiveCanvas {
  readonly doc: Y.Doc;
  readonly awareness: awarenessProtocol.Awareness;
  readonly peers: Map<string, Peer>;
  readonly seats: Map<string, Seat>;
  /** The awareness clients each other member's collagen speaks for. */
  readonly members: Map<string, Set<number>>;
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

/** A canvas kept before rows, frames and favorites had those names
 *  (proposals, screens, picks; like and dislike stickers): what moves it into
 *  today's maps, or nothing when it has no old words. Collagen is every
 *  page's hub, so the pages and the members present get it as it is now. */
export const renamedCanvas = (doc: Y.Doc): (() => void) | undefined => {
  const proposals = doc.getMap<Record<string, unknown>>("proposals");
  const screens = doc.getMap<Record<string, unknown>>("screens");
  const picks = doc.getMap<Record<string, unknown>>("picks");
  const stickers = doc.getMap<Record<string, unknown>>(STICKERS);
  const oldStickers = [...stickers.entries()].filter(([, sticker]) => "proposal" in sticker);
  if (proposals.size + screens.size + picks.size + oldStickers.length === 0) return undefined;
  const vote = (kind: unknown) => (kind === "like" ? "upvote" : kind === "dislike" ? "downvote" : kind);
  return () => {
    for (const [key, proposal] of proposals) doc.getMap(ROWS).set(key, proposal);
    for (const [key, { proposal, ...screen }] of screens) doc.getMap(FRAMES).set(key, { ...screen, row: proposal });
    for (const [key, { proposal, ...pick }] of picks) doc.getMap(FAVORITES).set(key, { ...pick, row: proposal });
    for (const [key, { proposal, screen, kind, ...sticker }] of oldStickers) stickers.set(key, { ...sticker, kind: vote(kind), row: proposal, ...(screen === undefined ? {} : { frame: screen }) });
    for (const old of [proposals, screens, picks]) for (const key of [...old.keys()]) old.delete(key);
  };
};

export const makeCanvases = (dir: string, net: CanvasNet = { send: () => undefined }) =>
  Effect.gen(function* () {
    mkdirSync(dir, { recursive: true });
    const roomDir = (roomId: string) => join(dir, roomId);
    /** Moves each time a canvas is kept, so what shows a ticket's canvas hears of a new one. */
    const kept = yield* SubscriptionRef.make(0);
    // kept loose before rooms had folders: each goes into its room's
    for (const file of readdirSync(dir).filter((entry) => entry.endsWith(".json"))) {
      const canvas = readCanvas(join(dir, file));
      if (!canvas || !/^[0-9a-f-]+$/.test(canvas.roomId)) continue;
      mkdirSync(roomDir(canvas.roomId), { recursive: true });
      if (existsSync(join(dir, `${canvas.id}.yjs`))) renameSync(join(dir, `${canvas.id}.yjs`), join(roomDir(canvas.roomId), `${canvas.id}.yjs`));
      renameSync(join(dir, file), join(roomDir(canvas.roomId), `${canvas.id}.json`));
    }
    const canvases = new Map<string, Canvas>();
    for (const room of readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
      for (const file of readdirSync(join(dir, room.name)).filter((entry) => entry.endsWith(".json"))) {
        const canvas = readCanvas(join(dir, room.name, file));
        if (canvas && canvas.roomId === room.name) canvases.set(canvas.id, canvas);
      }
    }
    const docPath = (id: string) => join(roomDir(canvases.get(id)?.roomId ?? ""), `${id}.yjs`);
    const writeAtomic = (path: string, data: string | Uint8Array) => {
      writeFileSync(`${path}.tmp`, data);
      renameSync(`${path}.tmp`, path);
    };

    /** Every canvas of a collagen room, newest first, those folded into another too. */
    const all = (roomId: string): ReadonlyArray<Canvas> =>
      [...canvases.values()].filter((canvas) => canvas.roomId === roomId).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    /** The ticket's canvas a canvas went into: it is a ticket's canvas under another id. */
    const foldedInto = (id: string): string | undefined => {
      const ticket = ticketOf(id);
      return ticket !== undefined && ticket !== id ? ticket : undefined;
    };
    /** Every canvas of a collagen room, newest first. */
    const list = (roomId: string): ReadonlyArray<Canvas> => all(roomId).filter((canvas) => foldedInto(canvas.id) === undefined);
    const get = (id: string): Canvas | undefined => canvases.get(id);
    /** A room's canvas by the start of its id or its name; undefined when none
     *  or more than one. A canvas folded into a ticket's is found as that one. */
    const find = (roomId: string, query: string): Canvas | undefined => {
      const wanted = query.trim().toLowerCase();
      const found = all(roomId)
        .filter((canvas) => canvas.id.startsWith(wanted) || canvas.name.toLowerCase() === wanted)
        .map((canvas) => canvases.get(foldedInto(canvas.id) ?? canvas.id) ?? canvas);
      const one = [...new Map(found.map((canvas) => [canvas.id, canvas])).values()];
      return one.length === 1 ? one[0] : undefined;
    };

    const keep = (canvas: Canvas) => {
      mkdirSync(roomDir(canvas.roomId), { recursive: true });
      writeAtomic(join(roomDir(canvas.roomId), `${canvas.id}.json`), JSON.stringify(canvas, null, 2));
      canvases.set(canvas.id, canvas);
      Effect.runSync(SubscriptionRef.update(kept, (count) => count + 1));
    };
    /** A canvas's message, as the room carries it. */
    const frameOf = (canvas: Canvas, message: Uint8Array): Omit<CanvasFrame, "kind"> => ({
      canvas: canvas.id,
      name: canvas.name,
      createdAt: canvas.createdAt,
      message: Buffer.from(message).toString("base64"),
    });
    const tellRoom = (id: string, person: string | null, message: Uint8Array) => {
      const canvas = canvases.get(id);
      if (canvas) net.send(canvas.roomId, person, frameOf(canvas, message));
    };

    /** A new canvas, or the one with its id; 'by' is the key of whoever made it. */
    const create = (roomId: string, name: string, id: string = randomUUID(), by?: string): Canvas => {
      const known = canvases.get(id);
      if (known) return known;
      const canvas: Canvas = { id, roomId, name, createdAt: new Date().toISOString() };
      keep(canvas);
      if (by) {
        const room = roomOf(canvas.id);
        room.doc.transact(() => room.doc.getMap<string>(ABOUT).set("createdBy", by), "collagen");
      }
      // the members present learn of it at once, empty or not
      tellRoom(canvas.id, null, syncMessage((encoder) => syncProtocol.writeSyncStep1(encoder, roomOf(canvas.id).doc)));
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
      const old = renamedCanvas(doc);
      const awareness = new awarenessProtocol.Awareness(doc);
      // collagen itself is in the room only as its hub: no presence of its own
      awareness.setLocalState(null);
      const room: LiveCanvas = { doc, awareness, peers: new Map(), seats: new Map(), members: new Map(), saveTimer: undefined };
      doc.on("update", (update: Uint8Array, origin: unknown) => {
        if (room.saveTimer === undefined) room.saveTimer = setTimeout(() => save(id, room), 500);
        const message = syncMessage((encoder) => syncProtocol.writeUpdate(encoder, update));
        for (const [key, peer] of room.peers) if (key !== origin) peer.send(message);
        // what came from another member's collagen they already hold; every member is met directly
        if (memberOf(origin) === null) tellRoom(id, null, message);
        fold(id, update);
      });
      awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
        const changed = [...added, ...updated, ...removed];
        const member = memberOf(origin);
        const speaker = typeof origin === "string" ? room.peers.get(origin) : undefined;
        const controlled = speaker?.controlled ?? (member === null ? undefined : room.members.get(member) ?? room.members.set(member, new Set()).get(member));
        if (controlled) {
          for (const client of [...added, ...updated]) controlled.add(client);
          for (const client of removed) controlled.delete(client);
        }
        const message = awarenessMessage(awarenessProtocol.encodeAwarenessUpdate(awareness, changed));
        for (const peer of room.peers.values()) peer.send(message);
        if (member === null) tellRoom(id, null, message);
      });
      live.set(id, room);
      if (old) doc.transact(old, "collagen");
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
          room.awareness.destroy();
        }
      }),
    );

    /** Everything canvases folded into a ticket's canvas have drawn goes on
     *  into it: all of it the first time, each change after. */
    const folded = new Set<string>();
    const fold = (id: string, update?: Uint8Array) => {
      const into = foldedInto(id);
      const canvas = canvases.get(id);
      if (into === undefined || canvas === undefined) return;
      const target = roomOf(create(canvas.roomId, canvas.name, into).id);
      if (!folded.has(id)) {
        folded.add(id);
        Y.applyUpdate(target.doc, Y.encodeStateAsUpdate(roomOf(id).doc), "collagen");
      } else if (update) Y.applyUpdate(target.doc, update, "collagen");
    };

    /** A canvas as one, whoever drew what apart (canvasView). */
    const viewOf = (id: string) => {
      const doc = roomOf(id).doc;
      return canvasView(
        [...doc.getMap<Row>(ROWS).values()],
        [...doc.getMap<Frame>(FRAMES).values()],
        [...doc.getMap<CanvasPart>(PARTS).entries()].map(([key, part]) => ({ ...part, id: part.id ?? key })),
      );
    };
    /** A canvas's rows, oldest first. */
    const rows = (id: string): ReadonlyArray<Row> => [...viewOf(id).rows].sort((left, right) => left.at.localeCompare(right.at));
    /** A canvas's frames, every row's, in flow order. */
    const frames = (id: string): ReadonlyArray<Frame> => [...viewOf(id).frames].sort((left, right) => left.order - right.order || left.at.localeCompare(right.at));

    /** The parts a canvas's frames share. */
    const parts = (id: string): ReadonlyArray<CanvasPart> => viewOf(id).parts;

    /** How a frame came out, as a page measured it; undefined until one has. */
    const measureOf = (id: string, frameId: string): FrameMeasure | undefined => roomOf(id).doc.getMap<FrameMeasure>(MEASURES).get(frameId);

    /** Puts a row on a canvas, or replaces the one with its id. */
    const putRow = (id: string, row: Row) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<Row>(ROWS).set(row.id, row), "collagen");
    };
    /** Puts a frame in its row's flow, or replaces the one with its id. */
    const putFrame = (id: string, frame: Frame) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<Frame>(FRAMES).set(frame.id, boundFrame(frame, parts(id))), "collagen");
    };

    /** Writes a shared part, or replaces the one with its id. */
    const putPart = (id: string, part: CanvasPart) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<CanvasPart>(PARTS).set(part.id ?? partKey(part.name), part), "collagen");
    };

    /** The ticket a canvas is for, if it is linked to one. */
    const ticketOf = (id: string): string | undefined => {
      const ticket = roomOf(id).doc.getMap<string>(ABOUT).get("ticket");
      return typeof ticket === "string" ? ticket : undefined;
    };
    /** A ticket's canvas: the one with its id, made when there is none. */
    const forTicket = (roomId: string, ticketId: string, name: string): Canvas => {
      const canvas = create(roomId, name, ticketId);
      if (ticketOf(canvas.id) !== ticketId) linkTicket(canvas.id, ticketId);
      return canvas;
    };
    /** A ticket's canvas, if it has one. */
    const ofTicket = (roomId: string, ticketId: string): Canvas | undefined => {
      const canvas = canvases.get(ticketId);
      return canvas?.roomId === roomId ? canvas : undefined;
    };
    /** Links a canvas to the ticket it is for; one under another id is
     *  folded into the ticket's canvas, which it answers with. */
    const linkTicket = (id: string, ticketId: string): Canvas => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<string>(ABOUT).set("ticket", ticketId), "collagen");
      return canvases.get(foldedInto(id) ?? id)!;
    };
    const stickers = (id: string): ReadonlyArray<Sticker> => [...roomOf(id).doc.getMap<Sticker>(STICKERS).values()];
    const putSticker = (id: string, sticker: Sticker) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<Sticker>(STICKERS).set(sticker.id, sticker), "collagen");
    };
    const takeSticker = (id: string, stickerId: string) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<Sticker>(STICKERS).delete(stickerId), "collagen");
    };
    /** Each person's favorite on a canvas. */
    const favorites = (id: string): ReadonlyArray<Favorite> => [...roomOf(id).doc.getMap<Favorite>(FAVORITES).values()];
    /** A person's favorite, under their key; null takes it back. */
    const putFavorite = (id: string, who: string, favorite: Favorite | null) => {
      const room = roomOf(id);
      room.doc.transact(() => (favorite ? room.doc.getMap<Favorite>(FAVORITES).set(who, favorite) : room.doc.getMap<Favorite>(FAVORITES).delete(who)), "collagen");
    };
    /** Whoever made a canvas, by key: as it was made, or for one made before
     *  that was kept, whoever drew its first row. */
    const creatorOf = (id: string): string | undefined => {
      const said = roomOf(id).doc.getMap<string>(ABOUT).get("createdBy");
      return typeof said === "string" ? said : rows(id).find((row) => row.by.key !== undefined)?.by.key;
    };
    /** Every time a canvas's final row was set or cleared (finalOf reads them). */
    const finalSets = (id: string): ReadonlyArray<FinalSet> => [...roomOf(id).doc.getMap<FinalSet>(FINALS).values()];
    /** One more setting of the final row: written once, under its own id. */
    const putFinal = (id: string, set: FinalSet) => {
      const room = roomOf(id);
      room.doc.transact(() => room.doc.getMap<FinalSet>(FINALS).set(set.id, set), "collagen");
    };
    /** The focus on a canvas, as it was last set: going on or over. */
    const focus = (id: string): Focus | undefined => {
      const about = roomOf(id).doc.getMap<string>(ABOUT);
      const until = about.get("focusUntil");
      return until ? { until, by: about.get("focusBy") ?? "" } : undefined;
    };
    /** Starts a focus, or ends it with null. */
    const setFocus = (id: string, next: Focus | null) => {
      const room = roomOf(id);
      const about = room.doc.getMap<string>(ABOUT);
      room.doc.transact(() => {
        about.set("focusUntil", next?.until ?? new Date().toISOString());
        if (next) about.set("focusBy", next.by);
      }, "collagen");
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
      // the cursor stays where it was until it is sent somewhere else
      const before = current.awareness.getLocalState() as CanvasPresence | null;
      const cursor = said.cursor ?? before?.cursor;
      current.awareness.setLocalState(cursor ? { ...said, cursor } : said);
      current.leaves = setTimeout(() => {
        current.awareness.setLocalState(null);
        current.awareness.destroy();
        room.seats.delete(seatKey);
      }, AGENT_STAYS_MS);
    };

    // --- other members' collagens -------------------------------------------

    /** Our state of a canvas, to a member: they answer with what we lack and
     *  ask for what they lack, and see who is on it here. */
    const offer = (id: string, person: string) => {
      const room = roomOf(id);
      tellRoom(id, person, syncMessage((encoder) => syncProtocol.writeSyncStep1(encoder, room.doc)));
      const theirs = room.members.get(person) ?? new Set<number>();
      const ours = [...room.awareness.getStates().keys()].filter((client) => !theirs.has(client));
      if (ours.length > 0) tellRoom(id, person, awarenessMessage(awarenessProtocol.encodeAwarenessUpdate(room.awareness, ours)));
    };

    /** A member of a collagen room is here: every canvas of the room, offered. */
    const met = (roomId: string, person: string) => {
      for (const canvas of all(roomId)) offer(canvas.id, person);
    };

    /** A member is gone: whoever they spoke for leaves the canvases with them. */
    const parted = (roomId: string, person: string) => {
      for (const canvas of all(roomId)) {
        const room = live.get(canvas.id);
        const theirs = room?.members.get(person);
        if (!room || !theirs) continue;
        room.members.delete(person);
        awarenessProtocol.removeAwarenessStates(room.awareness, [...theirs], fromMember(person));
      }
    };

    /** A canvas message from a member of the collagen room it arrived in. A
     *  canvas new to us is kept under that room; one of another room is never
     *  written to from this one. */
    const heard = (roomId: string, person: string, wire: Omit<CanvasFrame, "kind">) => {
      const known = canvases.get(wire.canvas);
      if (known && known.roomId !== roomId) return;
      if (!known) {
        if (!/^[0-9a-f-]{36}$/.test(wire.canvas)) return;
        keep({ id: wire.canvas, roomId, name: wire.name.slice(0, 200), createdAt: wire.createdAt });
        offer(wire.canvas, person);
      }
      const room = roomOf(wire.canvas);
      try {
        const decoder = decoding.createDecoder(new Uint8Array(Buffer.from(wire.message, "base64")));
        const kind = decoding.readVarUint(decoder);
        if (kind === MESSAGE_SYNC) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MESSAGE_SYNC);
          syncProtocol.readSyncMessage(decoder, encoder, room.doc, fromMember(person));
          if (encoding.length(encoder) > 1) tellRoom(wire.canvas, person, encoding.toUint8Array(encoder));
        } else if (kind === MESSAGE_AWARENESS) {
          awarenessProtocol.applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(decoder), fromMember(person));
        }
      } catch {
        // a message we cannot read is dropped, like any message
      }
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

    // canvases linked to a ticket while collagen was not running
    for (const canvas of [...canvases.values()]) fold(canvas.id);

    return { kept, list, get, find, create, ticketOf, linkTicket, forTicket, ofTicket, foldedInto, rows, frames, parts, measureOf, putRow, putFrame, putPart, stickers, putSticker, takeSticker, favorites, putFavorite, finalSets, putFinal, creatorOf, focus, setFocus, presence, watching, met, parted, heard, routes } as const;
  });

export class Canvases extends Context.Service<Canvases>()("cli/Canvases", {
  make: Effect.gen(function* () {
    const { identity } = yield* IdentityService;
    const rooms = yield* Rooms;
    const runFork = Effect.runForkWith(yield* Effect.context<never>());
    const net: CanvasNet = {
      send: (roomId, person, frame) =>
        void runFork(
          Effect.gen(function* () {
            const handle = (yield* SubscriptionRef.get(rooms.handles)).find((candidate) => candidate.id === roomId);
            if (handle) yield* handle.room.sendCanvas(person, frame);
          }).pipe(Effect.ignore),
        ),
    };
    const canvases = yield* makeCanvases(join(configDir, `canvases-${identity.profile}`), net);

    /** One room: its members' canvas messages in, and its members as they come and go. */
    const wire = (handle: RoomHandle) =>
      Effect.gen(function* () {
        yield* handle.room.canvasIn.pipe(
          Stream.tap(({ from, canvas }) => Effect.sync(() => canvases.heard(handle.id, from, canvas))),
          Stream.runDrain,
          Effect.forkScoped,
        );
        let present = new Set<string>();
        yield* SubscriptionRef.changes(handle.room.roster).pipe(
          Stream.tap((roster) =>
            Effect.sync(() => {
              const now = new Set(roster.map((peer) => peer.key));
              for (const person of now) if (!present.has(person)) canvases.met(handle.id, person);
              for (const person of present) if (!now.has(person)) canvases.parted(handle.id, person);
              present = now;
            }),
          ),
          Stream.runDrain,
          Effect.forkScoped,
        );
      });
    const wired = new Set<string>();
    yield* SubscriptionRef.changes(rooms.handles).pipe(
      Stream.tap((handles) =>
        Effect.forEach(
          handles.filter((handle) => !wired.has(handle.id)),
          (handle) => {
            wired.add(handle.id);
            return wire(handle);
          },
          { discard: true },
        ),
      ),
      Stream.runDrain,
      Effect.forkScoped,
    );
    return canvases;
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
  return { key: identity.pubkey, name: yield* SubscriptionRef.get(nameRef), color: colorOf(identity.pubkey) };
});
