import { dirname, posix } from "node:path";
import type { Link } from "@collagen/review-web/data";
import type { Imports } from "./units";

// Which of a change's files import which, and what each takes from the
// other — what groups the code its author did not name into units, orders
// units building blocks first, and draws the review's diagram. Read
// from the files as the branch has them; only links between changed files
// matter. TypeScript and JavaScript by their relative specifiers (import,
// export … from, import(), require); PHP by its `use` names, matched to a
// changed file by the path a PSR-4 autoloader would give them. Anything
// else links nothing, and is a unit of its own.

const JS_FILE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const JS_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

/** The relative specifiers a JS/TS file names, each with the names it
 *  imports from there: none for a whole module (`* as`, `export *`), an
 *  import for its effect, `import()` and `require`. */
export const jsImports = (code: string): ReadonlyArray<{ readonly specifier: string; readonly names: ReadonlyArray<string> }> => {
  const out = new Map<string, Set<string>>();
  const put = (specifier: string, names: ReadonlyArray<string>) => {
    if (!specifier.startsWith(".")) return;
    const known = out.get(specifier) ?? new Set<string>();
    for (const name of names) known.add(name);
    out.set(specifier, known);
  };
  for (const match of code.matchAll(/\b(import|export)\s([^'"`;]*?)\bfrom\s*["']([^"']+)["']/g)) put(match[3]!, clauseNames(match[1]!, match[2]!));
  for (const pattern of [/\bimport\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g]) for (const match of code.matchAll(pattern)) put(match[1]!, []);
  return [...out].map(([specifier, names]) => ({ specifier, names: [...names] }));
};

/** The names an import or export clause takes from its module, as that
 *  module defines them (`b` of `b as c`); a default import by its local name. */
const clauseNames = (keyword: string, clause: string): ReadonlyArray<string> => {
  const body = clause.trim().replace(/^type\s+/, "");
  const braced = /\{([^}]*)\}/.exec(body)?.[1];
  const named = (braced ?? "")
    .split(",")
    .map((part) => part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!.trim())
    .filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
  const before = body.split(/[{*]/)[0]!.replace(/,\s*$/, "").trim();
  const fallback = keyword === "import" && /^[A-Za-z_$][\w$]*$/.test(before) ? [before] : [];
  return [...fallback, ...named];
};

/** The class names a PHP file `use`s, as paths ("App\\Models\\User" → "App/Models/User"). */
export const phpUses = (code: string): ReadonlyArray<string> =>
  [...code.matchAll(/^\s*use\s+(?:function\s+|const\s+)?([A-Za-z_\\][A-Za-z0-9_\\]*)(?:\s+as\s+\w+)?\s*;/gm)].map((match) => match[1]!.replace(/^\\/, "").replace(/\\/g, "/"));

/** A relative specifier, from a file, to the changed file it names. */
const resolveJs = (from: string, spec: string, changed: ReadonlySet<string>): string | undefined => {
  const base = posix.normalize(posix.join(dirname(from), spec));
  const stem = base.replace(/\.(js|jsx|mjs|cjs)$/, "");
  const tries = [base, ...JS_EXTENSIONS.map((extension) => `${stem}${extension}`), ...JS_EXTENSIONS.map((extension) => `${base}/index${extension}`)];
  return tries.find((candidate) => changed.has(candidate));
};

/** A PHP class path to the changed file a PSR-4 autoloader would load it
 *  from: the longest tail of its namespace the file's path ends with. */
const resolvePhp = (path: string, changed: ReadonlyArray<string>): string | undefined => {
  const parts = path.split("/");
  for (let index = 0; index < parts.length; index++) {
    const tail = `${parts.slice(index).join("/")}.php`;
    const hit = changed.find((file) => file === tail || file.endsWith(`/${tail}`));
    if (hit) return hit;
  }
  return undefined;
};

/** Which changed files use which, and what each takes from the other —
 *  `links` — and, from those, which changed files each imports; `read`
 *  gives a file's text as the branch has it, or null. */
export const importsAmong = (files: ReadonlyArray<string>, read: (file: string) => string | null): { readonly links: ReadonlyArray<Link>; readonly imports: Imports } => {
  const changed = new Set(files);
  const php = files.filter((file) => file.endsWith(".php"));
  const links: Array<Link> = [];
  for (const file of files) {
    const code = JS_FILE.test(file) || file.endsWith(".php") ? read(file) : null;
    if (code === null) continue;
    const to = new Map<string, Set<string>>();
    const put = (target: string | undefined, names: ReadonlyArray<string>) => {
      if (target === undefined || target === file) return;
      const known = to.get(target) ?? new Set<string>();
      for (const name of names) known.add(name);
      to.set(target, known);
    };
    if (JS_FILE.test(file)) for (const { specifier, names } of jsImports(code)) put(resolveJs(file, specifier, changed), names);
    else for (const className of phpUses(code)) put(resolvePhp(className, php), [className.split("/").pop()!]);
    for (const [target, names] of to) links.push({ from: file, to: target, names: [...names] });
  }
  const imports = new Map<string, Set<string>>();
  for (const link of links) imports.set(link.from, (imports.get(link.from) ?? new Set<string>()).add(link.to));
  return { links, imports };
};
