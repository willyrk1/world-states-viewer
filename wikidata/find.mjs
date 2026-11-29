// Look up Wikidata items by name, to find the QID for a state.
//   node wikidata/find.mjs "Kingdom of Hawaii" "Sokoto Caliphate"
//   node wikidata/find.mjs --untagged     suggest QIDs for every state in data/ that has no q:'…' yet
import { sparql, qid, wdDate, loadData } from './lib.mjs';

const UA = 'world-states-timeline/0.2 (data import script; Node fetch)';
async function search(name) {
  const u = new URL('https://www.wikidata.org/w/api.php');
  u.search = new URLSearchParams({ action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '8', format: 'json' });
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u, { headers: { 'User-Agent': UA } });
    if (r.ok) return (await r.json()).search.map(s => ({ q: s.id, label: s.label, desc: s.description || '' }));
    await new Promise(res => setTimeout(res, 1000 * (i + 1)));
  }
  return [];
}
// inception/dissolution for a few items
async function dates(ids) {
  if (!ids.length) return {};
  const rows = await sparql(`SELECT ?s ?prop ?t ?p WHERE { VALUES ?s { ${ids.map(i => 'wd:' + i).join(' ')} }
    VALUES (?prop ?psv) { (p:P571 psv:P571) (p:P576 psv:P576) } ?s ?prop ?st . ?st ?psv ?v . ?v wikibase:timeValue ?t ; wikibase:timePrecision ?p . }`);
  const out = {};
  for (const r of rows) { const o = (out[qid(r.s.value)] ??= { s: [], e: [] }); (r.prop.value.endsWith('P571') ? o.s : o.e).push(wdDate(r.t.value, r.p.value)); }
  return out;
}
// Items that look like states rank first.
const STATEY = /country|state|kingdom|empire|republic|sultanate|emirate|khanate|duchy|principality|confederation|caliphate|dynasty|monarchy|federation|union/i;

const args = process.argv.slice(2);
if (args[0] === '--untagged') {
  const { states } = loadData();
  for (const x of states.filter(x => !x.o.q)) {
    const hits = (await search(x.name)).filter(h => STATEY.test(h.desc) || STATEY.test(h.label));
    const d = await dates(hits.slice(0, 3).map(h => h.q));
    const best = hits.slice(0, 3).map(h => `${h.q} ${h.label} [${(d[h.q]?.s || []).join('/')}–${(d[h.q]?.e || []).join('/')}] ${h.desc}`);
    console.log(`${x.id}\t${x.name}\t${x.s || 'null'}–${x.e || 'null'}\t${best.join('  |  ') || '(none)'}`);
  }
} else {
  for (const name of args) {
    const hits = await search(name), d = await dates(hits.map(h => h.q));
    console.log(`# ${name}`);
    for (const h of hits) console.log(`${h.q}\t${h.label}\t${(d[h.q]?.s || []).join('/')}–${(d[h.q]?.e || []).join('/')}\t${h.desc}`);
  }
}
