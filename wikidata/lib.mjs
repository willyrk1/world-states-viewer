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
