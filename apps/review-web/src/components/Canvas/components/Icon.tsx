import type { JSX } from "@solidjs/web";
import type { IconName } from "~/canvasData";

// The icons a design may use, drawn in the design's text colour.

const PATHS: Readonly<Record<IconName, string>> = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-4-4",
  menu: "M4 6h16M4 12h16M4 18h16",
  play: "M7 4l13 8-13 8z",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  user: "M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21a8 8 0 0 1 16 0",
  "thumbs-up": "M7 10v11H4V10zM7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7",
  "thumbs-down": "M17 14V3h3v11zM17 14l-4 7a2 2 0 0 1-3-2l1-5H5a2 2 0 0 1-2-2l2-7a2 2 0 0 1 2-2h10",
  share: "M14 5l6 6-6 6M20 11H9a5 5 0 0 0-5 5v3",
  more: "M12 5h.01M12 12h.01M12 19h.01",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3 3",
  fire: "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-6 1-9z",
  library: "M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 15-4-1z",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2",
  settings:
    "M12 15a3 3 0 1 0 0-6a3 3 0 1 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  "chevron-right": "M9 6l6 6-6 6",
  close: "M6 6l12 12M18 6L6 18",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  plus: "M12 5v14M5 12h14",
  heart: "M12 20s-8-5-8-11a4 4 0 0 1 8-1a4 4 0 0 1 8 1c0 6-8 11-8 11z",
  comment: "M4 5h16v11H9l-5 4z",
  filter: "M4 5h16l-6 8v6l-4-2v-4z",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
};

export function Icon(props: { readonly name: IconName; readonly size?: number; readonly style?: JSX.CSSProperties; readonly mark?: Readonly<Record<string, string | undefined>> }): JSX.Element {
  return (
    <svg
      {...props.mark}
      data-design="icon"
      viewBox="0 0 24 24"
      width={props.size ?? 20}
      height={props.size ?? 20}
      fill={props.name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      stroke-width={props.name === "more" ? 3 : 2}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      style={props.style}
    >
      <path d={PATHS[props.name]} />
    </svg>
  );
}
