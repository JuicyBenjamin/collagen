/** Put an element in the browser's top layer, over everything on the page,
 *  once it is placed: a popover shown by code, with no light dismiss. */
export function inTopLayer(element: HTMLElement): void {
  element.popover = "manual";
  element.classList.add("top-layer");
  queueMicrotask(() => {
    if (element.isConnected && !element.matches(":popover-open")) element.showPopover();
  });
}
