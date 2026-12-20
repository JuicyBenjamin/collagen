import type { CanvasPart } from "~/canvasData";
import type { FrameDrawn, SpotDrawn } from "~/data";
import type { Focus } from "./components/Cropped";

/** What a spot is cut from when drawn as one frame: the frame, its parts and
 *  the spot on it — a part no frame uses on a page of its own, a row by its
 *  first frame. None for a spot gone from the canvas, or a row with no frames. */
export const cutOf = (drawn: SpotDrawn): { readonly frame: Pick<FrameDrawn, "name" | "device" | "theme" | "html" | "css">; readonly parts: ReadonlyArray<CanvasPart>; readonly focus?: Focus } | null => {
  switch (drawn.at) {
    case "gone":
      return null;
    case "row":
      return drawn.frames[0] ? { frame: drawn.frames[0], parts: drawn.parts } : null;
    case "frame":
      return { frame: drawn.frame, parts: drawn.parts };
    case "element":
      return { frame: drawn.frame, parts: drawn.parts, focus: { kind: "element", ...drawn.element } };
    case "part":
      return {
        frame: drawn.frame ?? { name: drawn.part, device: "desktop", theme: "light", html: `<part name="${drawn.part.replace(/"/g, "&quot;")}"></part>` },
        parts: drawn.parts,
        focus: { kind: "part", name: drawn.part },
      };
  }
};
