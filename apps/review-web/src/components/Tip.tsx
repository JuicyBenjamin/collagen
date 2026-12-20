import { For, type Element } from "solid-js";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/solid/tooltip";

/** Marks that say something in short, and the same in words on hover or
 *  focus, a line each: the page's one tooltip. The words name the marks. */
export function Tip(props: { lines: ReadonlyArray<string>; children: Element }) {
  return (
    <Tooltip type="label">
      <TooltipTrigger class="tip-trigger" render={(trigger) => <span {...trigger} role="img" tabindex="0" />}>
        {props.children}
      </TooltipTrigger>
      <TooltipContent class="tip" side="bottom" align="start">
        {/* the space between lines is for a screen reader: a grid lays out no bare text */}
        <For each={props.lines}>{(line) => <><span>{line}</span>{" "}</>}</For>
      </TooltipContent>
    </Tooltip>
  );
}
