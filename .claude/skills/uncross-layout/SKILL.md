---
name: uncross-layout
description: Find and fix crossing curves and awkward row order in the World States Timeline. Use when asked to move rows, reduce line crossings, untangle a region, or check whether a display.js change helps. Measures crossings with the page's debug mode and tries display.js overrides before applying them.
---

# Uncrossing the timeline layout

All layout tuning goes in `display.js` (`DISPLAY.states` overrides). `app.js` already orders rows with a
no-crossing rule plus an optimiser; overrides are for what it cannot see or for the user's taste.

## 1. Measure

1. Start the preview: `preview_start` with name `timeline` (runs `node serve.mjs`, port 8137, rebuilds on every
   load of `/`).
2. Open `http://localhost:8137/?debug`. The subtitle shows the crossing count and the weighted score; each crossing
   gets a red ring (a small ring = next to the crossed line's start or end, weight 0.2, hard to see).
3. In the page (`javascript_tool`), `TIMELINE_DEBUG` has:
   - `count`, `score` (weighted, what the layout minimises), `crossings` (link, kind, year, crossed row, weight),
     `byRow` (weighted, rows crossed most first)
   - `newRowCandidates`: states that continue a row after a 3+ year gap
   - `rowOrder(reg)`: the rows of a region top to bottom, e.g. `TIMELINE_DEBUG.rowOrder('eu')` (lanes and boxes show as `[l]`, `[b]`); use it
     to see what a `before`/`after` will move, and which rows are nested (a state with `f` or `t` links nests under that state)
   - `rowTree(reg)`: the same rows indented by nesting, lanes as `[l <outside power>]`. Check it before trusting a
     `before`/`after`: it moves the whole top-level group holding the target, and states added by the BC extensions
     put old targets deep inside big groups (the HRE under Francia; León, Castile/Spain and Rhodes under the Byzantine row)
   - `measure(over)` → score with extra overrides, e.g. `await TIMELINE_DEBUG.measure({ georgia1: { newRow: true } })`
   - `greedy(ids, make, base)` → tries `make(id)` for each id (default `{ [id]: { newRow: true } }`), keeps what lowers
     the count, two passes. Returns `{ start, best, kept, over }`.
   `measure` loads the page in a hidden iframe with `?debug&try=<json>`, so each call takes about a second.
4. To look at an option yourself: `/?debug&try={"tuscany":{"newRow":true}}` (URL-encode the JSON).

## 2. Choose

- The layout already minimises this score inside each group (all curves of the group, tags included), so look for
  what it cannot change: chains (try `newRow`), the order of top-level rows (`before`/`after`), `order` pins.
- The count only covers curves drawn between rows of one region. Tags ("from X") and links into boxes aren't
  counted. A lower count is a guide; always look at the result.
- When the user names rows to move, do that even if the count rises slightly, and say what it costs.
- Treat like cases alike (all three Baltic states, not two) when the count is the same.

## 3. Apply

Overrides, per state id (see the comment block in `display.js` and the README table):
- `order: n`: sort among siblings, lower first. It is a hard boundary for the optimiser.
- `under: 'id'` / `under: false`: nest under another row in the same region, or make it top-level.
- `before: 'id'` / `after: 'id'`: move a top-level row (with its nested rows), or reorder two rows inside one lane group.
  **Applied in the order they're listed in `display.js`**, so each move sees the rows as the earlier ones left them. Put a
  move after any move it depends on, and leave a comment.
- `newRow: true`: start this state, and the later states of its row, on a row of their own. The details panel keeps
  the continuity. It can create parent loops; `app.js` breaks them, but check the region still draws.
- `lane: false`: use boxes instead of a lane for an outside parent. `curveLengthCost` (global) penalises long curves;
  it's 0 by default because a positive value pushed single early absorptions down.

Write each override with a one-line comment saying why (what it uncrosses or what the user asked).

## 4. Verify and commit

1. `node build.mjs`: it must print `0 errors`. If writing `index.html` fails with `UNKNOWN: unknown error, open`,
   the preview server was rebuilding at the same moment; run it again.
2. Reload `/?debug` (add `&r=N` to force a fresh load) and look at the region: use the region chip, "Show all", and
   `resize_window` 1400×1000 for a wider view (reset to `desktop` after).
3. Commit locally with a message saying what moved and the count before/after. Publishing to the artifact is a
   separate step the user asks for.
