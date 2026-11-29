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
export const ACCEPT = {};
