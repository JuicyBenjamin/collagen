#!/usr/bin/env node
// Every commit not yet in release passes commitlint, as the release pull
// request's check will ask. Run by `pnpm lint`; CI lints its own range.
import { execFileSync } from "node:child_process";

if (process.env.CI) process.exit(0);
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
let base;
try {
  base = git("merge-base", "origin/release", "HEAD");
} catch {
  process.exit(0); // no release branch to measure against
}
try {
  execFileSync("node_modules/.bin/commitlint", ["--from", base, "--to", "HEAD"], { stdio: "inherit" });
} catch {
  console.error("check-commits: a commit message above fails commitlint; reword it before it reaches release");
  process.exit(1);
}
