import { createSignal, type Accessor } from "solid-js";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ABOUT, MEASURES, PARTS, PICKS, PROPOSALS, SCREENS, STICKERS, boundScreen, canvasView, partKey, type CanvasPresence, type DesignPart, type Focus, type DesignPick, type Proposal, type Screen, type ScreenMeasure, type Sticker } from "~/canvasData";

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
  readonly proposals: Accessor<ReadonlyArray<Proposal>>;
  readonly screens: Accessor<ReadonlyArray<Screen>>;
  /** The parts the screens share. */
  readonly parts: Accessor<ReadonlyArray<DesignPart>>;
  /** Everyone else on the canvas, people and AIs. */
  readonly others: Accessor<ReadonlyArray<Present>>;
  readonly connected: Accessor<boolean>;
  /** How a screen came out, as some page measured it. */
  readonly measureOf: (screenId: string) => ScreenMeasure | undefined;
  /** Says how a screen came out, for the AI that drew it and everyone else. */
  readonly measure: (screenId: string, measure: ScreenMeasure) => void;
  /** Puts a proposal and screens on the canvas, as one change. */
  readonly draw: (proposal: Proposal | null, screens: ReadonlyArray<Screen>) => void;
  /** Writes a shared part, or changes it. */
  readonly putPart: (part: DesignPart) => void;
  /** What people like on the canvas and what they do not. */
  readonly stickers: Accessor<ReadonlyArray<Sticker>>;
  readonly putSticker: (sticker: Sticker) => void;
  readonly takeSticker: (id: string) => void;
  /** Each person's pick. */
  readonly picks: Accessor<ReadonlyArray<DesignPick>>;
  /** A person's pick, under their key; null takes it back. */
  readonly putPick: (who: string, pick: DesignPick | null) => void;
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
  const proposalMap = doc.getMap<Proposal>(PROPOSALS);
  const screenMap = doc.getMap<Screen>(SCREENS);
  const measureMap = doc.getMap<ScreenMeasure>(MEASURES);
  const partMap = doc.getMap<DesignPart>(PARTS);
  const stickerMap = doc.getMap<Sticker>(STICKERS);
  const pickMap = doc.getMap<DesignPick>(PICKS);
  const aboutMap = doc.getMap<string>(ABOUT);
  const [picks, setPicks] = createSignal<ReadonlyArray<DesignPick>>([]);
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
        [...proposalMap.values()],
        [...screenMap.values()],
        [...partMap.entries()].map(([key, part]) => ({ ...part, id: part.id ?? key })),
      ),
    );
  proposalMap.observe(read);
  screenMap.observe(read);
  partMap.observe(read);
  stickerMap.observe(() => setStickers([...stickerMap.values()]));
  pickMap.observe(() => setPicks([...pickMap.values()]));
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
    proposals: () => view().proposals,
    screens: () => view().screens,
    parts: () => view().parts,
    measureOf: (screenId) => measureMap.get(screenId),
    measure: (screenId, measure) => measureMap.set(screenId, measure),
    draw: (proposal, screens) =>
      doc.transact(() => {
        if (proposal) proposalMap.set(proposal.id, proposal);
        for (const screen of screens) screenMap.set(screen.id, boundScreen(screen, view().parts));
      }),
    putPart: (part) => partMap.set(part.id ?? partKey(part.name), part),
    stickers,
    putSticker: (sticker) => stickerMap.set(sticker.id, sticker),
    takeSticker: (id) => stickerMap.delete(id),
    picks,
    putPick: (who, pick) => (pick ? pickMap.set(who, pick) : pickMap.delete(who)),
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
