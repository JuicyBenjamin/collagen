---
name: releasing
description: Use when starting, merging or shipping work in collagen's GitButler workspace — a new branch, a branch approved in review, a batch going out. Work branches off `release`, a permanent branch, each merged into `release` once its person approves, and `release` goes into `main` as one pull request with a merge commit. Never stack unrelated branches to move `release` forward.
---

# Releasing

Collagen ships in batches. Every piece of work is its own GitButler branch,
reviewed on its own collagen review ticket, and merged into the `release`
branch when its person says so. When the batch is done, `release` goes into
`main` as one pull request. `release` is permanent — protected on GitHub
from deletion and force pushes — and only ever moves by a merge.

## The rules

1. **The workspace's target is `origin/release`.** `but config target`
   shows it. If it says `origin/main`: unapply every branch (GitButler
   changes target only with none applied; pushed branches lose nothing),
   `but config target origin/release`, then `but pull`. `release` is never
   deleted or recreated.
2. **One branch per piece of work, off `release`.** `but commit -b <branch>`.
   Branches stay side by side. Stack one on another only when it builds on
   that branch's code, or the two conflict (resolve the conflict in the
   stack: skill gitbutler). Never stack to put branches "in release order".
3. **Merging is the person's call, one branch at a time.** On their OK:
   `pnpm lint` first — it also lints every commit message not yet in
   `release` (`scripts/check-commits.mjs`), the check the release pull
   request will run; reword what fails before pushing. Then
   `but push <branch>`, then merge it into `release` on the host
   (`gh api -X POST repos/<owner>/<repo>/merges -f base=release -f head=<branch>`),
   then `but pull`: GitButler sees it landed, clears it, and moves the other
   branches onto the new `release`. A stack merges bottom branch first.
   Then close the tickets it touched, as the person's `close` steering says
   (`set-steering` lists it): just do it, close them; act, close them and say
   so; ask first, ask; never, leave them open.
4. **Never move `release` by hand.** No force push, no pointing its ref at
   a branch's tip, no fast-forward to a stack you built for the purpose.
5. **Shipping is one pull request, merged with a merge commit.** `release`
   into `main` (`gh pr create --base main --head release`), its CI watched,
   merged on the person's word with `gh pr merge <n> --merge` — never a
   rebase or a squash, which give every commit a new id on `main` and leave
   `release` disagreeing with it. That merge is the last word asked of the
   person: release-please then opens its version pull request on `main`,
   which merges itself and publishes (`.github/workflows/release.yml`) —
   so say, before asking for the merge, that it goes out to everyone. Do
   not stop at the version pull request to ask again; confirm on npm that
   it went out.
6. **After a release, `release` catches up with `main`.** Once
   release-please's version commit is on `main`, merge `main` into `release`
   (`gh api -X POST repos/<owner>/<repo>/merges -f base=release -f head=main`),
   then `but pull`. The next batch starts from there.

## Bugs this would have caught

- Six reviewed branches stacked on each other in "release order" and
  `release` fast-forwarded to the top of the stack: the right content, by
  the wrong road — every branch tied to the ones under it, and `release`
  moved by hand instead of by merges.
- The workspace still targeting `origin/main` mid-batch, so each new branch
  started from `main` and had to be rebased onto the others to be merged.
- The release pull request rebase-merged: every commit got a new id on
  `main`, the old `release` was 98 commits "behind" with the same content,
  and the repository's delete-on-merge removed `release` outright. Now it is
  protected and merged with a merge commit.

- A whole batch of `feat(canvas):` commits reached the release pull request
  and failed its commitlint check: `canvas` was not an allowed scope, and
  nothing linted commit messages before the push. Now the commit-msg hook
  refuses such a message, and `pnpm lint` checks what is unshipped.

## Checklist

- [ ] `but config target` is `origin/release`.
- [ ] `pnpm lint` passes before a push, commit messages included.
- [ ] Each piece of work is its own branch off `release`, stacked only when it must be.
- [ ] A branch goes into `release` by a merge, on its person's OK, then `but pull`.
- [ ] `release` reaches `main` by one pull request, merged with a merge commit.
- [ ] After a release, `main` is merged into `release`.
