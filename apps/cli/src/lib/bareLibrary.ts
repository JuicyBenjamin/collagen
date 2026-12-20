import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { firstRef, run } from "./gitRun";

// A title says what changed for the reader. A library's name alone
// ("Pictures laid out by ELK") tells a reader nothing; saying it is a
// library, and what it does, does.

/** The words a title would use for a manifest's dependencies: "elkjs" is
 *  also "elk". A scoped package ("@effect/cli") is left out: its last part
 *  is a plain word more often than a name. So are the project's own
 *  workspace packages. */
const namesIn = (texts: ReadonlyArray<string>) => {
  const names = new Set<string>();
  for (const text of texts) {
    let manifest: Record<string, unknown> = {};
    try {
      manifest = JSON.parse(text) as Record<string, unknown>;
    } catch {
      continue;
    }
    for (const field of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      const deps = manifest[field];
      if (!deps || typeof deps !== "object") continue;
      for (const [name, version] of Object.entries(deps as Record<string, unknown>)) {
        if (
          name.startsWith("@") ||
          (typeof version === "string" && version.startsWith("workspace:"))
        )
          continue;
        names.add(name.toLowerCase());
        names.add(name.toLowerCase().replace(/[-.]?js$/, ""));
      }
    }
  }
  names.delete("");
  return names;
};

const MANIFESTS = ["package.json", "*/package.json"];

/** The libraries the work on this branch adds: in the project's manifests
 *  now, not where it forked from `base` (the review's base, else the
 *  repo's default branch). A library the codebase already had is one its
 *  readers know; a new one is the name a title must explain. Read fresh each
 *  time, since the library a change adds is the one its titles name. */
export const addedLibraries = (path: string, base: string | undefined) =>
  Effect.gen(function* () {
    const ref = yield* firstRef(
      path,
      base ? [base, `origin/${base}`] : ["origin/HEAD", "main", "origin/main", "master"],
    );
    if (!ref) return new Set<string>();
    const fork = (yield* run("git", ["merge-base", ref, "HEAD"], path, 5_000))?.trim();
    if (!fork) return new Set<string>();
    const nowFiles =
      (yield* run(
        "git",
        ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...MANIFESTS],
        path,
        5_000,
      )) ?? "";
    const now = yield* Effect.forEach(
      nowFiles.split("\n").filter((file) => file.length > 0 && !file.includes("node_modules/")),
      (file) => Effect.promise(() => readFile(join(path, file), "utf8").catch(() => "")),
    );
    const thenFiles =
      (yield* run("git", ["ls-tree", "-r", "--name-only", fork], path, 10_000)) ?? "";
    const then = yield* Effect.forEach(
      thenFiles
        .split("\n")
        .filter(
          (file) =>
            (file === "package.json" || file.endsWith("/package.json")) &&
            !file.includes("node_modules/"),
        ),
      (file) =>
        run("git", ["show", `${fork}:${file}`], path, 5_000).pipe(Effect.map((text) => text ?? "")),
    );
    const had = namesIn(then);
    return new Set([...namesIn(now)].filter((name) => !had.has(name)));
  });

/** The library a title names without saying it is one, or undefined. A
 *  word counts as the name when it is written as one: not all lowercase, and
 *  not the title's first word, so "Effect" opening a title or "solid" in one
 *  stay plain words. */
export const bareLibrary = (title: string, names: ReadonlySet<string>): string | undefined => {
  if (/\b(library|libraries|package|dependency|framework)\b/i.test(title)) return undefined;
  const words = title.split(/[^\p{L}\p{N}.-]+/u).filter((word) => word.length > 0);
  return words.find(
    (word, index) =>
      index > 0 && word !== word.toLowerCase() && names.has(word.toLowerCase().replace(/\.$/, "")),
  );
};

/** The refusal, once: the same title sent again is filed, so a naming rule
 *  never costs a review or a decision. */
const warned = new Set<string>();
export const refuseBareLibraryOnce = (
  titles: ReadonlyArray<string>,
  names: ReadonlySet<string>,
): string | undefined => {
  for (const title of titles) {
    const name = bareLibrary(title, names);
    if (!name || warned.has(title)) continue;
    warned.add(title);
    return `failed: "${title}": ${name} is a library: say it is one and what it does, e.g. "A layout library places the boxes". Sent again as it is, it is filed`;
  }
  return undefined;
};
