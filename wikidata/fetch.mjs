// Pull candidate states from Wikidata into wikidata/cache/*.json.
//   node wikidata/fetch.mjs            fetch everything
//   node wikidata/fetch.mjs ids        only refresh the items already tagged with q:'Q…' in data/
//
// The cache is committed, so the other scripts (review, check) run offline and diffs show what changed upstream.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { sparql, qid, wdDate, CACHE, loadData } from './lib.mjs';
import { FETCH } from './config.mjs';

mkdirSync(CACHE, { recursive: true });

// Items that look like states and existed at some point in [FETCH.from, FETCH.to].
const candidates = `
  { ?s wdt:P31/wdt:P279? wd:Q3024240 } UNION { ?s wdt:P31 wd:Q3624078 } UNION { ?s wdt:P31 wd:Q6256 }
  UNION { ?s wdt:P31 wd:Q10711424 } UNION { ?s wdt:P31 wd:Q99541706 }
  OPTIONAL { ?s wdt:P571 ?inc0 } OPTIONAL { ?s wdt:P576 ?dis0 }
  FILTER(BOUND(?inc0) || BOUND(?dis0))
  FILTER(!BOUND(?inc0) || YEAR(?inc0) <= ${FETCH.to})
  FILTER(!BOUND(?dis0) || YEAR(?dis0) >= ${FETCH.from})
  ?s wikibase:sitelinks ?sl . FILTER(?sl >= ${FETCH.minSitelinks})`;

const itemSet = ids => `VALUES ?s { ${ids.map(i => 'wd:' + i).join(' ')} }`;

async function fetchDetails(ids, label) {
  const where = itemSet(ids);
  // 1. label, sitelinks, coordinates, continent
  const base = await sparql(`SELECT DISTINCT ?s ?label ?sl ?coord ?cont WHERE {
    ${where}
    ?s wikibase:sitelinks ?sl .
    OPTIONAL { ?s rdfs:label ?label FILTER(LANG(?label) = "en") }
    OPTIONAL { ?s wdt:P625 ?coord } OPTIONAL { ?s wdt:P30 ?cont }
  }`);
  console.log(label);
  // 2. inception / dissolution with precision and rank (deprecated statements skipped)
  const dates = await sparql(`SELECT ?s ?prop ?t ?p ?rank WHERE {
    ${where}
    VALUES ?prop { p:P571 p:P576 }
    ?s ?prop ?st . ?st wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)
    ?st ?psv ?v . VALUES ?psv { psv:P571 psv:P576 } ?v wikibase:timeValue ?t ; wikibase:timePrecision ?p .
  }`);
  // 3. classes (instance of)
  const classes = await sparql(`SELECT ?s ?c ?cl WHERE {
    ${where}
    ?s wdt:P31 ?c . OPTIONAL { ?c rdfs:label ?cl FILTER(LANG(?cl) = "en") }
  }`);
  // 4. succession links: replaces, replaced by, follows, followed by, (country) capital
  const links = await sparql(`SELECT ?s ?prop ?o ?ol WHERE {
    ${where}
    VALUES ?prop { wdt:P1365 wdt:P1366 wdt:P155 wdt:P156 }
    ?s ?prop ?o . OPTIONAL { ?o rdfs:label ?ol FILTER(LANG(?ol) = "en") }
  }`);

  const items = {};
  const it = s => (items[qid(s)] ??= { q: qid(s), label: null, sitelinks: 0, coord: null, continents: [], inception: [], dissolved: [], classes: [], replaces: [], replacedBy: [], follows: [], followedBy: [] });
  for (const b of base) {
    const x = it(b.s.value);
    x.label = b.label?.value ?? x.label;
    x.sitelinks = Number(b.sl.value);
    if (b.coord) { const m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord.value); if (m) x.coord = [Number(m[1]), Number(m[2])]; }
    if (b.cont && !x.continents.includes(qid(b.cont.value))) x.continents.push(qid(b.cont.value));
  }
  for (const b of dates) {
    const x = it(b.s.value), key = b.prop.value.endsWith('P571') ? 'inception' : 'dissolved';
    const d = wdDate(b.t.value, b.p.value), pref = b.rank.value.endsWith('PreferredRank');
    if (d && !x[key].some(v => v.d === d)) x[key].push({ d, pref });
  }
  for (const b of classes) { const x = it(b.s.value); if (!x.classes.some(c => c.q === qid(b.c.value))) x.classes.push({ q: qid(b.c.value), label: b.cl?.value ?? null }); }
  const KEY = { P1365: 'replaces', P1366: 'replacedBy', P155: 'follows', P156: 'followedBy' };
  for (const b of links) {
    const x = it(b.s.value), k = KEY[b.prop.value.split('/').pop()];
    if (!x[k].some(o => o.q === qid(b.o.value))) x[k].push({ q: qid(b.o.value), label: b.ol?.value ?? null });
  }
  return Object.values(items).sort((a, b) => b.sitelinks - a.sitelinks);
}

const write = (name, data) => {
  writeFileSync(path.join(CACHE, name), JSON.stringify(data, null, 1) + '\n');
  console.log(`wrote wikidata/cache/${name}`);
};

const mode = process.argv[2] || 'all';
// Items already referenced from data/ (q:'Q…'), so check.mjs can compare them.
const tagged = loadData().states.flatMap(x => (x.o.q ? [x.o.q] : []));
const inBatches = async (ids, label) => {
  const out = [];
  for (let i = 0; i < ids.length; i += 120) out.push(...(await fetchDetails(ids.slice(i, i + 120), `${label} ${i + 1}-${Math.min(ids.length, i + 120)}`)));
  return out.sort((a, b) => b.sitelinks - a.sitelinks);
};
if (tagged.length) write('tagged.json', await inBatches([...new Set(tagged)], 'tagged'));
if (mode === 'all') {
  const ids = [...new Set((await sparql(`SELECT DISTINCT ?s WHERE { ${candidates} }`)).map(b => qid(b.s.value)))];
  console.log(`${ids.length} candidates`);
  write('candidates.json', await inBatches(ids, 'candidates'));
}
