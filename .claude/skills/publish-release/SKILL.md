---
name: publish-release
description: Publish the World States Timeline as a new version. Use when the user says publish, push or release the timeline. Builds index.html, snapshots it in versions/, updates the changelog and README, commits, then pushes main to GitHub, which GitHub Pages serves. Only on the user's word; changes stay as local commits until then.
---

# Publishing a release

Publish only when the user says so ("Publish", "push it"). GitHub Pages serves `main` as it is, so **any push to
`main` is a publish**: commit locally as you work and push only here. The user has said no extra confirmation is
needed.

## 1. Pick the version

- The latest version is the last line of `versions/CHANGELOG.md`, and the newest file in `versions/`. Check both,
  and `git log --oneline --grep "^Snapshot"`, right before picking a number: other sessions publish too, so the
  version you remember may already be taken. Never overwrite an existing `versions/vX.Y.html`.
- Layout tweaks and small data fixes bump the minor number (v8.4 → v8.5); a new feature or a big data change
  bumps the major number (v8.x → v9).
- Every commit since the last "Snapshot vX.Y" commit goes into this release: `git log --oneline <that commit>..`.

## 2. Build and snapshot

1. Run `node build.mjs`. It must report 0 errors; read any warnings it prints.
2. Copy `index.html` to `versions/vX.Y.html`.
3. Add one line to the end of `versions/CHANGELOG.md`, in the same form as the others:
   `vX.Y (published YYYY-MM-DD) — <what changed, in plain words, for a reader of the chart>`.
   If several commits are in the release, sum them up in one sentence or a few short clauses.
4. In `README.md`, bump the version on the "Live version" line ("Live version (vX.Y, from …)") and in "snapshots v1–vX.Y"; find them with grep, not by line number, and check the edit took.
5. Commit: `Snapshot vX.Y`, plus the attribution lines.

## 3. Publish

The site is GitHub Pages, deployed from `main`, root folder, of https://github.com/willyrk1/world-states-viewer
(remote `origin`). `.nojekyll` makes Pages serve the files as they are.

1. Run `git push origin main`. If the push is rejected because the remote has commits this repo lacks, stop and
   tell the user; never force-push.
2. Pages takes a minute or two to deploy. Then open https://willyrk1.github.io/world-states-viewer/ in the
   built-in browser and check that the page loads and that the newest change shows. Add `?v=<commit>` to the
   URL to get past the cache.
3. The old claude.ai artifact (slug `9925247c-f3b7-4861-89f9-3d2745185ad0`) is frozen at v8.4. Don't publish to
   it unless the user asks.

## 4. Report

Tell the user the version, the changelog entry and the link https://willyrk1.github.io/world-states-viewer/. Mention any build warnings.
