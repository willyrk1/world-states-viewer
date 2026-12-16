---
name: geo-layout
description: Reorder rows and lanes in the places view (geo.html, geo/data.js) so each ruler stays in one block. Use when a ruler's land shows as several pieces (the USSR or the Ottoman Empire split in two), when adding countries to the places view, or when asked to move rows there or check whether an order helps. Scores the order with geo/score.mjs, searches for a better one, and applies it by hand.
---

# Keeping rulers whole in the places view

In the places view each row is one of today's countries, and touching pieces with the same ruler join into one block.
Whether a ruler stays whole depends only on the **row order** (the order of a region’s `places`: Europe in `geo/data.js`, the other regions in `geo/me.js`, `af.js`, `sa.js`, `ea.js`, `am.js`) and the
**lane order** inside split segments (the order of `[[id, share], ...]`, top to bottom). There are no display overrides:
everything is in the data file. This is separate from the states view's layout (`display.js`; see `uncross-layout`).

## 1. Measure

```
node geo/score.mjs               # Europe
node geo/score.mjs --region af   # any other region: eu, me, af, sa, ea, am
```

Each region is laid out on its own (its own page, `geo.html?r=af`), so only rows in the same region can join; every
command below takes `--region`. It prints `score N (M split-off stacks)` and the split-off stacks, costliest first, e.g.
`37  hab: 1878–1916 in Bosnia and Herzegovina`.
- The score works **moment by moment**: wherever a ruler shows as two or more separate stacks of rows at the same
  time, every stack but the tallest costs its height in rows for as long as it lasts (row-years). Name and status
  changes don't split a ruler (Austrian Empire → Austria-Hungary is one), but a different ruler id does.
- A ruler that is gone and comes back (Yugoslavia before and after its WWII occupation) costs nothing.
- A thin late bridge doesn't help: Bosnia's Habsburg block touching the main one only through Montenegro's 1916–18
  occupation still costs the 38 years before. (An earlier version scored connected pieces and missed this.)
- Placeholders for many peoples (`many: 1` on a holder: Local peoples, Indigenous nations, Island peoples, Arabian
  tribes) never count: they were never one ruler, so splitting them costs the reader nothing. Without this the search
  scrambles geography to keep them whole (the Americas scored 9884 in north-to-south order). Flag any new one.
- A big number is a real split (half the USSR); stacks under half a row-year aren't listed, and 1–5 is a sliver
  (a three-week handover) not worth chasing.

`geo.html?debug` (preview `timeline`, port 8137) shows the same score in the top-left corner and logs the pieces to the
console. The page and the script share `geo/layout.js`, so they always agree.

## 2. Search

```
node geo/score.mjs --search 20000 --seed 3  # Europe since 1900 BC: about 0.4 s a score or more (the rows now start in antiquity), so 20000 steps take about 2 hours (other regions: 20–40 min); prints nothing until done. Run seeds 1–3 in parallel, in the background; 5000 steps is a quicker first look
node geo/score.mjs --order romania,austria,czechia,...   # score one row order (unlisted rows follow, in data order)
node geo/score.mjs --order ... --lanes      # keep that row order, try every lane order of each split segment
```

`--search` anneals over row moves and lane swaps (it takes worse moves now and then early on, to climb out of a local
best), with a small tie-break for staying close to the current order, then drops lane swaps that don't help. It prints
the best score, the `row order:` line and the `lane changes:`. Run two or three seeds: they usually agree within a
few points, and where they disagree the rows in question are a free choice.

The good workflow: `--search` for the shape, tidy its order by hand, then `--order <tidied> --lanes` for the lanes.

Treat its answer as a proposal, not something to paste in:
- **Placement matters more than lane order.** A lane can only touch the row above (top lane) or below (bottom lane). A
  country whose minority ruler is the same as both neighbours' (Romania's Habsburg lane in the middle of the Habsburg
  rows) can't connect both ways: move the row to the edge of that group instead (Romania went to the top, with its
  Habsburg lane at the bottom, touching Austria).
- **The search accepts moves that change nothing**, so its order can wander: Baltic states in a scrambled order, a
  lane order that flips from one period to the next. Tidy it by hand (geographic order where the score is equal, the
  same lane on the same side across a row's periods), then check with `--order` or a plain run that the score held.
- **Compare a few hand variants with `--order`** when the user cares about geography; report what each costs.
- **Some splits are a real trade-off, not a bad order.** In the Balkans, Bosnia's Habsburg years (1878–1918) need
  Bosnia right under Croatia, while Montenegro (part Ottoman until 1878) has to sit at the edge of the Ottoman rows, and
  the edge next to the Habsburg rows is the same spot. Bosnia under Croatia costs about 37 more than leaving its
  Habsburg years detached; the user chose to keep them detached (2026-12). Cyprus is the same: next to Turkey its
  British years split off, next to Malta and the UK its Ottoman years do (about 80 either way). When the user asks for
  the costlier order, do it and say what it costs.
- Rows that share nothing with their neighbours (Switzerland, Portugal, Spain) are free: put them where geography
  reads best and check the score barely moves (Switzerland between Spain and Italy costs 2).
- **Expandable rows** (`h: n` on a place: Germany 6, Italy 5, Poland 3, Ukraine 3) open in detail (the default since 2026-12-08), and
  one switch, Collapse rows, shows all of them in brief, one row each (`geo.html?brief`; the user chose all at once
  over one row at a time, 2026-12). The same switch makes every other row with lanes taller, one row per lane (no `h` needed;
  its one-row view is its data as it is). The score judges the brief view, which the order was tuned for; `--open all` scores the detailed one, now the default view
  (1383 against 404: taller rows make every split-off stack cost more rows, so it is only comparable with itself). Still glance at the
  expanded view when placing them: Ukraine between Estonia and Russia scores 371 collapsed, but expanded its Habsburg
  lane cuts the Russian Empire in two, so it sits under Poland (404), where both views work.
  The collapsed row is derived (`collapse()` in `geo/layout.js`); check what it came out as before trusting a score:
  print `p.seg` for the place from `geoLayout(GEO, NOW)`. Where it folds a lane somewhere silly (Venetia into the Two
  Sicilies), name the target as the lane's third value, `['hab', .13, 'it']`. Lanes of more than 5 get pairwise swaps
  only in `--lanes`; keep expanded lanes in geographic order unless the gain is big.
- Neighbour links the score can't see still matter for reading: interwar Poland's block reaching into Belarus needs
  Poland directly above Belarus with Belarus's Polish lane on top.

## 3. Apply

There is no `--write`: edit `geo/data.js` by hand.
- **Row order:** move whole place objects (`{ id: 'x', name: ..., t: [...] },`) within the region’s places list (`places: [...]` in `geo/data.js`, the second argument of `geoRegion` in the other files). A short
  Node script that splits the array on `/(?=^    \{ id: ')/m` (two spaces, not four, in the region files), reorders by id and joins it back is the safe way;
  check the count of places didn't change.
- **Lane order:** reorder the `[['id', share], ...]` list of that one entry; shares stay with their ruler. Keep a
  row's lanes on the same side across its periods unless the score says otherwise.
- New split segments follow the rule in the header of `geo/data.js`: split only while a second ruler held more than
  about a quarter of the land; shares should add up to 1 (`build.mjs` checks within 0.02).
- **Steady lanes in detailed rows.** Lanes used to get a minimum height each, so whenever a period had a different number
  of lanes than the one before, every boundary in the row moved; the user found this jarring (Germany 1807, 1813, 1864;
  Italy 1859–70). Across a run of periods keep the same lanes in the same order and only recolour one (Westphalia
  takes Hanover's lane) or move one shared boundary (Lombardy from Austria to Sardinia). A ruler can fill several
  neighbouring lanes (Prussia in 1866 lists itself once per state it absorbed); they draw as one block. Germany
  1800–1871 and Italy 1814–1870 are the examples.
  For **rows with lanes in general** (2026-12-10) the user wants lanes to be **rulers sized by their share**, not
  sub-regions: they turned down fixed regional lanes in the US row (Alaska, Louisiana, Texas...) as shapes with no
  explanation. What matters is that each year shows the right shares and the blocks are smooth, also against the rows
  above and below. So: list each ruler once per period, always stacked in **one fixed order for the row** (the US row:
  Indigenous nations on top, flowing from Canada's; then Russia, the US, Britain, the Dutch, France, Spain, Texas and
  Mexico at the bottom, flowing into Mexico's row), and choose that order so a ruler's lanes touch its own blocks in the
  neighbouring rows. Lane heights (laneHeights() in geo/layout.js) follow the shares, except that a ruler smaller than
  MINLANE (.75 rows: 13.5px at the 18px rows the page opens with; a label needs 13px, and .72 fell just short) gets that much. Neighbouring lanes with the same ruler count as one.
  **Fix busy rows in the data, not the drawing** (2026-12-10). The US row once had a dozen colonial dates with 1–3%
  toeholds (English, Dutch, Swedish), and every one drew label-sized: a staircase. The user turned down three drawing
  fixes in a row: a thin .2-row floor (many small steps, slivers that were mostly white border), share-scaled slivers,
  and sloped boundaries for gradual change. What worked: a few big milestones (1565, 1607, 1664, 1682, 1716, then the
  treaties), shares rounded so every lane is about 5% or more, and smaller colonies named in the notes instead. So a boundary
  moves only when a share changes or a small ruler comes or goes, and there is no need to pad periods to the same lane
  count (an earlier steady.mjs did that; it was retired).
- **No breaks inside a row, ever** (the user's rule, 2026-12-10: "all chronologically consecutive blocks like that
  should stay together everywhere"). Between back-to-back periods a ruler must not jump: one of its pieces ending while
  a new one starts that doesn't touch it. (A piece just ending, or a new piece elsewhere, like Prussia annexing
  Hanover, is fine.) geoLayout lists them as BREAKS, the score adds 50 each, `node build.mjs` prints them as warnings
  in both views, and `node geo/lanes.mjs <region> --apply` fixes them by reordering lanes with the fewest changes (run
  it until it reports 0 changes). Breaks win over joins to neighbouring rows: making the US and Canada rows break-free
  cost the cross-row join of France, and Britain got joined instead (on top of the US row, at the bottom of Canada's).
  Europe's cross-row score rose about 3% when every row was fixed. After editing a row, run the build and fix any
  break it reports before anything else.
- **Similar colours read as one ruler.** Fills are 84% light, so hues 10° apart look the same: the Dutch Republic
  (25°) read as Spain (15°) in the US row, and it is now 32°/100%. Check with a colour difference (ΔE, about 10 or more)
  when two rulers can sit side by side.

## 4. Verify and commit

1. `node build.mjs`: 0 errors and 0 breaks (else `node geo/lanes.mjs <region> --apply`). `node geo/score.mjs`: the
   score you expected, and no new big stacks.
2. `node build.mjs`: `places view: ... 0 errors`, writes `geo.html`.
   If you added a ruler or changed when one first or last holds land, give it a `q` (its Wikidata item, from
   `node wikidata/find.mjs "name"`), run `node wikidata/fetch.mjs geo` and `node wikidata/geocheck.mjs`, and look at
   any difference it lists: fix the row, or add the ruler to `GEO_ACCEPT` in `wikidata/config.mjs` if ours is right.
3. Open `http://localhost:8137/geo.html?debug` and look: one label per ruler you meant to join, lanes in readable
   order, labels still fitting. If the pane lost its tab, `preview_start` with name `timeline` again.
4. Commit locally with the score before and after and what moved (e.g. "score 305 → 215: Serbia above Montenegro
   and Bosnia"). Scores from before the moment-by-moment score aren't comparable. Pushing is a separate step the user asks for (`publish-release`).
