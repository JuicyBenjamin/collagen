import { For } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Button } from "@ui-sdk/solid/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox";
import { Field, FieldLabel } from "@ui-sdk/solid/field";
import { Input } from "@ui-sdk/solid/input";
import { Separator } from "@ui-sdk/solid/separator";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/solid/slider";
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs";
import { Textarea } from "@ui-sdk/solid/textarea";
import type { DesignNode, DesignStyle } from "~/canvasData";

// A design as an AI sent it, drawn with ui-sdk's components: live, so a
// person can press, type and switch in it the way the design would work.

const UNITLESS = new Set(["opacity", "z-index", "font-weight", "line-height", "flex", "flex-grow", "flex-shrink", "order"]);

/** An AI's CSS, as the page takes it: kebab-case names, px for bare
 *  numbers, and nothing that reaches outside the page. */
function styleOf(style: DesignStyle | undefined): JSX.CSSProperties {
  const css: Record<string, string> = {};
  for (const [name, value] of Object.entries(style ?? {})) {
    const property = name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const said = typeof value === "number" && !UNITLESS.has(property) ? `${value}px` : String(value);
    if (/url\(|expression\(|@import/i.test(said)) continue;
    css[property] = said;
  }
  return css;
}

const ALIGN = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" } as const;

export function Design(props: { readonly node: DesignNode }): JSX.Element {
  const node = props.node;
  const style = styleOf(node.style);
  switch (node.type) {
    case "frame":
      return (
        <div
          data-design="frame"
          style={{
            display: "flex",
            "flex-direction": node.direction ?? "column",
            gap: `${node.gap ?? 12}px`,
            padding: `${node.padding ?? 0}px`,
            "align-items": ALIGN[node.align ?? "stretch"],
            ...style,
          }}
        >
          <For each={node.children}>{(child) => <Design node={child} />}</For>
        </div>
      );
    case "heading": {
      const level = node.level ?? 2;
      return level === 1 ? <h1 style={style}>{node.text}</h1> : level === 2 ? <h2 style={style}>{node.text}</h2> : level === 3 ? <h3 style={style}>{node.text}</h3> : <h4 style={style}>{node.text}</h4>;
    }
    case "text":
      return <p style={style}>{node.text}</p>;
    case "button":
      return (
        <Button data-variant={node.variant ?? "secondary"} style={style}>
          {node.text}
        </Button>
      );
    case "input":
      return (
        <Field style={style}>
          <FieldLabel>{node.label}</FieldLabel>
          <Input type={node.kind ?? "text"} placeholder={node.placeholder} defaultValue={node.value} />
        </Field>
      );
    case "textarea":
      return (
        <Field style={style}>
          <FieldLabel>{node.label}</FieldLabel>
          <Textarea placeholder={node.placeholder} />
        </Field>
      );
    case "switch":
      return (
        <label data-design="choice" style={style}>
          <Switch defaultChecked={node.checked ?? false}>
            <SwitchThumb />
          </Switch>
          {node.label}
        </label>
      );
    case "checkbox":
      return (
        <label data-design="choice" style={style}>
          <Checkbox defaultChecked={node.checked ?? false}>
            <CheckboxIndicator />
          </Checkbox>
          {node.label}
        </label>
      );
    case "slider":
      return (
        <Slider aria-label={node.label} defaultValue={node.value ?? 50} min={node.min ?? 0} max={node.max ?? 100} style={style}>
          <SliderValue />
          <SliderControl>
            <SliderTrack>
              <SliderIndicator />
              <SliderThumb />
            </SliderTrack>
          </SliderControl>
        </Slider>
      );
    case "tabs":
      return (
        <Tabs defaultValue="0" style={style}>
          <TabsList aria-label={node.label}>
            <For each={node.tabs}>{(tab, index) => <TabsTab value={String(index())}>{tab.label}</TabsTab>}</For>
          </TabsList>
          <For each={node.tabs}>
            {(tab, index) => (
              <TabsPanel value={String(index())}>
                <For each={tab.children}>{(child) => <Design node={child} />}</For>
              </TabsPanel>
            )}
          </For>
        </Tabs>
      );
    case "separator":
      return <Separator style={style} />;
    case "image":
      return (
        <div data-design="image" role="img" aria-label={node.alt} style={{ height: `${node.height ?? 160}px`, ...style }}>
          {node.alt}
        </div>
      );
  }
}
