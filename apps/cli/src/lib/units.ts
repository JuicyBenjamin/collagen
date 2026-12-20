import type { Decision, DecisionMark, Fork, Grouped, Hunk, Unit } from "@collagen/review-web/data";
import { claimed, parsePointer, sameFile, type Pointer } from "./reviewView";
import { storiesIn } from "./stories";
import { isStory, isTest, testsOfFile } from "./tests";
import { isLockfile, packageChanges } from "./lockfiles";
import { generatedBy } from "./generated";
import { isTranslation, keyChanges, languageOf } from "./translations";
import { isMigration, schemaChanges } from "./migrations";

// A review read by units: code that together achieves one thing — a
// component with its sub-components and its implementation — each hunk of
// the diff shown exactly once, titled by what it achieves and read in the
// order it is built: what something is made of before what uses it. The author's agent names the units; what it leaves out goes under the
// decision that points at it, so every section still says what it is for;
// what nothing points at is "Not explained". Each unit carries the decisions
// that shaped it — its decisions. A group of repeated uses — files that only apply
// another unit's change, each the same way — is a unit too, read right after
// the unit it uses, with the files that do not match the rest named. Tests
// are in no unit: they are read apart, each judged by its title (lib/tests).
// Pure: the review, the diff's hunks, which changed files import which, and
// the test files' text (services/ReviewView reads those from the clone).

/** Which changed files each changed file imports. */
export type Imports = ReadonlyMap<string, ReadonlySet<string>>;

interface AuthorUnit {
  readonly id: string;
  readonly title: string;
  readonly what?: string;
  readonly where: ReadonlyArray<string>;
  readonly usesOf?: string;
}

/** How precisely a pointer claims a hunk: a line beats a whole file. */
const precision = (pointer: string): number => (parsePointer(pointer).line === undefined ? 1 : 2);

/** The file each changed file belongs with, by imports: a file in a
 *  folder below the one changed file importing it with that one (a
 *  component's sub-components); every other file with itself — a module
 *  used from beside it is its own thing, whoever else outside the change
 *  uses it too. Followed to the end, so a part of a part lands with the
 *  file that uses them. */
export const ownersOf = (files: ReadonlyArray<string>, imports: Imports): ReadonlyMap<string, string> => {
  const importers = (file: string) => files.filter((other) => other !== file && imports.get(other)?.has(file));
  const step = (file: string): string => {
    const by = importers(file);
    const dir = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
    return by.length === 1 && dir(file).startsWith(dir(by[0]!)) && dir(file) !== dir(by[0]!) ? by[0]! : file;
  };
  const out = new Map<string, string>();
  for (const file of files) {
    let at = file;
    const seen = new Set<string>([file]);
    for (let next = step(at); next !== at && !seen.has(next); next = step(at)) {
      seen.add(next);
      at = next;
    }
    out.set(file, at);
  }
  return out;
};

/** Units in reading order: one before another when the other's files import
 *  its files — building blocks first. Ties, and cycles, keep the given order. */
const readingOrder = <U extends { readonly files: ReadonlyArray<string> }>(units: ReadonlyArray<U>, imports: Imports): ReadonlyArray<U> => {
  const uses = (unit: U, other: U) => unit !== other && unit.files.some((file) => other.files.some((otherFile) => imports.get(file)?.has(otherFile)));
  const left = [...units];
  const out: Array<U> = [];
  while (left.length > 0) {
    // the first unit that uses nothing still unread; in a cycle, the first one
    const next = left.find((unit) => !left.some((other) => uses(unit, other))) ?? left[0]!;
    out.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return out;
};

/** A line with its strings made alike — import paths differ by folder. */
const stripped = (line: string): string => line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');

/** A line's shape for comparing uses: strings, numbers and spacing made
 *  alike, and every name the files do not mostly share made alike — so
 *  `rows={users}` on one page and `rows={orders}` on the next are one use. */
const shapeOf = (line: string, shared: (word: string) => boolean): string =>
  stripped(line)
    .replace(/\b\d[\w.]*/g, "0")
    .replace(/[A-Za-z_$][\w$]*/g, (word) => (shared(word) ? word : "_"))
    .replace(/\s+/g, " ");

/** The files of a group of repeated uses whose changes are not the same as
 *  the rest's: a changed line most of the files do not have, or one most
 *  have and it lacks, sets a file apart. Of two files that each have what
 *  the other lacks, both are — there is no rest to side with. Cheap and
 *  strict: a use wrapped onto more lines differs too, which only asks the
 *  reader to look. */
export const differing = (hunks: ReadonlyArray<Hunk>): ReadonlyArray<string> => {
  const changed = new Map<string, Array<string>>();
  for (const hunk of hunks)
    for (const line of hunk.lines) {
      if (line.kind === " " || line.text.trim().length === 0) continue;
      const lines = changed.get(hunk.file) ?? [];
      lines.push(`${line.kind}${line.text.trim()}`);
      changed.set(hunk.file, lines);
    }
  const files = [...changed.keys()];
  if (files.length < 2) return [];
  const most = (count: number) => count > files.length / 2;
  const tally = (sets: ReadonlyArray<ReadonlySet<string>>) => {
    const counts = new Map<string, number>();
    for (const set of sets) for (const item of set) counts.set(item, (counts.get(item) ?? 0) + 1);
    return counts;
  };
  const words = tally([...changed.values()].map((lines) => new Set(lines.flatMap((line) => stripped(line).match(/[A-Za-z_$][\w$]*/g) ?? []))));
  const shapes = new Map(files.map((file) => [file, new Set(changed.get(file)!.map((line) => shapeOf(line, (word) => most(words.get(word) ?? 0))))]));
  const spread = tally([...shapes.values()]);
  const common = [...spread].filter(([, count]) => most(count)).map(([shape]) => shape);
  return files.filter((file) => {
    const mine = shapes.get(file)!;
    return [...mine].some((shape) => !most(spread.get(shape)!)) || common.some((shape) => !mine.has(shape));
  });
};

/** A test file's text at the branch (`after`) and at the base it forked
 *  from (`before`): null where it cannot be read, or is not there. */
export type TestTexts = (file: string) => { readonly after: ReadonlyArray<string> | null; readonly before: ReadonlyArray<string> | null };

/** The lines of a change a pointer names, as indexes into its lines; null
 *  when it names none of them (a whole file, or a line just outside). */
const namedLines = (pointer: Pointer, hunk: Hunk): { readonly from: number; readonly to: number } | null => {
  if (pointer.line === undefined) return null;
  const first = pointer.line;
  const last = pointer.end ?? pointer.line;
  const at = hunk.lines.flatMap((line, index) => (line.new !== undefined && line.new >= first && line.new <= last ? [index] : []));
  return at.length > 0 ? { from: at[0]!, to: at[at.length - 1]! } : null;
};

/** Each decision beside the lines it names in these changes — or, naming
 *  none of a change's lines, on its first changed line, once. */
const marksOf = (decisions: ReadonlyArray<Decision>, hunks: ReadonlyArray<Hunk>): ReadonlyArray<DecisionMark> =>
  decisions.flatMap((decision) => {
    const marks: Array<DecisionMark> = [];
    const loose = new Set<Hunk>();
    for (const where of decision.where) {
      const pointer = parsePointer(where);
      for (const hunk of claimed(pointer, hunks)) {
        const lines = namedLines(pointer, hunk);
        if (lines) marks.push({ decision: decision.id, hunk: hunk.id, ...lines });
        else loose.add(hunk);
      }
    }
    for (const hunk of loose) {
      if (marks.some((mark) => mark.hunk === hunk.id)) continue;
      const first = Math.max(0, hunk.lines.findIndex((line) => line.kind !== " "));
      marks.push({ decision: decision.id, hunk: hunk.id, from: first, to: first });
    }
    return marks;
  });

/** Lay a diff out in units. Each hunk goes to the author's unit that claims
 *  it most precisely (a line over a whole file; the first unit on a tie);
 *  what no unit claims goes with the file it belongs with (a sub-component)
 *  when that is in a unit, else under the decision that claims it most
 *  precisely; the rest is "Not explained", last. Test and story files go to none
 *  (those with no test or story in them are code): they are laid out case by case, apart. */
export function groupByUnit(
  review: { readonly decisions: ReadonlyArray<Decision>; readonly forks: ReadonlyArray<Fork>; readonly units?: ReadonlyArray<AuthorUnit> },
  all: ReadonlyArray<Hunk>,
  imports: Imports,
  texts: TestTexts = () => ({ after: null, before: null }),
  /** translation files the change leaves as they are, in the sets it touches: their languages are shown beside the changed ones */
  unchangedTranslations: ReadonlyArray<string> = [],
): Grouped {
  // each test file's tests, each story file's stories; a file with none (a
  // helper, a fixture) is code, so a tab lists only what it counts
  // what a tool wrote or a test recorded, read apart before anything else: a snapshot named as a test is still a snapshot
  const madeBy = new Map([...new Set(all.map((hunk) => hunk.file))].filter((file) => !isLockfile(file)).flatMap((file) => {
    const by = generatedBy(file, texts(file).after);
    return by === null ? [] : [[file, by] as const];
  }));
  const read = (file: string) => {
    const text = texts(file);
    return testsOfFile(file, all, text.after, text.before, isStory(file) ? storiesIn : undefined);
  };
  const apart = new Map([...new Set(all.map((hunk) => hunk.file))].filter((file) => !madeBy.has(file) && (isTest(file) || isStory(file))).map((file) => [file, read(file)] as const).filter(([, cases]) => cases.tests.length > 0));
  // the code, read in units — not the tests, the stories or the lockfiles, read apart; pointers are still read against every hunk
  const hunks = all.filter((hunk) => !apart.has(hunk.file) && !isLockfile(hunk.file) && !madeBy.has(hunk.file) && !isTranslation(hunk.file) && !isMigration(hunk.file));
  // each hunk's home among a list of claimants (units, or decisions): the
  // one whose pointer claims it most precisely, the first on a tie
  const homes = (claimants: ReadonlyArray<{ readonly where: ReadonlyArray<string> }>): Map<string, number> => {
    const best = new Map<string, { at: number; precision: number }>();
    claimants.forEach((claimant, index) => {
      for (const pointer of claimant.where)
        for (const hunk of claimed(parsePointer(pointer), hunks)) {
          const claimPrecision = precision(pointer);
          const had = best.get(hunk.id);
          if (!had || claimPrecision > had.precision) best.set(hunk.id, { at: index, precision: claimPrecision });
        }
    });
    return new Map([...best].map(([id, claim]) => [id, claim.at]));
  };
  const fileOf = new Map(hunks.map((hunk) => [hunk.id, hunk.file]));
  const filesOf = (ids: ReadonlyArray<string>) => [...new Set(ids.map((id) => fileOf.get(id)!))];
  const owner = ownersOf([...new Set(hunks.map((hunk) => hunk.file))], imports);

  // the author's units first
  const unitHome = homes(review.units ?? []);
  const named = (review.units ?? []).map((unit, index) => ({ id: unit.id, title: unit.title, what: unit.what ?? "", by: "author" as const, usesOf: unit.usesOf, ids: hunks.filter((hunk) => unitHome.get(hunk.id) === index).map((hunk) => hunk.id) }));

  // what they leave out: a sub-component with the code it belongs to, if
  // that is in a unit; else under the decision that points at it most
  // precisely — the section is that decision, titled by it, so the page
  // still reads by purpose. What no decision covers is "Not explained",
  // read last.
  const decisionHome = homes(review.decisions);
  const byDecision = review.decisions.map((decision) => ({ id: `d-${decision.id}`, title: decision.title ?? decision.what, what: decision.title ? decision.what : "", by: "decision" as const, usesOf: undefined, ids: [] as Array<string> }));
  const unexplainedIds: Array<string> = [];
  const homeOfFile = (file: string): (typeof named)[number] | (typeof byDecision)[number] | undefined =>
    named.find((unit) => filesOf(unit.ids).includes(file)) ?? byDecision.find((unit) => unit.ids.some((id) => fileOf.get(id) === file));
  const rest = hunks.filter((hunk) => !unitHome.has(hunk.id));
  // first the changes a decision points at, so their files have a home
  for (const hunk of rest) {
    const root = owner.get(hunk.file) ?? hunk.file;
    const withUnit = root !== hunk.file ? named.find((unit) => filesOf(unit.ids).includes(root)) : undefined;
    if (withUnit) withUnit.ids.push(hunk.id);
    else if (decisionHome.has(hunk.id)) byDecision[decisionHome.get(hunk.id)!]!.ids.push(hunk.id);
  }
  // then the rest: with what its file belongs with, or not explained
  for (const hunk of rest) {
    if (named.some((unit) => unit.ids.includes(hunk.id)) || decisionHome.has(hunk.id)) continue;
    const root = owner.get(hunk.file) ?? hunk.file;
    const into = root !== hunk.file ? homeOfFile(root) : undefined;
    if (into) into.ids.push(hunk.id);
    else unexplainedIds.push(hunk.id);
  }

  // a file's hunks together inside a unit, in diff order
  const order = new Map(hunks.map((hunk, index) => [hunk.id, index]));
  const fileFirst = new Map<string, number>();
  hunks.forEach((hunk, index) => !fileFirst.has(hunk.file) && fileFirst.set(hunk.file, index));
  const tidy = (ids: ReadonlyArray<string>) => [...ids].sort((a, b) => fileFirst.get(fileOf.get(a)!)! - fileFirst.get(fileOf.get(b)!)! || order.get(a)! - order.get(b)!);

  // the decisions of each unit: the decisions and forks whose lines fall in it
  const claims = new Map<string, Array<string>>(); // hunk id → decision ids
  const unmatched: Record<string, ReadonlyArray<string>> = {};
  for (const decision of review.decisions) {
    const missed: Array<string> = [];
    for (const pointer of decision.where) {
      const got = claimed(parsePointer(pointer), all);
      if (got.length === 0) missed.push(pointer);
      for (const hunk of got) if (!claims.get(hunk.id)?.includes(decision.id)) claims.set(hunk.id, [...(claims.get(hunk.id) ?? []), decision.id]);
    }
    if (missed.length > 0) unmatched[decision.id] = missed;
  }
  // each decision beside its lines, read against every hunk as its claims are
  const marks = marksOf(review.decisions, all);
  const forkHunks = new Map(review.forks.map((fork) => [fork.id, new Set(claimed(parsePointer(fork.at), all).map((hunk) => hunk.id))]));

  const shape = (unit: { readonly id: string; readonly title: string; readonly what: string; readonly by: Unit["by"]; readonly usesOf?: string | undefined; readonly ids: ReadonlyArray<string> }): Unit => {
    const ids = tidy(unit.ids);
    const mine = new Set(ids);
    // a group's unit is named only when it is here to lead to
    const of = unit.usesOf !== undefined && unit.usesOf !== unit.id && named.some((other) => other.id === unit.usesOf && other.ids.length > 0) ? unit.usesOf : undefined;
    return {
      id: unit.id,
      title: unit.title,
      what: unit.what,
      by: unit.by,
      hunks: ids,
      decisions: review.decisions.filter((decision) => ids.some((id) => claims.get(id)?.includes(decision.id))).map((decision) => decision.id),
      forks: review.forks.filter((fork) => [...forkHunks.get(fork.id)!].some((id) => mine.has(id))),
      unexplained: ids.filter((id) => !claims.has(id)),
      marks: marks.filter((mark) => mine.has(mark.hunk)),
      ...(unit.usesOf !== undefined ? { uses: { ...(of ? { of } : {}), differs: differing(hunks.filter((hunk) => mine.has(hunk.id))) } } : {}),
    };
  };
  const inOrder = readingOrder(
    [...named, ...byDecision].filter((unit) => unit.ids.length > 0).map((unit) => ({ ...unit, files: filesOf(unit.ids) })),
    imports,
  );
  // a group of uses right after the unit it uses — the real change once, then
  // its copies; a group naming another group stays where its imports put it
  const follows = (group: (typeof inOrder)[number]) => group.usesOf !== undefined && inOrder.some((other) => other !== group && other.id === group.usesOf && other.usesOf === undefined);
  const ordered = inOrder.filter((unit) => !follows(unit)).flatMap((unit) => [unit, ...inOrder.filter((group) => follows(group) && group.usesOf === unit.id)]);
  const units: Array<Unit> = [
    ...ordered.map(shape),
    ...(unexplainedIds.length > 0 ? [shape({ id: "unexplained", title: "Not explained", what: "Changes no decision covers — worth a question to the author.", by: "unexplained", ids: unexplainedIds })] : []),
  ];
  // each test file and story file with cases, and the decisions and forks pointing into it
  const casesOf = (kind: (file: string) => boolean) => [...apart].filter(([file]) => kind(file)).map(([file, cases]) => {
    const ids = new Set(all.filter((hunk) => hunk.file === file).map((hunk) => hunk.id));
    return {
      ...cases,
      decisions: review.decisions.filter((decision) => [...ids].some((id) => claims.get(id)?.includes(decision.id))).map((decision) => decision.id),
      forks: review.forks.filter((fork) => [...forkHunks.get(fork.id)!].some((id) => ids.has(id))),
    };
  });
  const tests = casesOf(isTest);
  const stories = casesOf(isStory);
  // each generated file: what made it, and how much moved
  const generated = [...madeBy].map(([file, by]) => {
    const mine = all.filter((hunk) => hunk.file === file);
    const count = (kind: "+" | "-") => mine.reduce((total, hunk) => total + hunk.lines.filter((line) => line.kind === kind).length, 0);
    return { file, by, added: count("+"), removed: count("-"), hunks: mine.map((hunk) => hunk.id) };
  });
  // each set of translation files, as the keys it moves in every language it has
  const changedTranslations = [...new Set(all.filter((hunk) => isTranslation(hunk.file) && !madeBy.has(hunk.file)).map((hunk) => hunk.file))];
  const translations = [...new Set(changedTranslations.map((file) => languageOf(file).set))].map((set) => {
    const files = [...changedTranslations, ...unchangedTranslations].filter((file) => languageOf(file).set === set);
    const byLanguage = files.map((file) => ({ file, lang: languageOf(file).lang, ...texts(file) }));
    return {
      set,
      languages: byLanguage.map((one) => one.lang).sort(),
      keys: byLanguage.every((one) => one.after === null && one.before === null) ? null : keyChanges(byLanguage),
      hunks: all.filter((hunk) => files.includes(hunk.file)).map((hunk) => hunk.id),
    };
  });
  // each migration, as what it does to the schema; one edited after it was written may have run already
  const migrations = [...new Set(all.filter((hunk) => isMigration(hunk.file) && !madeBy.has(hunk.file)).map((hunk) => hunk.file))].map((file) => {
    const text = texts(file);
    return { file, changes: text.after === null ? null : schemaChanges(file, text.after), edited: (text.before?.length ?? 0) > 0, hunks: all.filter((hunk) => hunk.file === file).map((hunk) => hunk.id) };
  });
  // each lockfile, as the packages it moves (its texts at both ends, as the tests are read)
  const lockfiles = [...new Set(all.filter((hunk) => isLockfile(hunk.file)).map((hunk) => hunk.file))].map((file) => {
    const text = texts(file);
    return { file, packages: text.after === null && text.before === null ? null : packageChanges(file, text.after, text.before), hunks: all.filter((hunk) => hunk.file === file).map((hunk) => hunk.id) };
  });
  const shown = new Set([...units.flatMap((unit) => unit.decisions), ...[...tests, ...stories].flatMap((file) => file.decisions)]);
  const forksShown = new Set([...units, ...tests, ...stories].flatMap((part) => part.forks.map((fork) => fork.id)));
  return {
    units,
    tests,
    stories,
    ...(lockfiles.length > 0 ? { lockfiles } : {}),
    ...(madeBy.size > 0 ? { generated } : {}),
    ...(translations.length > 0 ? { translations } : {}),
    ...(migrations.length > 0 ? { migrations } : {}),
    hunks: all,
    unmatched,
    looseForks: review.forks.filter((fork) => !forksShown.has(fork.id)),
    outside: review.decisions.filter((decision) => !shown.has(decision.id)).map((decision) => decision.id),
  };
}

/** The files with changes no unit claims, in diff order — what the author's
 *  units leave to the page's own grouping. Tests need no unit. */
export const uncovered = (units: ReadonlyArray<{ readonly where: ReadonlyArray<string> }>, hunks: ReadonlyArray<Hunk>): ReadonlyArray<string> => {
  const covered = new Set(units.flatMap((unit) => unit.where.flatMap((pointer) => claimed(parsePointer(pointer), hunks).map((hunk) => hunk.id))));
  return [...new Set(hunks.filter((hunk) => !covered.has(hunk.id) && !isTest(hunk.file) && !isStory(hunk.file) && !isLockfile(hunk.file) && !isTranslation(hunk.file) && !isMigration(hunk.file) && generatedBy(hunk.file, null) === null).map((hunk) => hunk.file))];
};

/** A file named in a pointer, as the diff spells it — for the import reader. */
export const changedFile = (hunks: ReadonlyArray<Hunk>, path: string): string | undefined => hunks.find((hunk) => sameFile(hunk.file, path))?.file;
