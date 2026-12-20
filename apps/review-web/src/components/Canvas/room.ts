import { createSignal, type Accessor } from "solid-js";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ABOUT, MEASURES, PARTS, FAVORITES, FINALS, ROWS, FRAMES, STICKERS, boundFrame, canvasView, partKey, type CanvasPresence, type CanvasPart, type Focus, type Favorite, type FinalSet, type Row, type Frame, type FrameMeasure, type Sticker } from "~/canvasData";

// The page's side of a canvas's live room: a Yjs document and its awareness,
// synced with collagen over /_canvas/<id> in y-websocket's messages. Collagen
// holds the canvas and answers from it; the page keeps a copy and says
// where the person's pointer is.

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const POINTER_EVERY_MS = 40;
const RETRY_MS = 1000;
/** How long a browser agent's cursor stays after its last call. */
const AGENT_STAYS_MS = 90_000;

export interface Present extends CanvasPresence {
  readonly client: number;
}

export interface CanvasRoom {
  readonly rows: Accessor<ReadonlyArray<Row>>;
  readonly frames: Accessor<ReadonlyArray<Frame>>;
  /** The parts the frames share. */
  readonly parts: Accessor<ReadonlyArray<CanvasPart>>;
  /** Everyone else on the canvas, people and AIs. */
  readonly others: Accessor<ReadonlyArray<Present>>;
  readonly connected: Accessor<boolean>;
  /** How a frame came out, as some page measured it. */
  readonly measureOf: (frameId: string) => FrameMeasure | undefined;
  /** Says how a frame came out, for the AI that drew it and everyone else. */
  readonly measure: (frameId: string, measure: FrameMeasure) => void;
  /** Puts a row and frames on the canvas, as one change. */
  readonly draw: (row: Row | null, frames: ReadonlyArray<Frame>) => void;
  /** Writes a shared part, or changes it. */
  readonly putPart: (part: CanvasPart) => void;
  /** What people upvote, downvote and comment on the canvas. */
  readonly stickers: Accessor<ReadonlyArray<Sticker>>;
  readonly putSticker: (sticker: Sticker) => void;
  readonly takeSticker: (id: string) => void;
  /** Each person's favorite. */
  readonly favorites: Accessor<ReadonlyArray<Favorite>>;
  /** A person's favorite, under their key; null takes it back. */
  readonly putFavorite: (who: string, favorite: Favorite | null) => void;
  /** Every time the final row was set or cleared: collagen writes them, the page reads them (finalOf). */
  readonly finals: Accessor<ReadonlyArray<FinalSet>>;
  /** The focus as last set: going on or over. */
  readonly focus: Accessor<Focus | undefined>;
  /** Starts a focus, or ends it with null. */
  readonly setFocus: (focus: Focus | null) => void;
  readonly pointer: (point: { readonly x: number; readonly y: number } | null) => void;
  /** Where the browser's agent is and what it does, under the person's name:
   *  its own cursor, like an AI drawing through collagen. */
  readonly agentAt: (agent: string, at: Pick<CanvasPresence, "cursor" | "looking" | "doing">) => void;
  readonly leave: () => void;
}

export function joinCanvas(canvasId: string, self: { readonly name: string; readonly color: string }): CanvasRoom {
  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  const rowMap = doc.getMap<Row>(ROWS);
  const frameMap = doc.getMap<Frame>(FRAMES);
  const measureMap = doc.getMap<FrameMeasure>(MEASURES);
  const partMap = doc.getMap<CanvasPart>(PARTS);
  const stickerMap = doc.getMap<Sticker>(STICKERS);
  const favoriteMap = doc.getMap<Favorite>(FAVORITES);
  const finalMap = doc.getMap<FinalSet>(FINALS);
  const [finals, setFinals] = createSignal<ReadonlyArray<FinalSet>>([]);
  finalMap.observe(() => setFinals([...finalMap.values()]));
  const aboutMap = doc.getMap<string>(ABOUT);
  const [favorites, setFavorites] = createSignal<ReadonlyArray<Favorite>>([]);
  const [focus, setFocusSeen] = createSignal<Focus | undefined>(undefined);
  const [stickers, setStickers] = createSignal<ReadonlyArray<Sticker>>([]);
  const [others, setOthers] = createSignal<ReadonlyArray<Present>>([]);
  const [connected, setConnected] = createSignal(false);
  awareness.setLocalState({ name: self.name, color: self.color } satisfies CanvasPresence);
  // the browser's agent is a client of its own in the room, as collagen seats an AI
  const seat = new awarenessProtocol.Awareness(new Y.Doc());
  seat.setLocalState(null);

  // what was drawn apart, as one canvas
  const [view, setView] = createSignal(canvasView([], [], []));
  const read = () =>
    setView(
      canvasView(
        [...rowMap.values()],
        [...frameMap.values()],
        [...partMap.entries()].map(([key, part]) => ({ ...part, id: part.id ?? key })),
      ),
    );
  rowMap.observe(read);
  frameMap.observe(read);
  partMap.observe(read);
  stickerMap.observe(() => setStickers([...stickerMap.values()]));
  favoriteMap.observe(() => setFavorites([...favoriteMap.values()]));
  aboutMap.observe(() => {
    const until = aboutMap.get("focusUntil");
    setFocusSeen(until ? { until, by: aboutMap.get("focusBy") ?? "" } : undefined);
  });
  awareness.on("change", () =>
    setOthers(
      [...awareness.getStates()]
        .filter(([client]) => client !== doc.clientID)
        .map(([client, state]) => ({ ...(state as CanvasPresence), client }))
        .filter((present) => typeof present.name === "string"),
    ),
  );

  let socket: WebSocket | null = null;
  let gone = false;
  const send = (message: Uint8Array) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(message as Uint8Array<ArrayBuffer>);
  };
  const connect = () => {
    const opened = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/_canvas/${canvasId}`);
    opened.binaryType = "arraybuffer";
    socket = opened;
    opened.onopen = () => {
      setConnected(true);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeSyncStep1(encoder, doc);
      send(encoding.toUint8Array(encoder));
      send(awarenessMessage(awarenessProtocol.encodeAwarenessUpdate(awareness, [doc.clientID])));
      // said again: the link that went took it from here and from collagen
      if (seat.getLocalState() !== null) seat.setLocalState(seat.getLocalState());
    };
    opened.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      const decoder = decoding.createDecoder(new Uint8Array(event.data));
      const kind = decoding.readVarUint(decoder);
      if (kind === MESSAGE_SYNC) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.readSyncMessage(decoder, encoder, doc, opened);
        if (encoding.length(encoder) > 1) send(encoding.toUint8Array(encoder));
      } else if (kind === MESSAGE_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(decoder), opened);
      }
    };
    opened.onclose = () => {
      setConnected(false);
      // the others go with the link; collagen tells them again on the next
      awarenessProtocol.removeAwarenessStates(awareness, [...awareness.getStates().keys()].filter((client) => client !== doc.clientID), opened);
      if (!gone) setTimeout(connect, RETRY_MS);
    };
  };

  doc.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === socket) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    send(encoding.toUint8Array(encoder));
  });
  awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
    if (origin !== "local") return;
    send(awarenessMessage(awarenessProtocol.encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed])));
  });
  seat.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
    const update = awarenessProtocol.encodeAwarenessUpdate(seat, [...added, ...updated, ...removed]);
    // shown here as one of the others, and to everyone else through collagen
    awarenessProtocol.applyAwarenessUpdate(awareness, update, "seat");
    send(awarenessMessage(update));
  });
  let agentLeaves: ReturnType<typeof setTimeout> | undefined;
  const agentAt = (agent: string, at: Pick<CanvasPresence, "cursor" | "looking" | "doing">) => {
    const before = seat.getLocalState() as CanvasPresence | null;
    const cursor = at.cursor ?? before?.cursor;
    seat.setLocalState({ name: self.name, color: self.color, agent, ...at, ...(cursor ? { cursor } : {}) } satisfies CanvasPresence);
    clearTimeout(agentLeaves);
    agentLeaves = setTimeout(() => seat.setLocalState(null), AGENT_STAYS_MS);
  };

  let lastPointer = 0;
  let pending: ReturnType<typeof setTimeout> | undefined;
  const pointer = (point: { readonly x: number; readonly y: number } | null) => {
    clearTimeout(pending);
    const wait = POINTER_EVERY_MS - (Date.now() - lastPointer);
    const say = () => {
      lastPointer = Date.now();
      awareness.setLocalStateField("cursor", point ? { x: Math.round(point.x), y: Math.round(point.y) } : undefined);
    };
    if (wait <= 0) say();
    else pending = setTimeout(say, wait);
  };

  const unload = () => {
    clearTimeout(agentLeaves);
    seat.setLocalState(null);
    awarenessProtocol.removeAwarenessStates(awareness, [doc.clientID], "window unload");
  };
  window.addEventListener("beforeunload", unload);
  connect();

  return {
    rows: () => view().rows,
    frames: () => view().frames,
    parts: () => view().parts,
    measureOf: (frameId) => measureMap.get(frameId),
    measure: (frameId, measure) => measureMap.set(frameId, measure),
    draw: (row, frames) =>
      doc.transact(() => {
        if (row) rowMap.set(row.id, row);
        for (const frame of frames) frameMap.set(frame.id, boundFrame(frame, view().parts));
      }),
    putPart: (part) => partMap.set(part.id ?? partKey(part.name), part),
    stickers,
    putSticker: (sticker) => stickerMap.set(sticker.id, sticker),
    takeSticker: (id) => stickerMap.delete(id),
    favorites,
    finals,
    putFavorite: (who, favorite) => (favorite ? favoriteMap.set(who, favorite) : favoriteMap.delete(who)),
    focus,
    setFocus: (next) =>
      doc.transact(() => {
        aboutMap.set("focusUntil", next?.until ?? new Date().toISOString());
        if (next) aboutMap.set("focusBy", next.by);
      }),
    others,
    connected,
    pointer,
    agentAt,
    leave: () => {
      gone = true;
      unload();
      window.removeEventListener("beforeunload", unload);
      socket?.close();
      seat.destroy();
      awareness.destroy();
      doc.destroy();
    },
  };
}

function awarenessMessage(update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(encoder, update);
  return encoding.toUint8Array(encoder);
}
