import { createSignal, flush, For, Show } from "solid-js";
import type { CommentSpot, DiffSide, DraftView, LineComment } from "~/data";
import { enter, leave } from "~/fold";
import { chatNow } from "~/chatNow";
import { hostNow } from "~/hostNow";
import { bodyParts, suggestionBlock } from "~/suggest";
import { Markdown } from "~/components/Markdown";
import { Detail } from "~/components/Detail";
import { StrengthMark, StrengthPicker } from "~/components/Strength";
import { wordsOf } from "~/forPeople";
import { ago } from "~/when";
import { readStrength, withStrength, type Strength } from "~/strength";

/** When a comment was written, as a reader says it. */
const when = (iso: string): string => {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? "" : ago(time, Date.now());
};

/** A place on the diff as GitHub names it: +12 on the new side, −12 on the old. */
const named = (side: DiffSide, line: number) => `${side === "LEFT" ? "−" : "+"}${line}`;

/** Where a comment is, in words: "line +12", "lines +12 to +15", "the file". */
const whereOf = (comment: CommentSpot) =>
  comment.subject === "file"
    ? "the file"
    : comment.startLine !== undefined
      ? `lines ${named(comment.startSide ?? comment.side, comment.startLine)} to ${named(comment.side, comment.line)}`
      : `line ${named(comment.side, comment.line)}`;

/** The new file's lines a comment is on, which a suggestion in it replaces:
 *  none on a whole file, or with an old-side line in it. */
const replacedBy = (comment: CommentSpot, codeOf: CodeOf) =>
  comment.subject !== "file" && comment.side === "RIGHT" && (comment.startSide ?? "RIGHT") === "RIGHT" ? codeOf(comment.startLine ?? comment.line, comment.line) : null;

/** The code a suggestion would replace: the new file's lines it is on, when
 *  the hunk shows them (a suggestion only ever replaces new-side lines). */
export type CodeOf = (from: number, to: number) => ReadonlyArray<string> | null;

/** A suggested change in a comment: the lines it replaces, struck, and what
 *  it suggests in their place — with its code to copy, to apply it by hand. */
function Suggestion(props: { code: string; replaces: ReadonlyArray<string> | null }) {
  const [copied, setCopied] = createSignal(false);
  const copy = () =>
    void navigator.clipboard.writeText(props.code).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => setCopied(false),
    );
  const suggested = () => (props.code.length === 0 ? [] : props.code.split("\n"));
  return (
    <div class="suggestion">
      <div class="suggestion-head">
        <span>Suggested change</span>
        <button type="button" class="btn btn-xs" onClick={copy} title="Copy the suggested code">
          {copied() ? "Copied" : "Copy"}
        </button>
      </div>
      <pre class="suggestion-code">
        <For each={props.replaces ?? []}>{(line) => <div class="sg-del">- {line}</div>}</For>
        <For each={suggested()}>{(line) => <div class="sg-add">+ {line}</div>}</For>
        <Show when={suggested().length === 0}>
          <div class="sg-none">(remove these lines)</div>
        </Show>
      </pre>
    </div>
  );
}

/** One comment: who, when, which lines, what — its words as markdown, never
 *  as HTML; a suggested change in it shown as one. The reader's own, on its
 *  way, is marked so. */
export function Comment(props: { comment: LineComment; codeOf: CodeOf }) {
  const shown = () => wordsOf(props.comment);
  const words = () => readStrength(shown().body);
  const replaces = () => replacedBy(props.comment, props.codeOf);
  return (
    <div class={["line-comment", { pending: props.comment.pending, reply: props.comment.replyTo !== undefined }]}>
      <div class="line-comment-head">
        <Show when={props.comment.author.avatarUrl}>{(src) => <img class="avatar" src={src()} alt="" onError={(event) => (event.currentTarget.style.visibility = "hidden")} width={18} height={18} />}</Show>
        <strong>{props.comment.author.login}</strong>
        <StrengthMark strength={words().strength} />
        <Show when={props.comment.drafted}>
          <span class="drafted-mark" title="Drafted by their AI, accepted by them">with AI</span>
        </Show>
        <span class="line-comment-when">
          {props.comment.subject !== "file" && props.comment.startLine !== undefined ? `on ${whereOf(props.comment)} · ` : ""}
          {props.comment.pending ? "sending…" : when(props.comment.at)}
        </span>
        <Show when={props.comment.url}>
          {(url) => (
            <a class="line-comment-link" href={url()} target="_blank" rel="noreferrer">
              on {hostNow.hostName()}
            </a>
          )}
        </Show>
      </div>
      <For each={bodyParts(words().text)}>
        {(part) => (part.kind === "text" ? <Markdown text={part.text} /> : <Suggestion code={part.code} replaces={replaces()} />)}
      </For>
      <Detail text={shown().detail} />
      <OutdatedNote comment={props.comment} />
    </div>
  );
}

/** A comment the reader's AI drafted, waiting on the reader: its words (a
 *  suggestion in them shown as one), and Add to review — pending in their
 *  review, said when they finish it — Edit, or Decline. */
/** A comment not said yet, its lines of another commit than the one the page
 *  shows (the page not caught up with the branch yet): where it sits may not
 *  be where it meant. Kept where its code stands now, or deleted — until
 *  then, finishing the review refuses it. */
function Moved(props: { comment: DraftView }) {
  return (
    <Show when={!props.comment.outdated && hostNow.moved(props.comment)}>
      <p class="moved-note">
        Written at {props.comment.commit.slice(0, 7)} — the code has moved since, so these lines may not be the ones it meant.
        <button type="button" class="link link-primary" onClick={() => void hostNow.keep(props.comment.id)} title="Keep it where its code stands now">
          Keep it here
        </button>
      </p>
    </Show>
  );
}

/** A comment whose code changed since it was written: on its file now, never
 *  on other lines — where it was, what became of them, and those lines as
 *  they were. One not said yet is kept on the file (`keep`) or deleted. */
function OutdatedNote(props: { comment: LineComment | DraftView; keep?: boolean }) {
  const fence = (outdated: NonNullable<DraftView["outdated"]>) => `\`\`\`${props.comment.file.split(".").pop() ?? ""}\n${outdated.quote.join("\n")}\n\`\`\``;
  return (
    <Show when={props.comment.outdated}>
      {(outdated) => (
        <div class="outdated">
          <p class="moved-note">
            Outdated: it was on {outdated().was}, and {outdated().why}.
            <Show when={props.keep}>
              <button type="button" class="link link-primary" onClick={() => void hostNow.keep(props.comment.id)} title="Keep it as a comment on the whole file">
                Keep on the file
              </button>
            </Show>
          </p>
          <Show when={outdated().quote.length > 0}>
            <Markdown text={fence(outdated())} />
          </Show>
        </div>
      )}
    </Show>
  );
}

export function Draft(props: { draft: DraftView; codeOf: CodeOf }) {
  const shown = () => wordsOf(props.draft);
  const words = () => readStrength(shown().body);
  const [editing, setEditing] = createSignal(false);
  const [body, setBody] = createSignal(words().text);
  const [strength, setStrength] = createSignal<Strength | null>(words().strength);
  const [busy, setBusy] = createSignal(false);
  const edited = () => withStrength(strength(), body().trim());
  const replaces = () => replacedBy(props.draft, props.codeOf);
  const accept = async () => {
    setBusy(true);
    try {
      await hostNow.accept([props.draft.id], editing() && edited() !== props.draft.body ? { [props.draft.id]: edited() } : {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="line-comment draft" id={`draft-${props.draft.id}`}>
      <div class="line-comment-head">
        <span class="draft-badge">Draft from your AI</span>
        <Show when={!editing()}>
          <StrengthMark strength={words().strength} />
        </Show>
        <span class="line-comment-when">on {whereOf(props.draft)}</span>
      </div>
      <Show
        when={editing()}
        fallback={<For each={bodyParts(words().text)}>{(part) => (part.kind === "text" ? <Markdown text={part.text} /> : <Suggestion code={part.code} replaces={replaces()} />)}</For>}
      >
        <textarea class="textarea draft-edit" rows={Math.min(14, Math.max(3, body().split("\n").length + 1))} value={body()} onInput={(event) => setBody(event.currentTarget.value)} />
        <StrengthPicker value={strength()} onChange={setStrength} />
      </Show>
      <Detail text={shown().detail} />
      <Moved comment={props.draft} />
      <OutdatedNote comment={props.draft} keep />
      <Show when={hostNow.refusal(props.draft.id)}>{(reason) => <p class="host-error">Not posted: {reason()}</p>}</Show>
      <div class="composer-actions">
        <button type="button" class="btn btn-sm" disabled={busy()} onClick={() => void hostNow.decline([props.draft.id])}>
          Decline
        </button>
        <button type="button" class="btn btn-sm" disabled={busy()} onClick={() => setEditing(!editing())}>
          {editing() ? "Done editing" : "Edit"}
        </button>
        <button type="button" class="btn btn-primary btn-sm" disabled={busy() || body().trim().length === 0} onClick={() => void accept()} title="Put it in your review — said with the rest when you finish it">
          {busy() ? "Adding…" : "Add to review"}
        </button>
      </div>
    </div>
  );
}

/** A comment pending in the reader's review: theirs (or their AI's, taken
 *  in), said with the rest when they finish it — to edit or delete till then. */
export function Pending(props: { comment: DraftView; codeOf: CodeOf }) {
  const shown = () => wordsOf(props.comment);
  const words = () => readStrength(shown().body);
  const [editing, setEditing] = createSignal(false);
  const [body, setBody] = createSignal(words().text);
  const [strength, setStrength] = createSignal<Strength | null>(words().strength);
  const replaces = () => replacedBy(props.comment, props.codeOf);
  const save = () => {
    const text = withStrength(strength(), body().trim());
    if (body().trim().length > 0 && text !== shown().body) void hostNow.edit(props.comment.id, text);
    setEditing(false);
  };
  return (
    <div class="line-comment pending-review" id={`pending-${props.comment.id}`}>
      <div class="line-comment-head">
        <span class="pending-badge">{props.comment.posted ? `On ${hostNow.hostName()}` : "Pending"}</span>
        <Show when={!editing()}>
          <StrengthMark strength={words().strength} />
        </Show>
        <Show when={props.comment.drafted}>
          <span class="drafted-mark" title="Drafted by your AI, taken into your review">with AI</span>
        </Show>
        <span class="line-comment-when">on {whereOf(props.comment)}</span>
      </div>
      <Show
        when={editing()}
        fallback={<For each={bodyParts(words().text)}>{(part) => (part.kind === "text" ? <Markdown text={part.text} /> : <Suggestion code={part.code} replaces={replaces()} />)}</For>}
      >
        <textarea class="textarea draft-edit" rows={Math.min(14, Math.max(3, body().split("\n").length + 1))} value={body()} onInput={(event) => setBody(event.currentTarget.value)} />
        <StrengthPicker value={strength()} onChange={setStrength} />
      </Show>
      <Detail text={shown().detail} />
      <Show when={!props.comment.posted} fallback={<p class="moved-note">On the pull request already — finish the review again to say it in the room.</p>}>
        <Moved comment={props.comment} />
        <OutdatedNote comment={props.comment} keep />
      </Show>
      <Show when={hostNow.refusal(props.comment.id)}>{(reason) => <p class="host-error">{reason()}</p>}</Show>
      <Show when={!props.comment.posted}>
      <div class="composer-actions">
        <button type="button" class="btn btn-sm" onClick={() => void hostNow.unpend([props.comment.id])}>
          Delete
        </button>
        <Show when={editing()} fallback={<button type="button" class="btn btn-sm" onClick={() => setEditing(true)}>Edit</button>}>
          <button type="button" class="btn btn-sm" onClick={() => (setBody(words().text), setStrength(words().strength), setEditing(false))}>
            Cancel
          </button>
          <button type="button" class="btn btn-primary btn-sm" onClick={save}>
            Save
          </button>
        </Show>
      </div>
      </Show>
    </div>
  );
}

/** A line's place, as a thread and its composer both name it. */
const spotKey = (file: string, side: DiffSide, line: number) => `${file}\n${side}\n${line}`;

/** The line a comment was just left on, while it is on its way: the composer
 *  there has stepped aside for it. */
let handedOver: string | null = null;

/** The comments on one line of a hunk, the ones pending in the reader's
 *  review, and the drafts their AI left there — a block of lines' sit under
 *  its last line, as on GitHub. */
export function LineThread(props: { file: string; side: DiffSide; line: number; codeOf: CodeOf }) {
  const here = () => hostNow.commentsAt(props.file, props.side, props.line);
  const inReview = () => hostNow.pendingAt(props.file, props.side, props.line);
  const drafted = () => hostNow.draftsAt(props.file, props.side, props.line);
  return (
    <Show when={here().length > 0 || inReview().length > 0 || drafted().length > 0}>
      <tr class="thread-row">
        <td colspan={3}>
          {/* a thread comes with the host's answer: it opens into place; one
              made for a comment just left stands where its box stood */}
          <div
            class="thread"
            ref={(element) => {
              if (handedOver !== spotKey(props.file, props.side, props.line)) enter(element);
            }}
          >
            <For each={here()}>{(comment) => <Comment comment={comment} codeOf={props.codeOf} />}</For>
            <For each={inReview()}>{(pending) => <Pending comment={pending} codeOf={props.codeOf} />}</For>
            <For each={drafted()}>{(draft) => <Draft draft={draft} codeOf={props.codeOf} />}</For>
          </div>
        </td>
      </tr>
    </Show>
  );
}

/** A comment being written on the lines picked: one line, or a block from
 *  `from` to `to`. "Suggest a change" puts the picked lines in a suggestion
 *  block to edit (only new-side lines can be suggested over, as on GitHub).
 *  Posting shows the comment at once; the box keeps its words until GitHub
 *  has it, and says why if it refused. */
export function LineComposer(props: {
  file: string;
  from: { readonly side: DiffSide; readonly line: number };
  to: { readonly side: DiffSide; readonly line: number };
  /** the picked lines' code, when every one is on the new side */
  suggestable: ReadonlyArray<string> | null;
  /** the picked lines as the diff shows them, each after its sign */
  code: string;
}) {
  const [body, setBody] = createSignal("");
  const [strength, setStrength] = createSignal<Strength | null>(null);
  const [sending, setSending] = createSignal(false);
  const [said, setSaid] = createSignal<string | null>(null);
  // a comment on its way: it stands in the thread already, as it will be, so
  // the composer steps aside — back, with the reason, if it is refused
  const [handedOff, setHandedOff] = createSignal(false);
  let box: HTMLTextAreaElement | undefined;
  const block = () => props.from.line !== props.to.line || props.from.side !== props.to.side;
  const spot = (): CommentSpot => ({ file: props.file, line: props.to.line, side: props.to.side, ...(block() ? { startLine: props.from.line, startSide: props.from.side } : {}) });
  let thread: HTMLDivElement | undefined;
  let form: HTMLFormElement | undefined;
  // folds shut, then the pick is let go
  const close = () => void leave(thread).then(() => hostNow.clearPick());
  /** the picked lines, and the words begun here, become a question to the reader's AI: the box flies into the chat */
  const askAi = () => {
    if (!form) return;
    chatNow.handOver({ file: props.file, from: props.from, to: props.to, text: props.code }, body(), form, close);
  };
  const suggest = () => {
    if (!box || !props.suggestable) return;
    const at = box.selectionStart ?? body().length;
    const before = body().slice(0, at);
    const insert = `${before.length > 0 && !before.endsWith("\n") ? "\n" : ""}${suggestionBlock(props.suggestable)}\n`;
    setBody(before + insert + body().slice(at));
    requestAnimationFrame(() => {
      box!.focus();
      box!.setSelectionRange(at + insert.length, at + insert.length);
    });
  };
  /** into the review (pending, as GitHub's "Start a review") or, single, said at once */
  const send = async (single: boolean) => {
    if (body().trim().length === 0 || sending()) return;
    const text = withStrength(strength(), body().trim());
    setSending(true);
    setSaid(null);
    // the thread it lands in, made for it now, takes the box's place as it stands
    handedOver = spotKey(props.file, props.to.side, props.to.line);
    setHandedOff(true);
    // drawn now: written as the comment is sent, it waited with the sending and the box stood beside its own comment
    flush();
    const refused = (reason: string) => {
      setHandedOff(false);
      setSaid(reason);
    };
    try {
      const result = single ? await hostNow.comment(spot(), text) : await hostNow.addToReview(spot(), text);
      if ("error" in result) return refused(result.error);
      setBody("");
      // stepped aside already: nothing left to fold away
      hostNow.clearPick();
    } catch (error) {
      refused(String(error));
    } finally {
      handedOver = null;
      setSending(false);
    }
  };
  return (
    <tr class={["thread-row", { "handed-off": handedOff() }]}>
      <td colspan={3}>
        <div
          class="thread"
          ref={(element) => {
            thread = element;
            enter(element);
          }}
        >
          <form
            ref={(element) => (form = element)}
            class="line-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send(false);
            }}
          >
            <div class="composer-head">
              <span>Comment on {whereOf(spot())}</span>
              <span class="composer-tools">
                <button type="button" class="btn btn-xs" onClick={askAi} title="Ask your AI about these lines">
                  Ask AI
                </button>
                <Show when={props.suggestable}>
                  <button type="button" class="btn btn-xs" onClick={suggest} title="Put these lines in a suggestion to edit — the author can take it as it is">
                    ± Suggest a change
                  </button>
                </Show>
              </span>
            </div>
            <textarea
              class="textarea"
              ref={(element) => {
                box = element;
                requestAnimationFrame(() => element.focus());
              }}
              rows={4}
              placeholder="Leave a comment"
              value={body()}
              onInput={(event) => setBody(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send(false);
                if (event.key === "Escape") close();
              }}
            />
            <StrengthPicker value={strength()} onChange={setStrength} />
            <Show when={said()}>{(reason) => <p class="host-error">{reason()}</p>}</Show>
            <div class="composer-actions">
              <button type="button" class="btn btn-sm" onClick={close}>
                Cancel
              </button>
              <button type="button" class="btn btn-sm" disabled={sending() || body().trim().length === 0} onClick={() => void send(true)} title="Say it now, on its own — not as part of your review">
                Add single comment
              </button>
              <button type="submit" class="btn btn-primary btn-sm" disabled={sending() || body().trim().length === 0} title="Keep it in your review, said with the rest when you finish it">
                {sending() ? "Adding…" : hostNow.pending().length > 0 ? "Add review comment" : "Start a review"}
              </button>
            </div>
          </form>
        </div>
      </td>
    </tr>
  );
}
