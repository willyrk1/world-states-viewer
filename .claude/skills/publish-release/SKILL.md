---
name: publish-release
description: Publish the World States Timeline as a new version. Use when the user says publish, push or release the timeline. Builds index.html, snapshots it in versions/, updates the changelog and README, commits, then publishes. Only on the user's word; changes stay local until then.
---

# Publishing a release

Publish only when the user says so ("Publish", "push it"); otherwise changes stay as local commits. The user
has said no extra confirmation is needed for the public page.

## 1. Pick the version

- The live version is on line 5 of `README.md` ("Live version (vX.Y, from 1800)").
- Layout tweaks and small data fixes bump the minor number (v8.4 → v8.5); a new feature or a big data change
  bumps the major number (v8.x → v9).
- Every commit since the last "Snapshot vX.Y" commit goes into this release: `git log --oneline <that commit>..`.

## 2. Build and snapshot

1. Run `node build.mjs`. It must report 0 errors; read any warnings it prints.
2. Copy `index.html` to `versions/vX.Y.html`.
3. Add one line to the end of `versions/CHANGELOG.md`, in the same form as the others:
   `vX.Y (published YYYY-MM-DD) — <what changed, in plain words, for a reader of the chart>`.
   If several commits are in the release, sum them up in one sentence or a few short clauses.
4. In `README.md`, bump the version on the "Live version" line and in "snapshots v1–vX.Y".
5. Commit: `Snapshot vX.Y`, plus the attribution lines.

## 3. Publish

The page is a claude.ai artifact:

- slug `9925247c-f3b7-4861-89f9-3d2745185ad0`
- URL https://claude.ai/artifact/KuqdfU9ScW43rahFxHc6fh
- title "World States Timeline"

1. Call `get_artifact` to get the live version id and the read mode (it is "public").
2. Call `publish_files` with:
   - `slug`
   - `base_version` = that version id
   - `shared_live: "public"` and `artifact_title: "World States Timeline"`. Without these two the call fails
     with HTTP 422.
   - `files`: `index.html` (as `index.html`) and the new `versions/vX.Y.html` (as `versions/vX.Y.html`).
   - `label: "vX.Y"`
3. If the call fails with a version conflict, call `get_artifact` again and retry with the new version id.

## 4. Report

Tell the user the version, the one-line changelog entry and the link. Mention any build warnings.
