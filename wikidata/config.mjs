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

// geocheck.mjs stays quiet about these differences: places-view holder id -> ['start' | 'end'].
export const GEO_ACCEPT = {
  // Reviewed 2026-12-14. Nearly all are by design: a ruler starts in the places view when it took the land a row shows
  // and ends when that land passed to another ruler, while Wikidata dates the polity (Bavaria ends in 1871 when it
  // joins the German Empire, not in 1918; Venice starts in 1204 with its Greek lands). Others are Wikidata items that
  // cover more than our ruler (Spain, Hungary, Switzerland) or dates we chose among defensible ones (a capital's fall
  // vs the peace). New differences after this list are worth a look.
  abb: ['end'], adal: ['end'], aq: ['start'], ara: ['end'], ash: ['start', 'end'], ayy: ['end'], azt: ['start', 'end'],
  ba: ['start'], bad: ['end'], bah: ['end'], bas: ['start'], bav: ['end'], bd: ['start'], berg: ['start'],
  bg: ['start'], bh: ['start'], boh: ['end'], bos0: ['end'], brk: ['end'], bsac: ['start', 'end'], bt: ['start'],
  bug: ['start', 'end'], buk: ['end'], bur: ['start', 'end'], cas: ['end'], cfs: ['end'], ch: ['start'], cha: ['end'],
  cl: ['start'], co: ['start'], cr: ['start'], cs: ['end'], cu: ['start'], dj: ['start'], dr: ['start'],
  dzu: ['start', 'end'], ee: ['start'], egy: ['end'], eic: ['start', 'end'], epi: ['start'], epl: ['start', 'end'],
  er: ['start'], es: ['start'], fca: ['end'], fi: ['start'], fj: ['end'], frn: ['end'], fry: ['end'], gaz: ['start'],
  geo0: ['end'], gh: ['start', 'end'], gor: ['end'], gr: ['start'], gt: ['start'], hab: ['end'], ham: ['start'],
  han: ['end'], hau: ['end'], hbc: ['end'], hej: ['end'], het: ['start', 'end'], hn: ['start'], hou: ['start'],
  hth: ['start', 'end'], hu: ['start'], hun: ['end'], ie0: ['start'], ifat: ['start'], ilk: ['end'],
  inc: ['start', 'end'], ion: ['start', 'end'], isis: ['start'], it: ['start'], jaf: ['end'], jal: ['end'],
  jol: ['start'], jos: ['start'], kal: ['start', 'end'], kgo: ['start', 'end'], kh: ['start', 'end'], kn: ['start'],
  kqk: ['end'], la: ['start'], lat: ['end'], leo: ['end'], lr: ['start'], lt: ['start'], lu: ['start'], malie: ['end'],
  malifed: ['start', 'end'], mil: ['end'], mn: ['start'], mon: ['end'], mrv: ['end'],
  mug: ['start'], mut: ['start', 'end'], mxe: ['start'], nav: ['end'], ncy: ['start'], ng: ['start'], nl: ['start'],
  nov: ['start'], ntc: ['start'], ofs: ['start', 'end'], ott: ['end'], oyo: ['start', 'end'], par: ['start', 'end'],
  ph1: ['start'], pl: ['start'], ptl: ['start'], qa: ['start'], qng: ['start'], qq: ['start', 'end'], roc: ['start'],
  sadr: ['start'], sax: ['end'], sco: ['end'], sdf: ['start'], sha: ['start'], shb: ['start'], sia: ['start'],
  sic0: ['end'], sic: ['start', 'end'], sik: ['start'], sl: ['start'], srb0: ['end'], srb: ['start'], srv: ['end'],
  ss: ['start'], sur: ['start', 'end'], svn: ['start'], tah: ['end'], tal: ['start'], tib: ['end'], tlem: ['end'],
  tng: ['start'], tr: ['start'], trn: ['start'], tun: ['end'], tx: ['end'], tz: ['start'], uar: ['end'], uy: ['start'],
  ve: ['start'], ven: ['start', 'end'], vfr: ['end'], vij: ['start', 'end'], voc: ['start', 'end'], wls: ['end'],
  wue: ['end'], zar: ['end'], znz: ['start'], zunr: ['start', 'end'],
};
