# World States Timeline

An interactive timeline of every sovereign state since 1900, showing how states formed, split, merged and were renamed. Years run left to right; you can zoom the years and rows independently, search states and events, and jump straight to an event such as the Velvet Divorce.

Live version: https://claude.ai/artifact/KuqdfU9ScW43rahFxHc6fh

## Files

- `data.js`: the dataset. `REGIONS`, `DATA` (states by region) and `EVENTS` (named events).
- `app.js`: the viewer. It draws on a canvas and handles layout, zoom/pan, search, the details panel and deep links.
- `head.html`: the page shell and CSS.
- `build.py`: joins the three files into one self-contained `index.html`. Run `python build.py`.
- `versions/`: snapshots of each published version, plus `CHANGELOG.md`.

## Data format (data.js)

Each state is `[id, name, start, end, opts]`:
- `start` / `end` are `'YYYY-MM-DD'`, `'YYYY-MM'` or `'YYYY'`. `null` start means it existed before 1900; `null` end means it still exists.
- `opts.f`: ids it came from (a split or independence)
- `opts.t`: ids it merged into or was absorbed by
- `opts.r`: id of the state whose row it continues (e.g. Czechia continues Czechoslovakia's row)
- `opts.n`: names over time, `[[date|null, name], ...]`
- `opts.lim`: limited recognition (drawn dashed)
- `opts.note`, `opts.aka` (search aliases)

Events are `{id, n, aka, a, b, ids, d}`: id (letters/digits/hyphens, used as the URL `#hash`), name, aliases, start and end dates, the states involved, and a description.

## Layout rules (app.js)

- States that share a row (`r`) form a chain. Chains nest under the chain they came from within the same region. Offshoots of the latest stage sit closest.
- Long links (another region, or more than 12 rows away) become "from X" / "→ X" tags. Their curve shows on hover or select.
- A parent with 3+ offshoots in a region gets a local outgoing box (e.g. "France ↑"). Groups of 2+ absorptions within 5 years get an incoming box on the right. Selecting a state draws one line from its box up to the real parent row.

## Open ideas

1. Fold states that never change (Switzerland, Andorra…) into one row per region.
2. A focus view that shows only a state's family.
3. Era buttons: Empires collapse 1914–23, Decolonization 1945–80, End of the Cold War 1989–93.
4. Next/previous event stepping.
5. Extend back to 1800 or earlier and pull the data from Wikidata (start/end dates, "replaces" and "replaced by" links), keeping `data.js` as the format.
