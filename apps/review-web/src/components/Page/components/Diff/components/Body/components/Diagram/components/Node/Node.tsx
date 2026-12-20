import { Match, Switch } from "solid-js";
import { Toggle } from "@ui-sdk/solid/toggle";
import type { PictureNode } from "~/picture";
import { Card } from "./components/Card";
import { Thumbnail } from "./components/Thumbnail";

/** One node of the picture, picked by its toggle: a file by its name, as
 *  ever; a canvas spot drawn small, with what its decisions are called and
 *  the files that build it; a decision with no spot, by its title, with its
 *  files. Lit when picked, outlined when linked to what is. */
export function Node(props: { node: PictureNode; chosen: boolean; linked: boolean; label: (file: string) => string; onPick: () => void }) {
  const look = () => ["btn", "btn-sm", props.chosen ? "btn-soft btn-primary" : props.linked ? "btn-outline btn-primary" : "btn-ghost"];
  return (
    <Switch>
      <Match when={props.node.kind === "file" ? props.node : null}>
        {(file) => (
          <Toggle value={file().id} data-node={file().id} title={file().file} class={look()}>
            {props.label(file().file)}
          </Toggle>
        )}
      </Match>
      <Match when={props.node.kind === "spot" ? props.node : null}>
        {(spot) => (
          <Card id={spot().id} name={spot().spot.handle} said={spot().decisions.map((decision) => decision.title)} files={spot().code.map((span) => props.label(span.file))} look={look()}>
            <Thumbnail drawn={spot().spot.drawn} onPick={props.onPick} />
          </Card>
        )}
      </Match>
      <Match when={props.node.kind === "decision" ? props.node : null}>
        {(decision) => <Card id={decision().id} name={decision().decision.title} said={[]} files={decision().code.map((span) => props.label(span.file))} look={look()} />}
      </Match>
    </Switch>
  );
}
