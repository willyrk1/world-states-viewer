// The dataset, split by region. build.mjs joins these files in the order given in data/files.json.
//
// States: [id, name, start, end, opts], listed in data/<region>.js
//   start / end: 'YYYY-MM-DD', 'YYYY-MM' or 'YYYY'; a leading '-' is BC ('-753-04-21' = 21 April 753 BC, no year 0). start null = existed before the chart starts
//     (DISPLAY.startYear in display.js); a start date earlier than that also works. end null = exists today.
//   opts.f   ids it came from (split, secession, independence)
//   opts.t   ids it merged into or was absorbed by
//   opts.r   id of the state whose row it continues (Czechia continues Czechoslovakia's row)
//   opts.n   names over time: [[date|null, name], ...]
//   opts.lim limited recognition (drawn dashed)
//   opts.q   Wikidata item, e.g. 'Q213'. wikidata/check.mjs compares dates and links against it.
//   opts.note, opts.aka (search aliases)
//   opts.began, opts.ended: one line on what happened on the start / end date (left out where the date is vague)
// How a state is drawn (hide, order, nesting, boxes, tags, colour) is set in display.js, not here.

// Regions, in display order. Each region's states live in data/<id>.js.
const REGIONS=[
{id:'eu',name:'Europe'},
{id:'ca',name:'Caucasus & Central Asia'},
{id:'me',name:'Middle East & North Africa'},
{id:'af',name:'Sub-Saharan Africa'},
{id:'sa',name:'South Asia'},
{id:'ea',name:'East Asia'},
{id:'se',name:'Southeast Asia & Oceania'},
{id:'am',name:'Americas'}];

const DATA={};
