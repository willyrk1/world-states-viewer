// Pull candidate states from Wikidata into wikidata/cache/*.json.
//   node wikidata/fetch.mjs            fetch everything
//   node wikidata/fetch.mjs ids        only refresh the items already tagged with q:'Q…' in data/
//   node wikidata/fetch.mjs geo        only fetch the places view's rulers (q on GEO.holders) into cache/geo.json
//
// The cache is committed, so the other scripts (review, check) run offline and diffs show what changed upstream.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { sparql, qid, fetchDetails, CACHE, loadData, loadGeo } from './lib.mjs';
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
if (mode === 'geo') {
  const ids = Object.values(loadGeo().holders).flatMap(h => [h.q || []].flat());
  write('geo.json', await inBatches([...new Set(ids)], 'places-view rulers'));
  process.exit(0);
}
if (tagged.length) write('tagged.json', await inBatches([...new Set(tagged)], 'tagged'));
if (mode === 'all') {
  const ids = [...new Set((await sparql(`SELECT DISTINCT ?s WHERE { ${candidates} }`)).map(b => qid(b.s.value)))];
  console.log(`${ids.length} candidates`);
  write('candidates.json', await inBatches(ids, 'candidates'));
}
