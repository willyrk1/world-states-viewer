// Shared helpers for the Wikidata scripts.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE = path.join(ROOT, 'wikidata', 'cache');

const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'world-states-timeline/0.2 (data import script; Node fetch)';

// Run a SPARQL query, retrying the endpoint's frequent 502/429/timeouts.
export async function sparql(query, tries = 6) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ query }),
      });
      if (res.ok) return (await res.json()).results.bindings;
      if (i >= tries) throw new Error(`SPARQL HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await new Promise(r => setTimeout(r, 1500 * i));
  }
}

export const qid = uri => uri && uri.replace('http://www.wikidata.org/entity/', '');

// Wikidata time + precision -> 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (the data.js date format).
export function wdDate(time, precision) {
  const m = /^([+-]?\d+)-(\d\d)-(\d\d)/.exec(time);
  if (!m) return null;
  const y = String(Number(m[1]));
  const p = Number(precision);
  if (p >= 11) return `${y}-${m[2]}-${m[3]}`;
  if (p === 10) return `${y}-${m[2]}`;
  return y;
}

// Load the dataset the same way the page does: run the data/*.js files and read the globals.
export function loadData() {
  const order = JSON.parse(readFileSync(path.join(ROOT, 'data', 'files.json'), 'utf8'));
  const ctx = vm.createContext({});
  for (const f of order) vm.runInContext(readFileSync(path.join(ROOT, 'data', f), 'utf8'), ctx, { filename: f });
  const { REGIONS, DATA, EVENTS } = vm.runInContext('({REGIONS, DATA, EVENTS})', ctx);
  const states = [];
  for (const reg of REGIONS) for (const [id, name, s, e, o = {}] of DATA[reg.id] || []) states.push({ id, name, s, e, o, reg: reg.id });
  return { REGIONS, DATA, EVENTS, states };
}

const itemSet = ids => `VALUES ?s { ${ids.map(i => 'wd:' + i).join(' ')} }`;

// Label, sitelinks, coordinates, inception and dissolution, classes and succession links for a list of QIDs.
export async function fetchDetails(ids, label) {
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

// Load the places view the same way geo.html does: run geo/*.js and read GEO.
export function loadGeo() {
  const order = JSON.parse(readFileSync(path.join(ROOT, 'geo', 'files.json'), 'utf8'));
  const ctx = vm.createContext({});
  for (const f of order) vm.runInContext(readFileSync(path.join(ROOT, 'geo', f), 'utf8'), ctx, { filename: f });
  return vm.runInContext('GEO', ctx);
}
