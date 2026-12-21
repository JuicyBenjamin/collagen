import { Schema } from "effect";
import { Conversation } from "./acting";
import { DraftComment, ReviewComment, ReviewContext } from "./review";
import { GoalAnswer, Ticket } from "./ticket";
import { DesignAt, LoggedDecision } from "./taskLog";
import { NoteTurn, SteeringNote } from "./note";
import { AclEntry } from "./acl";
import { DeviceEntry } from "./devices";

// Wire + persisted shapes. Everything that crosses a process boundary
// (swarm frames, state files) is Schema-validated at the edge.

export const SharedProject = Schema.Struct({
  name: Schema.String,
  path: Schema.String,
});
export type SharedProject = typeof SharedProject.Type;

/** What each peer broadcasts about itself in a room. */
export const AiStatus = Schema.Literals(["ok", "unauthenticated", "missing", "unknown"]);
export type AiStatus = typeof AiStatus.Type;

/** The wire protocol this build speaks. Bump on any change to frames, log
 *  entries or the view layout; peers show a mismatch instead of silently
 *  dropping each other's frames.
 *
 *  One version at a time: this is an alpha, and nothing here carries a path
 *  for an older build's shapes. A peer on another version is told to update,
 *  not accommodated.
 *
 *  Once per release: it is main's (the released) version, or one past it —
 *  every change on the way to the next release shares that one bump, however
 *  many there are. `pnpm lint` checks it (scripts/check-protocol.mjs). */
export const PROTOCOL_VERSION = "16";

/** A job collagen runs for someone on a ticket of the room, as the sender
 *  shares it while it runs: what kind, how far it says it is, since when.
 *  Live in the profile only — never on the log. */
export const RunningJob = Schema.Struct({
  ticketId: Schema.String,
  kind: Schema.String,
  step: Schema.optional(Schema.Finite),
  of: Schema.optional(Schema.Finite),
  doing: Schema.optional(Schema.String),
  since: Schema.Finite,
});
export type RunningJob = typeof RunningJob.Type;

export const SharedProfile = Schema.Struct({
  name: Schema.String,
  /** PROTOCOL_VERSION of the sender. */
  protocol: Schema.String,
  ai: Schema.NullOr(Schema.String),
  /** Whether the peer's preferred agent CLI is actually usable — visible to
   *  the whole room so "claude-code (unauthenticated)" is no surprise. */
  aiStatus: AiStatus,
  projects: Schema.Array(SharedProject),
  /** Connected to this room but working in another one: present for
   *  messages, not counted as online, nothing auto-runs for them. */
  away: Schema.Boolean,
  /** the jobs running for the sender on this room's tickets — what those
   *  waiting on them see. Optional: an older build sends none and reads past it. */
  running: Schema.optional(Schema.Array(RunningJob)),
  /** what waits on the sender by hand, on this room's tickets: an ask their
   *  steering left to them (a question about their review) — so the asker
   *  sees it waits on a person, not on nothing */
  awaiting: Schema.optional(Schema.Array(Schema.Struct({ ticketId: Schema.String, what: Schema.String }))),
});
export type SharedProfile = typeof SharedProfile.Type;

export const Peer = Schema.Struct({
  ...SharedProfile.fields,
  key: Schema.String,
});
export type Peer = typeof Peer.Type;

/** A review asked of someone's work that has no review ticket yet: the
 *  branch or pull request it is about. The author's collagen answers it by
 *  filing the ticket (cli ReviewRequests); a review the asker already wrote
 *  stays on the asker's machine and goes on the ticket once it is filed, so
 *  only `written` travels. */
export const ReviewAsk = Schema.Struct({
  id: Schema.String,
  branch: Schema.optional(Schema.String),
  link: Schema.optional(Schema.String),
  /** the asker sent a review of their own: it goes on the ticket as their take */
  written: Schema.optional(Schema.Boolean),
});
export type ReviewAsk = typeof ReviewAsk.Type;

/** How far a review ask has come, as the author's collagen tells the asker:
 *  waiting on the author, asking them, filing, filed (with the ticket),
 *  declined, or unsure which conversation holds the work. */
export const ReviewAskStage = Schema.Literals(["waiting", "asking", "filing", "filed", "declined", "unsure"]);
export type ReviewAskStage = typeof ReviewAskStage.Type;

export const ReviewAskStatus = Schema.Struct({
  id: Schema.String,
  stage: ReviewAskStage,
  ticketId: Schema.optional(Schema.String),
});
export type ReviewAskStatus = typeof ReviewAskStatus.Type;

/** Lines a question is about, in one file of a review's diff: a removed
 *  line by its old number, any other by its new one. */
export const QuestionLines = Schema.Struct({
  file: Schema.String,
  from: Schema.Struct({ line: Schema.Finite, side: Schema.Literals(["LEFT", "RIGHT"]) }),
  to: Schema.Struct({ line: Schema.Finite, side: Schema.Literals(["LEFT", "RIGHT"]) }),
  /** the lines as the diff shows them */
  text: Schema.String,
});
export type QuestionLines = typeof QuestionLines.Type;

/** A question about a review that its decisions do not answer, asked of the
 *  author's AI from a reader's chat on the review page (cli ReviewQuestions):
 *  the author's collagen answers it from the conversation the work was done
 *  in, as their steering allows. */
export const ReviewQuestion = Schema.Struct({
  id: Schema.String,
  ticketId: Schema.String,
  question: Schema.String,
  lines: Schema.optional(QuestionLines),
  /** the commit the reader's page showed */
  commit: Schema.optional(Schema.String),
  /** not one question but every reason the review is missing: the author's
   *  collagen finds the gaps and its AI fills each one on the review's decisions */
  missing: Schema.optional(Schema.Boolean),
  /** not a question but a request for the review's Visual: the author's AI draws it, as their steering says */
  visual: Schema.optional(Schema.Boolean),
});
export type ReviewQuestion = typeof ReviewQuestion.Type;

/** How a question about a review has come, as the author's collagen tells
 *  the asker: waiting on the author, asking them, being answered, answered
 *  (with the answer), declined, or being addressed (it found a flaw, and the
 *  conversation that built the work is fixing it). */
export const ReviewQuestionStage = Schema.Literals(["waiting", "asking", "answering", "answered", "declined", "addressing"]);
export type ReviewQuestionStage = typeof ReviewQuestionStage.Type;

export const ReviewAnswer = Schema.Struct({
  id: Schema.String,
  ticketId: Schema.String,
  stage: ReviewQuestionStage,
  answer: Schema.optional(Schema.String),
  /** what the answer found wrong, when it found something */
  flaw: Schema.optional(Schema.String),
  /** why it waits, when it cannot be answered for now: the author has not
   *  chosen their answering steering, it is never, or no conversation of
   *  theirs did the work — the asker's AI then offers its own reading */
  why: Schema.optional(Schema.Literals(["not-chosen", "never", "no-conversation"])),
});
export type ReviewAnswer = typeof ReviewAnswer.Type;

/** A reader's AI's guess at why the code is the way it is, when the author
 *  could not answer: the author's collagen adds it to their review's decisions as
 *  a guess, for them (or their AI) to confirm, correct or reject. `id` is the
 *  question it guesses at. */
export const ReviewGuess = Schema.Struct({
  id: Schema.String,
  ticketId: Schema.String,
  what: Schema.String,
  /** what in the code or the decisions points there */
  basis: Schema.String,
  confidence: Schema.Literals(["high", "medium", "low"]),
});
export type ReviewGuess = typeof ReviewGuess.Type;

/** A directed message from one peer to another within a room. */
export const RoomMessage = Schema.Struct({
  id: Schema.String,
  /** Conversation key — deterministic per peer-pair|project (symmetric), so
   *  replies continue in the same AI session on both sides. */
  threadId: Schema.String,
  from: Schema.String, // sender pubkey (hex)
  fromName: Schema.String,
  /** Recipient pubkey (hex) — messages live on the room's shared log, so the
   *  record itself says who it is for. */
  to: Schema.String,
  project: Schema.String,
  intent: Schema.String,
  findings: Schema.String,
  ts: Schema.Finite,
  /** Set when the message weighs in on a ticket — anyone in the room may,
   *  asked or not; the ticket's page gathers these. */
  ticketId: Schema.optional(Schema.String),
  /** Which of the sender's agents wrote it (Claude Code, Codex …); absent
   *  when the person did, or nobody knows. Attribution: the words are still
   *  the sender's. */
  agent: Schema.optional(Schema.String),
  /** Which of that agent's conversations wrote it, when the harness said. */
  conversation: Schema.optional(Conversation),
  /** A review asked of the recipient's work (see ReviewAsk). Written once,
   *  never rewritten, so an older build reads the message as plain text. */
  reviewAsk: Schema.optional(ReviewAsk),
  /** How far a review ask the recipient made has come (see ReviewAskStatus). */
  reviewStatus: Schema.optional(ReviewAskStatus),
  /** A question about the recipient's review (see ReviewQuestion). Written
   *  once, never rewritten: an older build reads it as plain text. */
  reviewQuestion: Schema.optional(ReviewQuestion),
  /** How a question the recipient asked has come (see ReviewAnswer). */
  reviewAnswer: Schema.optional(ReviewAnswer),
  /** A reader's AI's guess at a reason the recipient's review does not give (see ReviewGuess). */
  reviewGuess: Schema.optional(ReviewGuess),
});
export type RoomMessage = typeof RoomMessage.Type;

export const ProfileFrame = Schema.Struct({
  kind: Schema.Literal("profile"),
  profile: SharedProfile,
  /** a peer's first greeting in this room since it (re)joined: whoever
   *  already knew it starts over with it — greets back and says where the
   *  log is — since it holds nothing from before. Absent on a greeting
   *  answered, and from builds before it (read as today). */
  hello: Schema.optional(Schema.Literal(true)),
});
/** "This room's log is this Autobase" — sent in the greet by anyone who knows. */
export const LogInfoFrame = Schema.Struct({
  kind: Schema.Literal("log-info"),
  key: Schema.String,
  /** How many members that log has — lets two sides that each started a log
   *  agree on which one to keep (a log nobody else is on yields). */
  members: Schema.Finite,
  /** The log is encrypted: knowing where it is opens nothing. Whoever hears
   *  this without the key that reads it leaves it be — a member follows the
   *  room there from its old log, a newcomer comes with an invite. */
  encrypted: Schema.optional(Schema.Literal(true)),
});
/** "Admit my writer core to the room's log" — a joiner asks a member. */
export const JoinLogFrame = Schema.Struct({
  kind: Schema.Literal("join-log"),
  writer: Schema.String,
});
/** "Let me in with this invite" — a newcomer to a member, proving it holds
 *  the invite's secret (invite.ts proveInvite, bound to its identity). */
export const RedeemFrame = Schema.Struct({
  kind: Schema.Literal("redeem"),
  inviteId: Schema.String,
  proof: Schema.String,
});
/** The room's keys, to a newcomer just let in (or a member who lost them):
 *  where its log is and the key that reads it. Only ever over a connection,
 *  never on the log. */
export const KeysFrame = Schema.Struct({
  kind: Schema.Literal("keys"),
  logKey: Schema.String,
  encryptionKey: Schema.String,
});
/** "Let in once someone allowed to says so" — a redeem heard, waiting on approval: the room's name, and nothing else. */
export const WaitingFrame = Schema.Struct({
  kind: Schema.Literal("waiting"),
  inviteId: Schema.String,
  room: Schema.String,
});

/** "Not with that invite" — why a redeem was turned down. */
export const RefusedFrame = Schema.Struct({
  kind: Schema.Literal("refused"),
  inviteId: Schema.String,
  why: Schema.String,
});

/** The actions a driven peer can be asked to perform. One list, so a tool
 *  that offers them cannot fall behind the union below: `drive-peer` takes
 *  this as its `action` and dispatches over it exhaustively. */
export const DriveActionKind = Schema.Literals(["send-message", "create-ticket", "settle-step", "post-review"]);
export type DriveActionKind = typeof DriveActionKind.Type;

/** Remote-control for end-to-end testing: asks a peer to perform an action
 *  as itself. Only peers running a mock AI obey (the receiver enforces it) —
 *  a real user can't be puppeted. Every member's `kind` comes from
 *  `DriveActionKind`. */
export const DriveAction = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("send-message"),
    project: Schema.String,
    intent: Schema.String,
    findings: Schema.String,
    ticketId: Schema.optional(Schema.String),
  }),
  Schema.Struct({
    kind: Schema.Literal("create-ticket"),
    project: Schema.String,
    goal: Schema.String,
    steps: Schema.Array(
      Schema.Struct({
        intent: Schema.String,
        description: Schema.String,
        /** true: the driven (mock) peer owns the step; false: the requester. */
        mine: Schema.Boolean,
      }),
    ),
  }),
  Schema.Struct({
    kind: Schema.Literal("settle-step"),
    ticketId: Schema.String,
    stepId: Schema.String,
    result: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("post-review"),
    ticketId: Schema.String,
    result: Schema.String,
    /** true: the review asks for changes, as post-review's own `failed` does. */
    failed: Schema.optional(Schema.Boolean),
  }),
]);
export type DriveAction = typeof DriveAction.Type;

export const DriveFrame = Schema.Struct({
  kind: Schema.Literal("drive"),
  action: DriveAction,
});

/** "Send me your agent's conversation on these threads" — a diagnostic ask
 *  from a peer. Kept on the receiving machine until its person says to hand
 *  it over: the one thing here nobody on that side asked for. Direct and
 *  ephemeral: never on the shared log. */
export const TranscriptRequestFrame = Schema.Struct({
  kind: Schema.Literal("transcript-request"),
  requestId: Schema.String,
  /** What the threads belong to, for the folder it is saved under. */
  subject: Schema.String,
  threadIds: Schema.Array(Schema.String),
});

/** One agent conversation slice, handed over because its person said so.
 *  `data` is the session file's lines from `since` on, gzip + base64. */
export const TranscriptFrame = Schema.Struct({
  kind: Schema.Literal("transcript"),
  requestId: Schema.String,
  subject: Schema.String,
  threadId: Schema.String,
  ai: Schema.String,
  sessionId: Schema.String,
  since: Schema.Finite,
  entries: Schema.Finite,
  data: Schema.String,
});

/** What makes an attached file a transcript: whose conversation, which
 *  agent, which thread / session, how much — its meta file, in short. */
export const TranscriptInfo = Schema.Struct({
  from: Schema.String,
  ai: Schema.String,
  threadId: Schema.String,
  sessionId: Schema.String,
  entries: Schema.Finite,
  since: Schema.Finite,
  /** The subject it was first collected under. */
  origin: Schema.String,
});
export type TranscriptInfo = typeof TranscriptInfo.Type;

/** A file someone holds, as they pick it to attach: the path is the holder's
 *  own and never leaves the machine (the log gets an Attachment). */
export const AttachItem = Schema.Struct({
  file: Schema.String,
  name: Schema.String,
  bytes: Schema.Finite,
  mime: Schema.String,
  transcript: Schema.optional(TranscriptInfo),
});
export type AttachItem = typeof AttachItem.Type;

/** A file attached to a ticket — a screenshot, a document, a transcript — as
 *  the reference on the room's log, so everyone sees it is there whether or
 *  not the holder is online. The file itself stays with the holder until a
 *  member fetches it (both online). */
export const Attachment = Schema.Struct({
  id: Schema.String,
  ticketId: Schema.String,
  /** Who holds the file (key) and their name at the time. */
  holder: Schema.String,
  holderName: Schema.String,
  name: Schema.String,
  bytes: Schema.Finite,
  mime: Schema.String,
  /** Why it is here, in the holder's words. */
  note: Schema.optional(Schema.String),
  /** Present when the file is an agent's conversation. */
  transcript: Schema.optional(TranscriptInfo),
  attachedAt: Schema.Finite,
});
export type Attachment = typeof Attachment.Type;

/** "Send me attachment X" — to its holder, when both are online. */
export const FetchAttachmentFrame = Schema.Struct({
  kind: Schema.Literal("fetch-attachment"),
  attachmentId: Schema.String,
});
export type FetchAttachmentFrame = typeof FetchAttachmentFrame.Type;

/** The file, to the one who asked: its bytes gzipped, base64. */
export const AttachmentFrame = Schema.Struct({
  kind: Schema.Literal("attachment"),
  attachmentId: Schema.String,
  data: Schema.String,
});
export type AttachmentFrame = typeof AttachmentFrame.Type;

/** One of a canvas's live messages, member to member: a Yjs sync or
 *  awareness message as y-websocket frames them (cli services/Canvases),
 *  base64. Each collagen keeps its own copy of the room's canvases and
 *  syncs it with every member present; the canvas's name rides along, so
 *  a canvas made elsewhere is known by the first message that names it. */
export const CanvasFrame = Schema.Struct({
  kind: Schema.Literal("canvas"),
  canvas: Schema.String,
  name: Schema.String,
  createdAt: Schema.String,
  message: Schema.String,
});
export type CanvasFrame = typeof CanvasFrame.Type;

/** Ephemeral frames — what is said connection-to-connection and not
 *  remembered: presence, log bootstrap, remote control, transcripts.
 *  Everything that must outlive a connection (messages, tickets, the room
 *  name, membership) is a LogOp on the room's shared log instead. */
/** Two devices becoming one person (Person.ts). Each side must have been told
 *  to by its own person, naming the other, or its frames are not heard. */
/** "I want to become one of your devices" — the device taking an identity on, to the one sharing it. */
export const IdentityWantFrame = Schema.Struct({ kind: Schema.Literal("identity-want") });
/** "Become one of this person's devices" — the parent, to the device it shares with. */
export const IdentityOfferFrame = Schema.Struct({ kind: Schema.Literal("identity-offer"), person: Schema.String });
/** "I do" — with the device's own signed consent (devices.ts signConsent) and what it is called. */
export const IdentityTakeFrame = Schema.Struct({
  kind: Schema.Literal("identity-take"),
  person: Schema.String,
  consent: Schema.String,
  name: Schema.String,
  /** the device came with a device code (deviceCode.ts): which one, and its proof that it holds it */
  code: Schema.optional(Schema.Struct({ id: Schema.String, proof: Schema.String })),
});
/** The person's own log, for the device just taken in: its key and the key that reads it, sealed for that device. */
export const IdentityKeysFrame = Schema.Struct({ kind: Schema.Literal("identity-keys"), person: Schema.String, sealed: Schema.String });
/** "Let my writer core into our log" — one of a person's devices to another. */
export const PersonJoinFrame = Schema.Struct({ kind: Schema.Literal("person-join"), writer: Schema.String });

/** "Come in with this" — a member, to someone on the room's topic who holds
 *  no invite: an invite made for them, to use as if it had been sent. */
export const InviteFrame = Schema.Struct({ kind: Schema.Literal("invite"), text: Schema.String });

export const Frame = Schema.Union([InviteFrame, IdentityWantFrame, IdentityOfferFrame, IdentityTakeFrame, IdentityKeysFrame, PersonJoinFrame, ProfileFrame, LogInfoFrame, JoinLogFrame, RedeemFrame, KeysFrame, RefusedFrame, WaitingFrame, DriveFrame, TranscriptRequestFrame, TranscriptFrame, FetchAttachmentFrame, AttachmentFrame, CanvasFrame]);
export type TranscriptRequestFrame = typeof TranscriptRequestFrame.Type;
export type TranscriptFrame = typeof TranscriptFrame.Type;
export type Frame = typeof Frame.Type;

/** One entry on a room's Autobase log. Applied deterministically by every
 *  member into the room's view (see RoomLog). */
/** Every entry carries the PROTOCOL_VERSION of the build that wrote it
 *  (`append` stamps it; entries from before protocol 5 have none). A reader
 *  on an OLDER build leaves a newer entry alone — not applied, not evicted —
 *  so a room with mixed builds loses nothing; the older side is told to
 *  update. Without this, "unreadable" meant "evict", and a new ticket kind
 *  would have been wiped by the first peer who had not updated yet.
 *  `replays` names the raw `unseen/…` row an entry was replayed from, so
 *  apply removes exactly that row, and only once the entry applied. */
/** An invite on the room's log: the public half of its secret (the secret
 *  itself only ever travels in the invite text). */
export const InviteRecord = Schema.Struct({
  id: Schema.String,
  publicKey: Schema.String,
  /** who made it */
  by: Schema.String,
  /** when it lapses (ms) */
  expires: Schema.Finite,
  ts: Schema.Finite,
});
export type InviteRecord = typeof InviteRecord.Type;

export const LogOp = Schema.Union([
  /** Admit a writer core to the log (any member may append this). */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("add-writer"), key: Schema.String }),
  /** A member introducing itself (so names resolve even while offline). */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("member"), key: Schema.String, name: Schema.String, ts: Schema.Finite }),
  /** The full ticket record; the view merges it with what it holds. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("ticket"), ticket: Ticket }),
  /** The room's shared name — last writer wins by ts. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("rename"), name: Schema.String, ts: Schema.Finite }),
  /** A directed message; room-visible, delivered to `msg.to` whenever they read the log. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("msg"), msg: RoomMessage }),
  /** A file attached to a ticket (the reference; the holder keeps the file). */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("attachment"), attachment: Attachment }),
  /** The decisions behind a review ticket's change — its author is its only writer,
   *  so the later ts wins (an amendment carries the whole record). */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("review"), review: ReviewContext }),
  /** A comment on a review's code — written once by its author, never
   *  changed: the first write of an id stands. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("comment"), comment: ReviewComment }),
  /** A signed act about who may do what in the room (acl.ts) — kept in log order, once per id. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("acl"), entry: AclEntry }),
  /** A signed act about whose device a key is (devices.ts) — kept in the same order as the acl acts, once per id. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("device"), entry: DeviceEntry }),
  /** A steering note on a project — written once by its id; what changes it is turns. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("note"), note: SteeringNote }),
  /** One act on a steering note (change, comment, retire, restore, miss, keep) — the first write of an id stands. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("note-turn"), turn: NoteTurn }),
  /** An invite someone made: the public half of its secret, who made it and
   *  when it lapses. The first write of an id stands. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("invite"), invite: InviteRecord }),
  /** An invite used: who it let in. The first use stands, so it lets in one. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("redeemed"), id: Schema.String, identity: Schema.String, by: Schema.String, ts: Schema.Finite }),
  /** The room moved to a new, encrypted log: its key, and its encryption key
   *  sealed for each member's identity (invite.ts sealFor). The first move
   *  stands, so two members moving at once end in one room. */
  Schema.Struct({ protocol: Schema.optional(Schema.String), replays: Schema.optional(Schema.String), op: Schema.Literal("moved"), to: Schema.String, sealed: Schema.Record(Schema.String, Schema.String), by: Schema.String, ts: Schema.Finite }),
  /** The migration. The log is append-only, so a record written by a build
   *  that spoke another protocol version cannot be rewritten — this is how it
   *  stops being part of the room instead: the rows it left in the view are
   *  dropped. Recorded on the log, so every member applies the same cleanup
   *  and the room converges clean rather than each side hiding its own mess. */
  Schema.Struct({
    replays: Schema.optional(Schema.String),
    op: Schema.Literal("evict"),
    keys: Schema.Array(Schema.String),
    /** Who did the evicting and why — the log keeps its own history. */
    protocol: Schema.String,
    reason: Schema.String,
    ts: Schema.Finite,
  }),
]);
export type LogOp = typeof LogOp.Type;

/** What an `evict` may remove: room records only, never the room's meta. */
export const EVICTABLE = /^(ticket|review|attachment|comment|note|note-turn|acl|msg|member)\//;

/** A member as recorded on the log. */
export const Member = Schema.Struct({
  key: Schema.String,
  name: Schema.String,
  ts: Schema.Finite,
});
export type Member = typeof Member.Type;

/** What actually crosses a connection: a frame addressed to one room. One
 *  connection per peer carries every room the two of you share, so each
 *  frame names its room by topic (the hex of the swarm topic — knowing it
 *  reveals nothing about other rooms, and only rooms the peer was discovered
 *  in are ever mentioned to them). */
export const Envelope = Schema.Struct({
  topic: Schema.String,
  frame: Frame,
});
export type Envelope = typeof Envelope.Type;

/** Wire codec: JSON string <-> validated Envelope. */
export const EnvelopeFromJson = Schema.fromJsonString(Envelope);

export const Bootstrap = Schema.Array(
  Schema.Struct({ host: Schema.String, port: Schema.Finite }),
);
export type Bootstrap = typeof Bootstrap.Type;

/** A user-owned project (a local repo/codebase the user's agent works on). */
export const Project = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  path: Schema.String,
});
export type Project = typeof Project.Type;

/** A conversation the user's own agent session has claimed: new messages on
 *  the thread resume that session (via the agent CLI's resume mechanism)
 *  instead of queueing. */
export const AdoptedThread = Schema.Struct({
  ai: Schema.String,
  sessionId: Schema.String,
  /** When it was adopted — a transcript handed over on request starts here,
   *  never earlier: the session may hold unrelated work before that. */
  since: Schema.optional(Schema.Finite),
});
export type AdoptedThread = typeof AdoptedThread.Type;

/** Something that goes out of this machine, as data — so what went can be
 *  shown, and kept across a restart. A message names its peer (resolved as it
 *  is sent); a ticket is the full record; a settle names the step and the
 *  result. */
export const Outgoing = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("message"),
    peer: Schema.String,
    project: Schema.String,
    intent: Schema.String,
    findings: Schema.String,
    ticketId: Schema.optional(Schema.String),
    /** a review asked of the peer's work (request-review) */
    reviewAsk: Schema.optional(ReviewAsk),
    /** a question about the peer's review (ask-author) */
    reviewQuestion: Schema.optional(ReviewQuestion),
    /** a guess at a reason the peer's review does not give */
    reviewGuess: Schema.optional(ReviewGuess),
  }),
  Schema.Struct({ kind: Schema.Literal("ticket"), ticket: Ticket }),
  /** A review ticket: the record and the decisions behind the change, together —
   *  one thing, since the review context quotes how THEY steered the work. `ticket` is absent on an amendment to
   *  a review that is already on the log. */
  Schema.Struct({
    kind: Schema.Literal("review"),
    ticket: Schema.optional(Ticket),
    review: ReviewContext,
  }),
  /** A review your user read and wants on the ticket — theirs, whether or not
   *  they were the one asked (see p2p postReview). */
  Schema.Struct({
    kind: Schema.Literal("post-review"),
    ticketId: Schema.String,
    findings: Schema.String,
    failed: Schema.Boolean,
    /** words with no verdict: neither approves nor asks for changes */
    comment: Schema.optional(Schema.Boolean),
    /** an investigation's take: what it found, goal by goal */
    answers: Schema.optional(Schema.Array(GoalAnswer)),
    /** a self-review: the author's own AI's reading of their review, posted
     *  by its job on a step of its own, never as their verdict (p2p postSelfReview) */
    selfReview: Schema.optional(Schema.Boolean),
  }),
  Schema.Struct({
    kind: Schema.Literal("settle"),
    ticketId: Schema.String,
    stepId: Schema.String,
    result: Schema.String,
    failed: Schema.Boolean,
  }),
  /** Decisions put on a task's log as the work happens (p2p logDecision):
   *  their words, and the code and design collagen attached. */
  Schema.Struct({
    kind: Schema.Literal("log"),
    ticketId: Schema.String,
    decisions: Schema.Array(LoggedDecision),
  }),
  /** A step nobody has, taken by the person: theirs from then on (p2p takeStep). */
  Schema.Struct({
    kind: Schema.Literal("take"),
    ticketId: Schema.String,
    stepId: Schema.String,
  }),
  /** The author closes their ticket: off the lists, on the log, steps as they were. */
  Schema.Struct({
    kind: Schema.Literal("close"),
    ticketId: Schema.String,
    reason: Schema.optional(Schema.String),
    /** how it ended — counted done in its epic, or out of its progress */
    outcome: Schema.optional(Schema.Literals(["done", "dropped"])),
  }),
  /** Tickets put into an epic, moved to another, or taken out (`epic`
   *  null) — anyone's to do; `goal` is the epic's, for the record. */
  Schema.Struct({
    kind: Schema.Literal("epic-move"),
    ticketIds: Schema.Array(Schema.String),
    epic: Schema.NullOr(Schema.String),
    goal: Schema.String,
    /** the epic's title when this was sent, the name the outbox shows it by */
    name: Schema.optional(Schema.String),
    /** kept in the epic but out of its progress (or, false, counted again) */
    excluded: Schema.optional(Schema.Boolean),
  }),
  /** The order an epic's tickets are read in — anyone's to set; gates nothing. */
  Schema.Struct({
    kind: Schema.Literal("epic-order"),
    epicId: Schema.String,
    goal: Schema.String,
    /** the epic's title when this was sent, the name the outbox shows it by */
    name: Schema.optional(Schema.String),
    ticketIds: Schema.Array(Schema.String),
  }),
  /** An epic closed or reopened — anyone's to do, with its reason. */
  Schema.Struct({
    kind: Schema.Literal("epic-turn"),
    epicId: Schema.String,
    closed: Schema.Boolean,
    reason: Schema.optional(Schema.String),
  }),
  /** Attach files you hold to a ticket: references go on the log; the files
   *  go to members who fetch them while you are online. */
  Schema.Struct({
    kind: Schema.Literal("attach"),
    ticketId: Schema.String,
    goal: Schema.String,
    items: Schema.Array(AttachItem),
    note: Schema.optional(Schema.String),
  }),
  /** Hand a peer the agent's conversation on one thread, from adoption on. */
  Schema.Struct({
    kind: Schema.Literal("transcript"),
    requestId: Schema.String,
    subject: Schema.String,
    /** The requester's key — the file goes to them alone. */
    requester: Schema.String,
    threadId: Schema.String,
    ai: Schema.String,
    sessionId: Schema.String,
    since: Schema.Finite,
  }),
]);
export type Outgoing = typeof Outgoing.Type;

/** A peer has asked for your agent's conversation on one thread. Kept as
 *  data, not answered: a transcript is your session, so it leaves only when
 *  you tell your agent to hand it over (see cli Transcripts). */
export const TranscriptAsk = Schema.Struct({
  roomId: Schema.String,
  requestId: Schema.String,
  subject: Schema.String,
  /** The asker's key — the file goes to them alone. */
  requester: Schema.String,
  /** Their name when they asked, for the line the person reads. */
  requesterName: Schema.String,
  threadId: Schema.String,
  ai: Schema.String,
  sessionId: Schema.String,
  since: Schema.Finite,
  ts: Schema.Finite,
});
export type TranscriptAsk = typeof TranscriptAsk.Type;

/** One thing that went out (or is going out this instant): where it went and
 *  how it is shown. */
export const Proposal = Schema.Struct({
  id: Schema.String,
  roomId: Schema.String,
  /** Who it goes to, by name (a peer, the step owners, or the ticket's creator). */
  to: Schema.String,
  /** One line: project · intent, or the ticket goal. */
  title: Schema.String,
  ts: Schema.Finite,
  outgoing: Outgoing,
  /** Which agent sent it (Claude Code, Codex …); absent when the person did. */
  agent: Schema.optional(Schema.String),
  /** Which of its conversations, when the harness said. */
  conversation: Schema.optional(Conversation),
});
export type Proposal = typeof Proposal.Type;

/** What one of the person's AI conversations has worked on here: the
 *  threads it wrote on and the tickets it acted on, newest last — and how
 *  to reach it, and the tickets it said it wants to hear about. Local,
 *  never broadcast (cli lib/worked, lib/reach). What it worked on is
 *  delivered to it only when the person's delivery steering lets it. */
export const Worked = Schema.Struct({
  conversation: Conversation,
  threads: Schema.Array(Schema.String),
  tickets: Schema.Array(Schema.String),
  /** when it last acted */
  last: Schema.Finite,
  /** Claude Code: the session's messaging socket, as last seen on one of its calls */
  socket: Schema.optional(Schema.String),
  /** tickets its person said yes to hearing about here (watch-ticket) */
  watching: Schema.optional(Schema.Array(Schema.String)),
});
export type Worked = typeof Worked.Type;

/** A task one of the person's AI conversations is doing: the work it logs
 *  decisions to, and what collagen keeps to attach their references — the
 *  working tree as it stood at the last decision (or the start), and the
 *  part of a design the conversation last read or drew. Local, one per
 *  conversation (cli lib/taskLog). */
export const OpenTask = Schema.Struct({
  room: Schema.String,
  ticket: Schema.String,
  step: Schema.optional(Schema.String),
  /** the project's folder here; absent when it is not shared from here, and the code is not read */
  path: Schema.optional(Schema.String),
  /** the git tree the next decision's code is measured from */
  tree: Schema.optional(Schema.String),
  design: Schema.optional(DesignAt),
  since: Schema.Finite,
});
export type OpenTask = typeof OpenTask.Type;

/** The jobs collagen runs an AI for, each with a model the person may choose. */
export const JobKind = Schema.Literals(["wake", "research", "investigation", "filing", "answering", "chat", "guidance", "selfReview"]);
export type JobKind = typeof JobKind.Type;

/** A model run collagen made itself, in the person's name (cli AgentRunner,
 *  Jobs): a courier waking a conversation, a research job. Its tokens and cost as the run reported
 *  them — collagen's own spend, beside what its words cost the agents. Local. */
export const OwnRun = Schema.Struct({
  at: Schema.Finite,
  /** the harness that ran it */
  harness: Schema.String,
  /** what it was for */
  why: JobKind,
  model: Schema.optional(Schema.String),
  inputTokens: Schema.Finite,
  outputTokens: Schema.Finite,
  /** in US dollars, as the harness estimates it; absent when it did not say */
  costUsd: Schema.optional(Schema.Finite),
  /** the steering level that let it run: act or auto, the person's steering
   *  started it; ask or never, their yes to this one did; absent in runs
   *  recorded before it was kept */
  level: Schema.optional(Schema.Literals(["never", "ask", "act", "auto"])),
});
export type OwnRun = typeof OwnRun.Type;

/** A job collagen was asked to run and has not finished (cli Jobs): what it
 *  asks of which AI, kept so a restart picks the queue up where it was. A
 *  job that was running when collagen stopped starts again. Local. */
export const QueuedJob = Schema.Struct({
  id: Schema.String,
  kind: JobKind,
  ticketId: Schema.String,
  /** the room's ticket it works on, when `ticketId` names the ask it answers instead (a question, a review request) */
  onTicket: Schema.optional(Schema.String),
  title: Schema.String,
  harness: Schema.String,
  model: Schema.optional(Schema.String),
  queuedAt: Schema.Finite,
  prompt: Schema.String,
  cwd: Schema.String,
  /** whose doing started it: the person's, or another's investigation that
   *  reached them (their steering for others' then let it run) */
  cause: Schema.optional(Schema.Literals(["mine", "others"])),
  /** an investigation's goals this run answers (absent: the whole of it) */
  goals: Schema.optional(Schema.Array(Schema.String)),
  /** one by one: the run that must finish before this one starts */
  after: Schema.optional(Schema.String),
  /** what the person wants to know, in their words */
  ask: Schema.optional(Schema.String),
  /** the room it was asked in — its steering is that room's */
  roomId: Schema.optional(Schema.String),
  /** folders outside its own it may read (a filing job: the conversation copied out for it) */
  reads: Schema.optional(Schema.Array(Schema.String)),
});
export type QueuedJob = typeof QueuedJob.Type;

/** A review someone asked of the person's work, as their collagen handles
 *  it (cli ReviewRequests): who asked, about what, and how far it has come.
 *  Kept until it is filed or declined, so a restart and an offline spell
 *  lose nothing. Local. */
export const ReviewAskHeld = Schema.Struct({
  roomId: Schema.String,
  id: Schema.String,
  /** the asker's key and name */
  from: Schema.String,
  fromName: Schema.String,
  project: Schema.String,
  /** the thread between the two, where the ask came and its news goes */
  threadId: Schema.String,
  branch: Schema.optional(Schema.String),
  link: Schema.optional(Schema.String),
  written: Schema.optional(Schema.Boolean),
  stage: Schema.Literals(["new", "waiting", "asking", "filing", "filed", "declined", "unsure"]),
  ticketId: Schema.optional(Schema.String),
  /** the conversations the work was found in, the one at the top first */
  conversations: Schema.optional(Schema.Array(Conversation)),
  ts: Schema.Finite,
});
export type ReviewAskHeld = typeof ReviewAskHeld.Type;

/** A turn of a review page's chat as the person's collagen keeps it, so the
 *  chat shows at once: the question, the lines and commit it was about, the
 *  answer, and — for a question that went to the review's author — who
 *  answered it and how forwarding it stands. */
export const ChatTurnKept = Schema.Struct({
  id: Schema.String,
  question: Schema.String,
  selection: Schema.optional(QuestionLines),
  commit: Schema.optional(Schema.String),
  answer: Schema.String,
  state: Schema.Literals(["done", "stopped", "failed"]),
  error: Schema.optional(Schema.String),
  /** the author an answer is from, when it is their AI's */
  from: Schema.optional(Schema.String),
  /** a question the decisions could not answer: offered to the author, or asked of them (with its id) */
  forward: Schema.optional(Schema.Struct({ id: Schema.optional(Schema.String), question: Schema.String, state: Schema.Literals(["offered", "asked", "off"]) })),
  /** the author cannot answer for now: the reader is offered their own AI's reading instead */
  fallback: Schema.optional(Schema.Boolean),
});
export type ChatTurnKept = typeof ChatTurnKept.Type;

/** A review being prepared: its guidance pass checks it against the steering
 *  notes that apply, the conversation that built it fixes what falls short,
 *  and it opens to its readers once it passes — three rounds at most. */
export const Preparing = Schema.Struct({
  roomId: Schema.String,
  /** 1, 2 or 3 */
  round: Schema.Finite,
  stage: Schema.Literals(["checking", "fixing", "stuck"]),
  /** what fell short, as the last pass said */
  findings: Schema.optional(Schema.String),
  at: Schema.Finite,
});
export type Preparing = typeof Preparing.Type;

/** Where a review's chat is: the AI and its own conversation id (the AI
 *  keeps the conversation), and the turns, so the page shows them at once. */
export const ChatKept = Schema.Struct({
  ai: Schema.String,
  id: Schema.String,
  turns: Schema.optional(Schema.Array(ChatTurnKept)),
  /** when a new chat took its place (ISO, UTC): set on an earlier chat only */
  ended: Schema.optional(Schema.String),
});
export type ChatKept = typeof ChatKept.Type;

/** A question about the person's review, kept by their collagen until it is
 *  answered or declined (cli ReviewQuestions). Local. */
export const ReviewQuestionHeld = Schema.Struct({
  roomId: Schema.String,
  id: Schema.String,
  ticketId: Schema.String,
  /** the asker's key and name */
  from: Schema.String,
  fromName: Schema.String,
  project: Schema.String,
  /** the thread between the two, where the question came and its news goes */
  threadId: Schema.String,
  question: Schema.String,
  lines: Schema.optional(QuestionLines),
  commit: Schema.optional(Schema.String),
  /** every missing reason, not one question (ReviewQuestion.missing; stored as sent) */
  missing: Schema.optional(Schema.Boolean),
  /** a request for the review's Visual (ReviewQuestion.visual; stored as sent) */
  visual: Schema.optional(Schema.Boolean),
  stage: Schema.Literals(["new", "waiting", "asking", "answering", "answered", "declined", "addressing"]),
  /** the conversations the work was found in, the one at the top first */
  conversations: Schema.optional(Schema.Array(Conversation)),
  /** the reader's AI's guess at it, as added to the review's decisions: its decision id and what it says */
  guess: Schema.optional(Schema.Struct({ decision: Schema.String, what: Schema.String })),
  ts: Schema.Finite,
});
export type ReviewQuestionHeld = typeof ReviewQuestionHeld.Type;

/** A review the person asked of a colleague's work (request-review): kept
 *  until the ticket is filed, with the review they wrote to put on it. Local. */
export const AskedReview = Schema.Struct({
  roomId: Schema.String,
  id: Schema.String,
  /** the author's key */
  peer: Schema.String,
  project: Schema.String,
  review: Schema.optional(Schema.Struct({ findings: Schema.String, failed: Schema.optional(Schema.Boolean), comment: Schema.optional(Schema.Boolean) })),
  ticketId: Schema.optional(Schema.String),
  ts: Schema.Finite,
});
export type AskedReview = typeof AskedReview.Type;

/** Local, per-user state: preferred AI + per-room projects. A project
 *  belongs to the room it was added in (Keet-style) — the same repo shared
 *  into two rooms is two entries. */
/** How much the person's agent may do on its own with what collagen hands
 *  it: never (only on their own word, and nobody asks), ask first, act then
 *  tell, or just do it (cli lib/steering). Local — the person's own setting,
 *  never broadcast. */
export const Steering = Schema.Literals(["never", "ask", "act", "auto"]);
export type Steering = typeof Steering.Type;

/** The kinds of thing steered, each with a level of its own under the
 *  master: the work collagen hands the person's agent, acting on the repo
 *  host in their name (reviews, comments, merges — one level for every
 *  host), delivering into their AI conversations, running their AI for a job
 *  of collagen's (researching a ticket), starting it on an investigation,
 *  reporting an investigation's findings back to the conversation that
 *  filed it, and closing what a finished ticket grew from (its plan,
 *  proposal or bug, once its review is accepted or merged), and filing a
 *  review of their work someone asked for (their AI reading the conversation
 *  the work was done in). */
export const SteeringKind = Schema.Literals(["work", "host", "deliver", "run", "investigate", "report", "close", "review", "forward", "answer", "notes", "guidance", "admit", "epics", "visual", "visualRequest", "selfReview"]);
export type SteeringKind = typeof SteeringKind.Type;

/** A level for what the person or their own agents caused, and one for
 *  what another person in the room caused; absent = not chosen. */
export const SteeringPair = Schema.Struct({ mine: Schema.optional(Steering), others: Schema.optional(Steering) });
export type SteeringPair = typeof SteeringPair.Type;

/** Where a message for the person goes: nowhere (they ask for it), a
 *  conversation already holding its thread, that or else a new one, or
 *  always a new one. Whether it goes at all is the deliver level's. */
export const TagRoute = Schema.Literals(["none", "existing", "existing-or-latest", "existing-or-new", "new"]);
export type TagRoute = typeof TagRoute.Type;

const SteeringKinds = Schema.Struct({ work: Schema.optional(SteeringPair), host: Schema.optional(SteeringPair), deliver: Schema.optional(SteeringPair), run: Schema.optional(SteeringPair), investigate: Schema.optional(SteeringPair), report: Schema.optional(SteeringPair), close: Schema.optional(SteeringPair), review: Schema.optional(SteeringPair), forward: Schema.optional(SteeringPair), answer: Schema.optional(SteeringPair), notes: Schema.optional(SteeringPair), guidance: Schema.optional(SteeringPair), admit: Schema.optional(SteeringPair), epics: Schema.optional(SteeringPair), visual: Schema.optional(SteeringPair), visualRequest: Schema.optional(SteeringPair), selfReview: Schema.optional(SteeringPair) });

/** One room's own levels: a general level and per kind, each absent where
 *  the room follows the person's levels everywhere. */
export const RoomSteering = Schema.Struct({
  master: Schema.optional(SteeringPair),
  kinds: Schema.optional(SteeringKinds),
});
export type RoomSteering = typeof RoomSteering.Type;

/** The person's steering (cli lib/steering): a master level every kind
 *  follows until set, a level per kind, where a tag goes, and rooms that set
 *  their own. Local — the person's own choice, never broadcast. */
export const SteeringLevels = Schema.Struct({
  master: Schema.optional(SteeringPair),
  kinds: Schema.optional(SteeringKinds),
  tag: Schema.optional(TagRoute),
  rooms: Schema.optional(Schema.Record(Schema.String, RoomSteering)),
});
export type SteeringLevels = typeof SteeringLevels.Type;

/** The person's switches (cli lib/settings): each one absent means its
 *  default, so a new one needs no migration. Local, never broadcast. */
export const Settings = Schema.Struct({
  /** absent = on: a review's page opens in the browser when it is started */
  openReviewPage: Schema.optional(Schema.Boolean),
  /** absent = off: an investigation that names no pace runs its goals one
   *  by one; on, all at once */
  investigationsAtOnce: Schema.optional(Schema.Boolean),
  /** absent = on: a thin bar atop the review page fills as the reader scrolls */
  progressBar: Schema.optional(Schema.Boolean),
});

/** The Office assistants clippyjs draws: one can be the review page's ask-AI
 *  chat — a gag, set only by an agent (set-settings assistant). */
export const Assistant = Schema.Literals(["clippy", "bonzi", "f1", "genie", "genius", "links", "merlin", "peedy", "rocky", "rover"]);
export type Assistant = typeof Assistant.Type;
export type Settings = typeof Settings.Type;

/** Whose approval collagen waits for before it merges the pull request of a
 *  review its person filed (cli lib/merging): never, someone else's, their
 *  own Accept, or both. The host's own rules always come first. */
export const MergeFor = Schema.Literals(["off", "theirs", "mine", "both"]);
export type MergeFor = typeof MergeFor.Type;

/** Merging for the person, in three layers, the narrowest winning: a
 *  review's own, a room's, and the default a room is given when it is
 *  joined. Local, never broadcast. */
export const Merging = Schema.Struct({
  default: Schema.optional(MergeFor),
  rooms: Schema.optional(Schema.Record(Schema.String, MergeFor)),
  tickets: Schema.optional(Schema.Record(Schema.String, MergeFor)),
});
export type Merging = typeof Merging.Type;

/** A theme of the person's own for collagen's pages: daisyUI's variables, named. */
export const PageTheme = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  scheme: Schema.Literals(["light", "dark"]),
  vars: Schema.Record(Schema.String, Schema.String),
});
/** The theme every page wears: the one chosen ("" collagen's own, a daisyUI
 *  theme's name, or "custom:<id>") and the person's own. Local, never
 *  broadcast; any page and the person's agent (set-theme) set it. */
export const PageThemes = Schema.Struct({ chosen: Schema.String, saved: Schema.Array(PageTheme) });
export type PageThemes = typeof PageThemes.Type;

/** A file of a review the person marked viewed: what its changes were then
 *  (a fingerprint of every line), and the branch's commit then, when known. */
export const ViewedMark = Schema.Struct({
  fp: Schema.String,
  at: Schema.optional(Schema.String),
});
export type ViewedMark = typeof ViewedMark.Type;

export const LocalState = Schema.Struct({
  /** the harness jobs ran with before each job named its own (still the
   *  fallback, and how a test drives a mock); no longer chosen in the app */
  preferredAi: Schema.NullOr(Schema.String),
  /** absent = nothing chosen: collagen does nothing outside itself in the
   *  person's name (an older build's bare level is read as the work level) */
  steering: Schema.optional(SteeringLevels),
  /** the conversations already told steering is not chosen (conversation keys, latest last) */
  steeringAsked: Schema.optional(Schema.Array(Schema.String)),
  /** reviews whose pull request the person said yes to merging, asked at
   *  "ask first" — merged once ready, then let go (cli Merger) */
  mergeYes: Schema.optional(Schema.Array(Schema.String)),
  /** messages a conversation of the person's was already woken for (cli
   *  AgentRunner), latest last: each wakes one once, restarts included */
  woken: Schema.optional(Schema.Array(Schema.String)),
  /** job kind → the model the person chose for it (cli lib/jobs); absent = the harness's default */
  models: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  /** job kind → the harness that runs it (cli lib/jobs); absent = the one the person uses most */
  harnesses: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  /** how many jobs collagen runs at once; absent = one */
  jobLimit: Schema.optional(Schema.Finite),
  /** jobs asked for and not yet finished, oldest first (see QueuedJob) */
  queuedJobs: Schema.optional(Schema.Array(QueuedJob)),
  /** collagen's own model runs, latest last (see OwnRun) */
  ownRuns: Schema.optional(Schema.Array(OwnRun)),
  settings: Schema.optional(Settings),
  /** absent: the ask-AI chat is a plain pill; one of them: it is that assistant */
  assistant: Schema.optional(Assistant),
  /** absent = never merged for them */
  merging: Schema.optional(Merging),
  /** absent = collagen's own, and none of the person's yet */
  themes: Schema.optional(PageThemes),
  /** ticketId → the conversation the person's AI holds about that review
   *  (review page chat): which AI, and its own conversation id. The AI keeps
   *  the conversation; this is only where to find it again. Never broadcast. */
  chats: Schema.optional(Schema.Record(Schema.String, ChatKept)),
  /** ticketId → the AI conversation that opened the review's page
   *  (open-review): the page's chat starts as a fork of it, or reads its log,
   *  so it knows what the person was discussing. Never broadcast. */
  chatOpeners: Schema.optional(Schema.Record(Schema.String, Conversation)),
  /** ticketId → the review's earlier chats, newest first: a new chat sets
   *  the one before it here instead of losing it. Never broadcast. */
  pastChats: Schema.optional(Schema.Record(Schema.String, Schema.Array(ChatKept))),
  /** ticketId → a review of the person's being prepared before anyone else
   *  reads it (cli GuidancePass): which round of its guidance pass, and where
   *  it stands. Its ticket is marked preparing in the room meanwhile. Local. */
  preparing: Schema.optional(Schema.Record(Schema.String, Preparing)),
  /** ticketId → file → the person's viewed mark (the review page's, and
   *  their agent's through review-progress). Theirs alone, never broadcast. */
  viewed: Schema.optional(Schema.Record(Schema.String, Schema.Record(Schema.String, ViewedMark))),
  rooms: Schema.Record(Schema.String, Schema.Array(Project)),
  /** roomId → the room's project names in the order the person put them
   *  (cli lib/projectOrder). Local, never broadcast: each person orders
   *  them their own way. */
  projectOrder: Schema.optional(Schema.Record(Schema.String, Schema.Array(Schema.String))),
  /** threadId → the user's adopted conversation for it. */
  threads: Schema.optional(Schema.Record(Schema.String, AdoptedThread)),
  /** roomId → threadId → log position of the last message pulled from the
   *  inbox. Messages live on the room's log; this is what makes "waiting"
   *  a local, per-reader notion that survives restarts. */
  consumed: Schema.optional(Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Finite))),
  /** conversation key (conversationKey) → roomId → threadId → the time of the
   *  last message that conversation read there. Each AI conversation keeps
   *  its own place (cli Inbox); `consumed` stays how far anyone has read. */
  reads: Schema.optional(Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Finite)))),
  /** What has gone out of here, newest first (see cli Outbox) — a record, not
   *  a queue: nothing waits for approval. */
  sent: Schema.optional(Schema.Array(Proposal)),
  /** Transcript requests waiting on the person's word — asked for by a peer,
   *  never answered by itself. */
  transcriptAsks: Schema.optional(Schema.Array(TranscriptAsk)),
  /** Files we attached to tickets: attachment id → our local path, so a fetch
   *  can be answered (only for ids here — nothing else ever leaves). */
  attachedFiles: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  /** What the person's AI drafted on reviews, waiting on their word: ticket
   *  id → drafts. Never leaves this machine; accepted ones go on the log. */
  drafts: Schema.optional(Schema.Record(Schema.String, Schema.Array(DraftComment))),
  /** The reader's reviews finished from the page: ticket id → the ids of
   *  its latest finishes, so the same finish sent again is not said twice. */
  finished: Schema.optional(Schema.Record(Schema.String, Schema.Array(Schema.String))),
  /** Assumed reviews of this person's own code their agent has been told of
   *  — once each, whenever it arrived. */
  toldGuessed: Schema.optional(Schema.Array(Schema.String)),
  /** conversation key (acting conversationKey) → what that conversation has
   *  worked on here. Local; see Worked. */
  worked: Schema.optional(Schema.Record(Schema.String, Worked)),
  /** conversation key (or the agent's name, where no conversation is known)
   *  → the task it is doing (see OpenTask). Local. */
  tasks: Schema.optional(Schema.Record(Schema.String, OpenTask)),
  /** Reviews colleagues asked of the person's work (see ReviewAskHeld). */
  reviewAsks: Schema.optional(Schema.Array(ReviewAskHeld)),
  /** questions about the person's reviews, until answered or declined (cli ReviewQuestions) */
  reviewQuestions: Schema.optional(Schema.Array(ReviewQuestionHeld)),
  /** Reviews the person asked of colleagues' work (see AskedReview). */
  askedReviews: Schema.optional(Schema.Array(AskedReview)),
  /** The conversations collagen's own jobs ran as (conversation keys, latest
   *  last): never taken for the person's own work. */
  jobConversations: Schema.optional(Schema.Array(Schema.String)),
  /** The person was told, once, that reviews carry a Visual and where its steering is. */
  visualTold: Schema.optional(Schema.Boolean),
  /** The Visuals the person asked of others' reviews, one open per review: asked, or declined by its author. */
  visualAsks: Schema.optional(Schema.Array(Schema.Struct({ roomId: Schema.String, ticketId: Schema.String, id: Schema.String, stage: Schema.Literals(["asked", "declined"]) }))),
  /** The person was asked, once, whether to change their steering for a reader's ask for a Visual. */
  visualAskOffered: Schema.optional(Schema.Boolean),
});
export type LocalState = typeof LocalState.Type;
