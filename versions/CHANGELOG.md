v1 — first prototype: 245 states, 52 events, all connector curves drawn.
v2 — Idea #1: long connectors (other region or >12 rows apart) hidden; shown as "from X" / "→ X" tags; curve appears on hover/select.
Pending ideas: #2 fold never-changing states into one row per region; #3 focus/family view; era buttons; next/prev event stepping.
v2.1 — narrow screens: details panel starts collapsed so the chart gets the height.
v3 — Idea: per-region parent boxes ("France ↑", "United Kingdom ↑", "Soviet Union ↑") for parents with 3+ offspring in a region; children grouped under the box with short curves; selecting/hovering draws one line from the box to the real parent row. Smaller groups keep "from X" tags.
v3 — per-region parent boxes ("France ↑", "United Kingdom ↑", "Soviet Union ↑") for parents with 3+ offspring in a region; children grouped under the box with short curves; hover/select draws one line from the box to the real parent row. Smaller groups keep "from X" tags.
v4 — parent boxes centered vertically on their group, set 44px left of the first branch, curves fan out from the box; boxes take no row of their own and draw on top.
v5 — separate incoming boxes on the right for absorptions (clusters of 2+ within 5 years); single absorptions get a "→ X" tag. Outgoing boxes only feed new states.
v6 — row order: states that merged into a line group under it (Montenegro under Serbia); offshoots of the latest stage sit closest (Kosovo, Montenegro directly under Serbia).
v7 (unpublished) — extends back to 1800: about 80 pre-1900 states (Napoleonic Europe, the German and Italian states, Spanish American independence, the 19th-century kingdoms of Africa, Asia and the Pacific) and 23 events. Data split into data/<region>.js with Wikidata ids; display knobs and per-state overrides in display.js; build.mjs checks the data; Wikidata scripts in wikidata/.
