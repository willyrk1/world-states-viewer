// Settings for the Wikidata scripts. Edit freely.

// What fetch.mjs pulls: items that existed at some point between these years
// and have at least this many Wikipedia sitelinks (a rough notability filter).
export const FETCH = { from: 1800, to: 1900, minSitelinks: 10 };

// review.mjs hides candidates whose only "instance of" classes are in this list
// (not sovereign, or not a state at all). Add or remove class QIDs to change what it shows.
export const NOT_STATES = {
  Q133156: 'colony', Q1351282: 'crown colony', Q681026: 'crown land of Austria', Q1336152: 'princely state',
  Q164142: 'protectorate', Q1620908: 'historical region', Q11514315: 'historical period', Q19953632: 'former administrative territorial entity',
  Q19832712: 'historical administrative division', Q1621034: 'historical territory', Q515: 'city', Q1549591: 'big city',
  Q747074: 'comune of Italy', Q164950: 'dynasty', Q2472587: 'people', Q55097243: 'defunct organization', Q902814: 'border city',
  Q171441: 'enclave', Q5589178: 'regime', Q846025: 'Mahajanapada',
};

// review.mjs skips these candidates: QID -> why. (Reviewed and rejected, so they stop showing up.)
export const IGNORE = {};

// check.mjs stays quiet about these differences: state id -> ['start' | 'end' | 'links'].
// Use it once you have looked at a difference and decided data/ is right.
export const ACCEPT = {
  // Wikidata's item for the modern country carries a medieval founding date, a later constitution or
  // the date of a different predecessor; our row shows when it became sovereign in its current line.
  uk: ['start'], monaco: ['start'], netherlands: ['start'], romania: ['start'], hungary: ['start'], poland2: ['start'],
  estonia2: ['start'], latvia2: ['start'], georgia2: ['start'], saudi: ['start'], oman: ['start'], ethiopia: ['start'],
  bhutan: ['start'], syria2: ['start'], kuwait: ['start'], qatar: ['start'], nigeria: ['start'], sierraleone: ['start'],
  srilanka: ['start'], timor: ['start'], laos: ['start'], malaysia: ['start'], hyderabad: ['start'], cuba: ['start'],
  domrep: ['start'], colombia: ['start'], venezuela: ['start'], chile: ['start'], barbados: ['start'], stkitts: ['start'],
  austria2: ['start', 'links'], guatemala: ['start'], honduras: ['start'], nicaragua: ['start'], costarica: ['start'],
  liberia: ['start'], uruguay: ['start'], guineabissau: ['start'], malifed: ['start'], yemenn: ['start'],
  // Restored states: Wikidata's item spans the older state too.
  tuscany: ['start'], parma: ['start', 'end'], modena: ['start', 'end'], mecklenburg: ['start', 'end'], hessekassel: ['start', 'end'],
  // Our item covers more than Wikidata's (earlier names on the same row).
  ah: ['start'], korea1: ['start'], etruria: ['start'], serbia1: ['start'], hawaii: ['end'], cisalpine: ['end', 'links'],
  batavian: ['end'], germany: ['start', 'end', 'links'], gdr: ['links'], fry: ['end'],
  // We end sovereignty at the protectorate or the loss of independence; Wikidata ends at annexation or abolition.
  prussia: ['end', 'links'], bavaria: ['end'], wurttemberg: ['end'], baden: ['end'], hesse: ['end'], saxony: ['end'],
  transvaal1: ['end'], zulu: ['end'], ashanti: ['end'], merina: ['end'], buganda: ['end'], nguyen: ['end'], tahiti: ['end'],
  mahdist: ['end'],
  // Our date is the one we chose among several defensible ones (declaration vs recognition, treaty vs effect).
  greece: ['start'], nejd2: ['start'], sikh: ['start'], ofs: ['start'], armenia2: ['start'], bahrain: ['start'],
  bosnia: ['start'], djibouti: ['start'], twosicilies: ['end'], krakow: ['end'], ottoman: ['end'], bukhara: ['end'],
  hejaz: ['end'], congofree: ['end'],
  // Wikidata succession links we don't draw.
  hre: ['links'], mughal: ['links'], frca: ['links'], grancol: ['links'],
};
