# World States Timeline

An interactive timeline of every sovereign state since 3100 BC, showing how states formed, split, merged and were renamed. Years run left to right; you can zoom the years and rows independently, search states and events, and jump straight to an event such as the Velvet Divorce or the Unification of Italy.

The years navigator in the header shows all the years with the span on screen highlighted: drag either end of the highlight to change the first or last year shown, drag the highlight to slide both, or click the line to centre there. It replaces the old Years +/− buttons (the + and − keys and Ctrl/⌘+scroll still zoom the years). Undock floats it over the chart (bottom left at first), where its top bar moves it and its corner resizes it; Dock puts it back. Whether it is docked, and where it floats, are remembered in the browser.

The first visit shows a four-step tour (reading the chart, moving around, the years navigator, search); the ? button in the header or the ? key shows it again. It is skipped when the link opens a state or event, and once seen it is remembered in the browser (`wst-tour`).

The address keeps up with the view, so a bookmark or a shared link opens exactly what was on screen: `#s-france&y=1463.54,1859.6&rh=17&top=s-monaco,0.26` is the selection (a state `s-<id>` or an event id), the first and last year shown (`y`, on the chart's number line), the row height (`rh`) and the row at the top edge with how far down it is in rows (`top`, a state of that row or `h-<region>` for a region header). A link with only the selection (`#s-france`, `#velvet-divorce`) zooms to it as before. The places view does the same: `geo.html?r=af#p=hungary&h=ott&t=1600&y=1450,1700&rh=40&top=serbia,0.5` (`p` a country, `h` a ruler, both a block, `t` the year picked; the region and `?brief` stay in the query).

Rows fit the years shown: a row with nothing in those years closes up, so panning to AD 300 does not leave a screen of empty rows. Rows open and close as you pan or zoom; the selected state's row (or an event's) stays open. The Fit rows button turns this off to keep every row in place; the choice is remembered in the browser.

Live version (v19.1, from 3100 BC): https://willyrk1.github.io/world-states-viewer/ (published with GitHub Pages from `main`; older versions under `versions/`, e.g. https://willyrk1.github.io/world-states-viewer/versions/v8.html). The earlier claude.ai artifact (https://claude.ai/artifact/KuqdfU9ScW43rahFxHc6fh) is frozen at v8.4.

## Places view (prototype)

`geo.html` asks the question the other way round: who ruled the land of each of today's countries? It covers 193 of today’s countries, each region from its earliest state in the states view: Egypt in 3100 BC for the Middle East and North Africa, Kerma in 2500 BC for Sub-Saharan Africa, the Xia in 2070 BC for East Asia, Minoan Crete in 1900 BC for Europe, the Kuru in 1200 BC for South and Central Asia, and Monte Albán in 500 BC for the Americas. The six regions are picked from the header: Europe (all but the microstates, plus Turkey, Cyprus and the Caucasus); the Middle East and North Africa; Sub-Saharan Africa; South and Central Asia; East and Southeast Asia and Oceania; and the Americas. Europe is the most detailed; the other regions show the main rulers and the big changes, with lanes only for the big divisions, and land that no state held as "Local peoples", "Indigenous nations" and the like. Before AD 1 they show the ancient states (Egypt, Sumer, Akkad, Babylon, Assyria, the Hittites, Persia, Alexander and his successors, the Roman Republic, Carthage, the Maurya, the Shang, Zhou and Qin) and, where there was none, peoples such as "Bronze Age peoples" and the Celts (rulers for peoples change name over time, so Bronze Age peoples become Celts about 800 BC). Before 1200 the rows show the empires and peoples of antiquity and the early middle ages: Rome (one ruler with Byzantium, called the Roman Empire until 395), the Western Roman Empire, the Germanic kingdoms, the Franks and East Francia (shown as one ruler, the Holy Roman Empire from 962, until the fall of Henry the Lion in 1180, after which its princes are shown), Parthia and the Sasanians, the caliphates and their successors, the Han, Tang and the Chinese dynasties between them, and peoples with no state, such as "Germanic peoples", "Slavic peoples" and "Berber tribes". `geo.html?r=af` opens a region, and search finds countries, rulers and notes in every region. Each row is a present-day country, coloured by who held most of that land at the time. Where neighbouring rows share a ruler they join into one block, so Yugoslavia is one block across seven rows that splits into today’s seven states. Where a land was divided among many small states (the Holy Roman Empire and the German Confederation, Italy before unification), one grouped ruler, "German states" or "Italian states", stands for them. By default every row with more than one ruler is drawn taller, one row per lane at its busiest (each lane at least 0.72 rows), so lanes such as Wallachia and Moldavia in Romania or Northern Cyprus get their labels at the zoom the page opens with; it draws them the same, only taller. Germany, Italy, Poland and Ukraine go further: in detail, each is several rows tall (`h` in `geo/data.js`) and shows small states and minority rulers as lanes of their own (Saxony, the Papal States, Habsburg Galicia, East Germany), with the same minimum, so Germany is 10 rows tall and Italy 7. The **Collapse rows** switch in the header (or the same button in a country's panel) shows every country as one row. Clicking a block opens that ruler's time in that country, with a breadcrumb back to the whole country; the notes shown are the ones that name the ruler or cover a time it held the whole country; collapsed, each of these is one row worked out from that detail: small states fold into a group ruler ("German states", "Italian states"; a holder's `grp`), and lanes under 15% fold into a neighbouring lane, or into the lane named as their third value (`[id, share, into]`). `geo.html?brief` opens the collapsed view. Otherwise a row splits into lanes while a second ruler held more than about a quarter of the land, and vassal, autonomous and puppet states are hatched in their overlord's colour. The shares are rough estimates, and wartime occupations are shown as the occupier. Each region's start year is its `start` (a historian's year: -3100 is 3100 BC), and dates are written as in the states view ('-753-04-21' is 21 April 753 BC). The data is in `geo/data.js` (the format, and Europe) and one file per other region (`geo/me.js`, `af.js`, `sa.js`, `ea.js`, `am.js`, listed in `geo/files.json`); rulers are shared by all regions, so each ruler id is unique across them. The years navigator in its header works as in the states view (drag either end, slide it, click the line; Undock floats it over the chart) and shares that view's remembered dock setting. The viewer is in `geo/app.js` and `geo/head.html`. `node build.mjs` checks the data and writes `geo.html` too; the preview serves it at http://localhost:8137/geo.html. The Places view button in the timeline's header links to it, and its States view button links back.

Row and lane order decide which rulers stay in one block. `node geo/score.mjs` scores the order in `geo/data.js` moment by moment: wherever a ruler shows as two or more separate stacks of rows at the same time, every stack but the tallest costs its height for as long as it lasts, in row-years (lower is better), and it lists those stacks. `--region id` scores another region (default eu). `--search [steps]` anneals over row and lane order and prints the best order it finds, to copy into `geo/data.js` by hand; `--order id,id,...` scores another row order, and `--lanes` finds the best lane orders for a row order. It scores with every expandable row collapsed, as the page opens; `--open id,id` (or `--open all`) scores with those expanded. `geo.html?debug` shows the score on the page and lists the stacks in the console. The block building and the score live in `geo/layout.js`, shared by the page and the script. The project skill `.claude/skills/geo-layout` walks through scoring, searching and applying an order.

## Working on it

Needs only Node (18+). No packages to install.

```
node serve.mjs          # preview at http://localhost:8137, rebuilt on every reload
node build.mjs          # check the data and write index.html (the single self-contained page)
node build.mjs --check  # check only
```

`build.mjs` stops on errors (unknown ids, bad dates, overlapping states on one row, broken events) and prints warnings.

## Files

| What you want to change | File |
| --- | --- |
| A state's dates, names, links | `data/<region>.js` (`eu`, `ca`, `me`, `af`, `sa`, `ea`, `se`, `am`) |
| Regions and the data format | `data/regions.js` |
| Named events | `data/events.js` |
| How anything is drawn: start year, sizes, link/box rules, shaded periods, colours, per-state placement | `display.js` |
| Page shell and CSS | `head.html` |
| The viewer itself | `app.js` |
| Wikidata import and checks | `wikidata/` |

`index.html` is generated; don't edit it by hand. `versions/` holds the published snapshots v1–v19.1 and their changelog.

## Data format (data/*.js)

Each state is `[id, name, start, end, opts]`:
- `start` / `end` are `'YYYY-MM-DD'`, `'YYYY-MM'` or `'YYYY'`. `null` start means it existed before the chart starts (`DISPLAY.startYear`); `null` end means it still exists.
- `opts.f`: ids it came from (a split or independence)
- `opts.t`: ids it merged into or was absorbed by
- `opts.r`: id of the state whose row it continues (Czechia continues Czechoslovakia's row; Algeria continues the Regency of Algiers)
- `opts.n`: names over time, `[[date|null, name], ...]`
- `opts.lim`: limited recognition (drawn dashed)
- `opts.q`: the Wikidata item, e.g. `'Q170174'`
- `opts.note`, `opts.aka` (search aliases)
- `opts.began`, `opts.ended`: one short line on what happened on the start / end date ("Lost the Gothic War: …", "Annexed by Prussia after …"), shown under **Beginning and end** in the details panel. Left out where the date is approximate or nothing marks it.

Events are `{id, n, aka, a, b, ids, d}`: id (letters/digits/hyphens, used as the URL `#hash`), name, aliases, start and end dates, the states involved, and a description.

### What counts as a state

Sovereign states and a few de facto ones. Protectorates, colonies, vassals and member states of the Holy Roman Empire are not shown as states: a state's line ends when it became a protectorate or was annexed, and starts when it became sovereign. Wartime occupations with a government in exile are shown as continuous. A few judgment calls are written into each state's `note`.

## Display controls (display.js)

Global knobs: `startYear`, row/header/axis sizes, `headerGap` (space below each region header), `farRows` (when a link becomes a "from X" tag), `parentBoxMin`, `lanes` (lanes or boxes for outside parents), `incomingBoxMin` / `incomingBoxYears`, `boxGap`, shaded `bands` (the Hundred Years’ War, the Italian Wars, the Thirty Years’ War, the War of the Spanish Succession, the Seven Years’ War, the French Revolutionary and Napoleonic Wars, the World Wars), region `colors`.

Per-state overrides go in `DISPLAY.states`, keyed by state id:

| Option | Effect |
| --- | --- |
| `hide: true` | leave the state out (links to it are dropped) |
| `order: n` | sort among its siblings, lower first (default 0) |
| `under: 'id'` | nest this state's row under the row of `'id'` (same region) |
| `under: false` | make it a top-level row |
| `before: 'id'` / `after: 'id'` | move this top-level row (with everything nested under it) right above / below the top-level row holding `'id'` (or the lane group of `'id'`, e.g. `'ottoman'` in Europe); also reorders two rows inside one box group (e.g. both under "Spain ↑"); applied in the order listed |
| `box: false` / `true` | never / always group the states linked to it (as a lane or boxes) |
| `lane: true` / `false` | show this outside parent as a lane / as boxes (overrides `lanes`) |
| `links: 'tag'` / `'curve'` | force its links to text tags / curves |
| `color: '#rrggbb'` | line colour instead of the region colour |
| `newRow: true` | start this state on a row of its own instead of continuing its `r` row (later states on that row come along); the details panel still shows the continuity |

Example: `parma: { under: 'italy' }` keeps the restored Duchy of Parma with Italy, although it came "from France".

## Layout rules (app.js)

- States that share a row (`r`) form a chain. Chains nest under the chain they came from within the same region (or the one set with `under`). Nested rows, like rows under a lane, are ordered so the curves do not cross: states only ever absorbed by the parent first, earliest on top; then states that became independent of it, latest on top (a state absorbed and later independent again sorts by its independence). That order is then fine-tuned by counting crossings of every curve that starts or ends in the group (to the parent, to rows above or below the group, or between rows of the group), including whether a long link turns into a text tag; a crossing next to a line's start or end counts 0.2. Rows move to wherever the total drops, with `curveLengthCost` (0 by default) optionally penalising long curves. `order` overrides all of this.
- Long links (another region, or more than `farRows` rows away) become "from X" / "→ X" tags. Their curve shows on hover or select.
- A parent from another region with `parentBoxMin`+ linked states in a region gets grouped there. With `lanes: true` (the default) it gets one thin lane row named after it at the top of the group (e.g. "United Kingdom" in Africa), and every split from it and merge into it connects to the lane at its own date. Rows in a group are ordered so the curves do not cross: states only ever absorbed by that parent come first, earliest on top; then states that became independent of it, latest on top (a state absorbed and later independent again sorts by its independence). With `lanes: false` it gets a local outgoing box (e.g. "Spain ↑"). Groups of `incomingBoxMin`+ absorptions within `incomingBoxYears` then get an incoming box on the right. Selecting a state draws one line from its box to the real parent row.

## Debugging the layout

With `node serve.mjs` running:

- `http://localhost:8137/?debug` shows how many curves cross a line and the weighted score the layout minimises (in the subtitle), and rings each crossing in red (small rings: next to a line's start or end, weight 0.2).
- `?try={"tuscany":{"newRow":true}}` (URL-encoded) applies extra `display.js` overrides for that load only, to try them before editing the file.
- In the browser console, `TIMELINE_DEBUG` lists the crossings (`crossings`, `byRow`), the `newRowCandidates`, and has `measure(overrides)` (the score with those overrides) and `greedy(ids, make)` (tries each and keeps what lowers the count).

The project skill `.claude/skills/uncross-layout` walks through using these to tidy a region.

## Wikidata (wikidata/)

`data/` is the source of truth and is edited by hand. Wikidata is used to find states and to check ours:

```
node wikidata/fetch.mjs           # pull candidate states (1800–1900 by default) and the tagged ones into wikidata/cache/
node wikidata/fetch.mjs ids       # refresh only the states already tagged with q
node wikidata/review.mjs          # candidates not yet in data/, as TSV (region guessed from coordinates)
node wikidata/review.mjs --stub Q170588   # a data/ line to start from
node wikidata/find.mjs "Kingdom of Fiji"  # search Wikidata by name
node wikidata/check.mjs           # where our dates and links disagree with Wikidata
node wikidata/fetch.mjs geo       # the places view's rulers (q on GEO.holders) into wikidata/cache/geo.json
node wikidata/geocheck.mjs        # where a ruler's first or last date in the places view disagrees with Wikidata
```

Settings are in `wikidata/config.mjs`: the years and notability threshold to fetch, which Wikidata classes are not states, candidates to ignore, and differences you have reviewed and accepted (`ACCEPT`). The cache is committed so the review and check scripts run offline and diffs show what changed upstream.

The places view's rulers carry their own `q` (their first and last names can be different items). Only when a ruler first and last holds land is checked; the dates in between (a province changing hands) are the places view's own estimates, and differences reviewed and kept go in `GEO_ACCEPT`.

Wikidata is a guide, not an authority: its items often cover a different span than ours (it dates "United Kingdom" from 1922 and keeps 1801–1922 as a separate item, and gives many states their medieval founding date). Expect `check.mjs` to report differences that are deliberate; accept those in `config.mjs`.

## Open ideas

1. Fold states that never change (Switzerland, Andorra…) into one row per region.
2. A focus view that shows only a state's family.
3. Era buttons: Napoleonic Europe 1800–15, Latin American independence 1810–30, Empires collapse 1914–23, Decolonization 1945–80, End of the Cold War 1989–93.
4. Next/previous event stepping.
5. More pre-1900 states: the smaller German states, Indian and Malay states that kept their sovereignty, more African kingdoms (Lesotho, Eswatini, the Toucouleur and Wassoulou empires). `wikidata/review.mjs` lists candidates.
