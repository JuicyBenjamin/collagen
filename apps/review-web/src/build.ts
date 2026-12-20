// A page open since an older build reads data of a newer shape and draws it
// wrong, or not at all. The server stamps each review it sends with the build
// it hands out; a page of another build reloads once to get it, and says so
// if that did not help.

/** This page's build: its entry script's name. */
const own = new URL(import.meta.url).pathname.split("/").pop() ?? "";

/** Whether data stamped with `build` is for another build of the page: then
 *  the page reloads, once per build; a second time it fails, saying so. */
export const otherBuild = (build: string | undefined): boolean => {
  if (build === undefined || build === own || !own.startsWith("index-")) return false;
  const key = "collagen.reloaded-for";
  if (sessionStorage.getItem(key) === build) throw new Error(`This page is build ${own}, collagen serves ${build}: reload the page.`);
  sessionStorage.setItem(key, build);
  location.reload();
  return true;
};
