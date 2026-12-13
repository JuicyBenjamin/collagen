import type { JSX } from "@solidjs/web";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/solid/collapsible";

// Something folded under the button that opens it: ui-sdk's Collapsible for
// what it does, a DaisyUI ghost button with a turning chevron for its look.
// The panel grows open and shrinks closed, and holds nothing while closed.

/** The fold: the button and the panel go anywhere inside it. Uncontrolled
 *  unless given `open`. */
export function Fold(props: { readonly children: JSX.Element; readonly class?: string; readonly defaultOpen?: boolean; readonly open?: boolean; readonly onOpenChange?: (open: boolean) => void }) {
  return (
    <Collapsible class={["fold", props.class]} defaultOpen={props.defaultOpen} {...(props.open === undefined ? {} : { open: props.open })} onOpenChange={(open) => props.onOpenChange?.(open)}>
      {props.children}
    </Collapsible>
  );
}

/** The button that opens and closes it: its words, then a chevron that turns down. */
Fold.Trigger = function Trigger(props: { readonly children: JSX.Element; readonly class?: string; readonly size?: "xs" | "sm"; readonly look?: "button" | "link"; readonly title?: string }) {
  return (
    <CollapsibleTrigger class={[props.look === "link" ? "link link-hover" : ["btn btn-ghost", props.size === "sm" ? "btn-sm" : "btn-xs"], "fold-trigger", props.class]} title={props.title}>
      {props.children}
      <svg class="fold-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </CollapsibleTrigger>
  );
};

/** What it holds. */
Fold.Panel = function Panel(props: { readonly children: JSX.Element; readonly class?: string }) {
  return <CollapsiblePanel class={["fold-panel", props.class]}>{props.children}</CollapsiblePanel>;
};
