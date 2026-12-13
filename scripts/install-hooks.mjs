#!/usr/bin/env node
// Puts our commit-msg hook into the repository's hooks, beside the ones
// GitButler manages there. Run by `pnpm install` (prepare).
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

let hooks;
try {
  hooks = resolve(execFileSync("git", ["rev-parse", "--git-common-dir"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(), "hooks");
} catch {
  process.exit(0); // not a git checkout, e.g. a published package
}
if (!existsSync(hooks)) mkdirSync(hooks, { recursive: true });
const target = join(hooks, "commit-msg");
copyFileSync("scripts/hooks/commit-msg", target);
chmodSync(target, 0o755);
