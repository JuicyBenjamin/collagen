import { For } from "solid-js";
import type { JSX } from "@solidjs/web";
import { useShortcut, useShortcutHint } from "@ui-sdk/solid/shortcuts";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";
import { Toolbar } from "@ui-sdk/solid/toolbar";
import { StickerMark } from "./Stickers";

// The canvas's tools, in a column on its right: moving around, using the
// frames as a person would (pressing, typing, scrolling in them), stamping
// upvotes and downvotes, and pinning comments. A tool stays picked until another is, so one upvote
// after another is a click each; picking it again, by key or press, goes
// back to moving. Each has its key.

export type CanvasTool = "move" | "play" | "upvote" | "downvote" | "comment";

const TOOLS: ReadonlyArray<{ readonly tool: CanvasTool; readonly label: string; readonly key: string }> = [
  { tool: "move", label: "Move", key: "v" },
  { tool: "play", label: "Play", key: "p" },
  { tool: "upvote", label: "Upvote", key: "u" },
  { tool: "downvote", label: "Downvote", key: "d" },
  { tool: "comment", label: "Comment", key: "c" },
];

function PlayMark(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
      <path d="M7 4.5v15a.5.5 0 0 0 .76.43l12.2-7.5a.5.5 0 0 0 0-.86L7.76 4.07A.5.5 0 0 0 7 4.5z" />
    </svg>
  );
}

function MoveMark(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
      <path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.13 1.58a2 2 0 0 0-1.43 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z" />
    </svg>
  );
}

export function Tools(props: { readonly tool: CanvasTool; readonly onTool: (tool: CanvasTool) => void }): JSX.Element {
  const choose = (tool: CanvasTool) => props.onTool(tool === props.tool ? "move" : tool);
  for (const each of TOOLS) useShortcut(each.key, () => choose(each.tool));
  useShortcut("escape", () => props.onTool("move"));
  return (
    <Toolbar orientation="vertical" aria-label="Tools" class="canvas-tools" data-no-pan>
      <ToggleGroup value={[props.tool]} orientation="vertical" aria-label="Tool" onValueChange={([value]) => props.onTool((value as CanvasTool | undefined) ?? "move")}>
        <For each={TOOLS}>
          {(each) => {
            const hint = useShortcutHint(each.key);
            return (
              <Toggle value={each.tool} class="canvas-tool" data-tool={each.tool} aria-label={each.label} aria-keyshortcuts={hint.ariaKeyshortcuts()} title={`${each.label} ${hint.text()}`}>
                {each.tool === "move" ? <MoveMark /> : each.tool === "play" ? <PlayMark /> : <StickerMark kind={each.tool} size={18} />}
                <kbd class="canvas-tool-key" aria-hidden="true">
                  {hint.text()}
                </kbd>
              </Toggle>
            );
          }}
        </For>
      </ToggleGroup>
    </Toolbar>
  );
}
