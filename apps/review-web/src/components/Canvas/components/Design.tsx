import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Button } from "@ui-sdk/solid/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox";
import { Field, FieldLabel } from "@ui-sdk/solid/field";
import { Input } from "@ui-sdk/solid/input";
import { Separator } from "@ui-sdk/solid/separator";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/solid/slider";
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/solid/tabs";
import { Textarea } from "@ui-sdk/solid/textarea";
import type { DesignNode, DesignStyle } from "~/canvasData";
import { Icon } from "./Icon";

// A screen's design as an AI sent it, drawn as a picture of the screen:
// ui-sdk's components where it names a control, placeholders for pictures.
// Nothing in it is pressed: the canvas pans over it. Every part carries
// where it is in the design (data-path), so the page can measure it.

const UNITLESS = new Set(["opacity", "z-index", "font-weight", "line-height", "flex", "flex-grow", "flex-shrink", "order", "aspect-ratio"]);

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

const size = (value: number | string | undefined) => (value === undefined ? undefined : typeof value === "number" ? `${value}px` : value);

/** A colour of its own for each name, the same wherever it is drawn. */
function hueOf(name: string): number {
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return hash % 360;
}

const ALIGN = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" } as const;
const JUSTIFY = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" } as const;
const TEXT_SIZE = { xs: 12, sm: 13, md: 14, lg: 16, xl: 20 } as const;
const WEIGHT = { normal: 400, medium: 500, bold: 700 } as const;

export function Design(props: { readonly node: DesignNode; readonly path?: string }): JSX.Element {
  const node = props.node;
  const style = styleOf(node.style);
  const path = props.path ?? "";
  const mark = { "data-path": path, "data-type": node.type, "data-name": node.id };
  switch (node.type) {
    case "frame":
      return (
        <div {...mark}
          data-design="frame"
          style={{
            display: node.columns ? "grid" : "flex",
            ...(node.columns ? { "grid-template-columns": `repeat(${node.columns}, minmax(0, 1fr))` } : { "flex-direction": node.direction ?? "column" }),
            gap: `${node.gap ?? 0}px`,
            padding: size(node.padding),
            "align-items": node.align ? ALIGN[node.align] : undefined,
            "justify-content": node.justify ? JUSTIFY[node.justify] : undefined,
            width: size(node.width),
            height: size(node.height),
            flex: node.grow ? "1 1 0" : undefined,
            "min-width": node.grow ? "0" : undefined,
            background: node.fill,
            border: node.border === "line" ? "1px solid var(--screen-line)" : node.border,
            "border-radius": size(node.radius),
            overflow: node.scroll ? "hidden" : undefined,
            ...style,
          }}
        >
          <For each={node.children}>{(child, index) => <Design node={child} path={path === "" ? String(index()) : `${path}.${index()}`} />}</For>
        </div>
      );
    case "heading": {
      const level = node.level ?? 2;
      return level === 1 ? (
        <h1 {...mark} style={style}>
          {node.text}
        </h1>
      ) : level === 2 ? (
        <h2 {...mark} style={style}>
          {node.text}
        </h2>
      ) : level === 3 ? (
        <h3 {...mark} style={style}>
          {node.text}
        </h3>
      ) : (
        <h4 {...mark} style={style}>
          {node.text}
        </h4>
      );
    }
    case "text":
      return (
        <p {...mark}
          data-design="text"
          data-muted={node.muted ? "" : undefined}
          style={{
            "font-size": `${TEXT_SIZE[node.size ?? "md"]}px`,
            "font-weight": WEIGHT[node.weight ?? "normal"],
            ...(node.lines ? { display: "-webkit-box", "-webkit-line-clamp": String(node.lines), "-webkit-box-orient": "vertical", overflow: "hidden" } : {}),
            ...style,
          }}
        >
          {node.text}
        </p>
      );
    case "button":
      return (
        <Button {...mark} data-variant={node.variant ?? "secondary"} data-icon-only={node.text ? undefined : ""} aria-label={node.text ?? node.icon} style={style}>
          <Show when={node.icon}>{(icon) => <Icon name={icon()} size={18} />}</Show>
          {node.text}
        </Button>
      );
    case "input":
      return (
        <Field {...mark} data-design="input" style={style}>
          <Show when={node.label}>
            <FieldLabel>{node.label}</FieldLabel>
          </Show>
          <div data-design="input-box">
            <Show when={node.icon}>{(icon) => <Icon name={icon()} size={18} />}</Show>
            <Input placeholder={node.placeholder} defaultValue={node.value} aria-label={node.label ?? node.placeholder ?? "Input"} />
          </div>
        </Field>
      );
    case "textarea":
      return (
        <Field {...mark} style={style}>
          <Show when={node.label}>
            <FieldLabel>{node.label}</FieldLabel>
          </Show>
          <Textarea placeholder={node.placeholder} aria-label={node.label ?? node.placeholder ?? "Text"} />
        </Field>
      );
    case "switch":
      return (
        <label {...mark} data-design="choice" style={style}>
          <Switch defaultChecked={node.checked ?? false}>
            <SwitchThumb />
          </Switch>
          {node.label}
        </label>
      );
    case "checkbox":
      return (
        <label {...mark} data-design="choice" style={style}>
          <Checkbox defaultChecked={node.checked ?? false}>
            <CheckboxIndicator />
          </Checkbox>
          {node.label}
        </label>
      );
    case "slider":
      return (
        <Slider {...mark} aria-label={node.label} defaultValue={node.value ?? 50} min={node.min ?? 0} max={node.max ?? 100} style={style}>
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
        <Tabs {...mark} defaultValue={String(node.selected ?? 0)} style={style}>
          <TabsList aria-label={node.label}>
            <For each={node.tabs}>{(tab, index) => <TabsTab value={String(index())}>{tab}</TabsTab>}</For>
          </TabsList>
        </Tabs>
      );
    case "separator":
      return <Separator {...mark} style={style} />;
    case "icon":
      return <Icon name={node.name} size={node.size} style={style} mark={mark} />;
    case "avatar": {
      const diameter = node.size ?? 36;
      return (
        <span {...mark}
          data-design="avatar"
          role="img"
          aria-label={node.name}
          style={{ width: `${diameter}px`, height: `${diameter}px`, "font-size": `${Math.round(diameter * 0.42)}px`, background: `hsl(${hueOf(node.name)} 55% 50%)`, ...style }}
        >
          {node.name.trim().slice(0, 1).toUpperCase()}
        </span>
      );
    }
    case "image": {
      const hue = hueOf(node.label);
      return (
        <div {...mark}
          data-design="image"
          role="img"
          aria-label={node.label}
          style={{
            width: size(node.width) ?? "100%",
            ...(node.height ? { height: `${node.height}px` } : { "aspect-ratio": (node.ratio ?? "16:9").replace(":", " / ") }),
            background: `linear-gradient(135deg, hsl(${hue} 55% 62%), hsl(${(hue + 50) % 360} 50% 38%))`,
            ...style,
          }}
        >
          <span data-design="image-label">{node.label}</span>
          <Show when={node.duration}>
            <span data-design="image-duration">{node.duration}</span>
          </Show>
        </div>
      );
    }
    case "badge":
      return (
        <span {...mark} data-design="badge" style={style}>
          {node.text}
        </span>
      );
    case "chips":
      return (
        <div {...mark} data-design="chips" style={style}>
          <For each={node.items}>{(item, index) => <span data-selected={index() === (node.selected ?? -1) ? "" : undefined}>{item}</span>}</For>
        </div>
      );
  }
}
