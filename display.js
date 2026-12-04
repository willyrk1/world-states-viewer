// How the chart looks and lays out. Every knob is here; app.js reads DISPLAY and nothing else is hard-coded.
// After editing, run `node build.mjs` and reload index.html.
const DISPLAY = {
  // Left edge of the chart. A state whose start is null existed before this year
  // and is drawn with a dotted lead-in.
  startYear: -3100, // 3100 BC, the unification of Egypt (the earliest state); BC years are negative (no year 0)

  // ---- Sizes (px) ----
  axisHeight: 30,      // year axis at the top
  headerHeight: 28,    // region header rows
  headerGap: 6,        // space between a region header and its first row
  rowHeight: 17,       // initial row height (the Rows +/- buttons change it, 5..44)

  // ---- Connectors ----
  // A split/merge link becomes a "from X" / "→ X" text tag instead of a curve when its ends are
  // in different regions or more than this many rows apart. The curve still shows on hover/select.
  farRows: 12,
  // A parent in another region with at least this many offshoots (or absorbed states) in one region
  // gets grouped there.
  parentBoxMin: 3,
  // How such a group shows the outside parent:
  //   true  = one lane: a thin row named after the parent at the top of the group; every split from
  //           it and merge into it in that region connects there at its own date
  //   false = boxes: an outgoing "France ↑" box on the left plus incoming boxes for absorptions
  // Per parent: states.<id>.lane = true / false.
  lanes: true,
  // Absorptions into the same parent at most this many years apart share an incoming box on the right,
  // if there are at least incomingBoxMin of them.
  incomingBoxMin: 2,
  incomingBoxYears: 5,
  boxGap: 44,          // gap between a box and the first/last link it feeds
  // Rows under one parent are ordered to avoid crossing curves (each crossing costs 1). Each row a curve
  // passes can cost this much too, to pull linked rows closer to their parent; 0 = only crossings count, and
  // where they tie the default order stands (absorptions earliest first, independences latest first).
  curveLengthCost: 0,

  // ---- Shaded periods (drawn behind everything, labelled at the bottom) ----
  bands: [
    { from: '1337-05-24', to: '1453-10-19', label: 'Hundred Years’ War' },
    { from: '1494-09-02', to: '1559-04-03', label: 'Italian Wars' },
    { from: '1618-05-23', to: '1648-10-24', label: 'Thirty Years’ War' },
    { from: '1701-07-09', to: '1714-09-07', label: 'War of the Spanish Succession' },
    { from: '1756-05-17', to: '1763-02-15', label: 'Seven Years’ War' },
    { from: '1792-04-20', to: '1802-03-25', label: 'French Revolutionary Wars' },
    { from: '1803-05-18', to: '1815-11-20', label: 'Napoleonic Wars' },
    { from: '1914-07-28', to: '1918-11-11', label: 'World War I' },
    { from: '1939-09-01', to: '1945-09-02', label: 'World War II' },
  ],

  // ---- Region colours ----
  colors: {
    light: { eu: '#2563c9', ca: '#9a5b22', me: '#c27410', af: '#1f8f50', sa: '#d13b30', ea: '#b02a78', se: '#12878d', am: '#6447c0' },
    dark:  { eu: '#6ea2ff', ca: '#d99a5c', me: '#f0a640', af: '#5cc985', sa: '#ff7a6e', ea: '#ee6fb0', se: '#4fd0d4', am: '#a28cff' },
  },

  // ---- Per-state overrides, keyed by state id ----
  // hide: true          leave the state out of the chart (links to it are dropped)
  // order: n            sort among its siblings: lower first (default 0). Siblings are the top-level
  //                     rows of a region, or the rows nested under one chain.
  // under: 'id'         nest this state's row chain under the chain of 'id' (same region)
  // under: false        never nest it; make it a top-level row
  // before: 'id'        put this top-level row (and everything nested under it) right above the
  // after: 'id'         top-level row holding 'id' / right below it. Applied in the order listed here.
  //                     Also works between two rows of one box group (e.g. both under "Spain ↑").
  // box: false          never group the states linked to this one (no lane or box); true = always (even below parentBoxMin)
  // lane: true / false  for a grouped parent: show it as a lane / as boxes (overrides `lanes` above)
  // links: 'tag'        always show this state's split/merge links as text tags
  // links: 'curve'      always draw them as curves, however far apart
  // color: '#rrggbb'    line colour (both themes) instead of the region colour
  // newRow: true        start this state on a row of its own instead of continuing its r row; the states
  //                     after it on that row come along. The details panel still shows the continuity.
  states: {
    // Keep the German states together: the Italian rows and Liechtenstein go above the Holy Roman Empire,
    // and Prussia (with what came from it) right below it.
    // (Listed in this order on purpose: each move applies to the rows as the earlier ones left them.)
    // The HRE is top-level: since the chart starts in 3100 BC it would nest under Francia (843), and these moves would
    // then move all of Francia's group, leaving Prussia ~60 rows away. Costs the 843 curve (a "from Francia" tag); score 40 -> 45.2.
    hre: { under: false },
    italy: { before: 'hre' },
    twosicilies: { under: false, before: 'hre', newRow: true }, // under: false since Naples (1734) came from Austria
    papal: { before: 'hre' },
    liechtenstein: { under: false, before: 'hre' },
    prussia: { under: false, after: 'hre' }, // under: false: it came from Poland (1657) but belongs with the German rows
    // The Ottoman lane group (it holds Rhodes, so it starts in 1500 and would sort to the top) below Prussia's rows,
    // where it was before the 1500 extension; the next moves place Austria and Russia around it.
    rhodes: { after: 'prussia' },
    // Parma and Modena (before 1796 and restored in 1814) and Venice sit right above Italy.
    parma: { under: false, before: 'italy', newRow: true },
    modena0: { under: false, before: 'italy' },
    venice: { under: false, before: 'italy' },
    // France's rows: Luxembourg and Monaco (both from 1814), then Napoleon's absorptions, earliest on top
    // so the curves don't cross: Liguria 1805, Etruria/Tuscany 1807, Ragusa 1808, Holland/Netherlands 1810.
    luxembourg: { order: -6 },
    monaco: { order: -5 },
    liguria: { order: -4 },
    etruria: { under: 'france', order: -3 },
    ragusa: { order: -2 },
    batavian: { order: -1 },
    // Austria-Hungary (with Austria, Hungary, Czechoslovakia, the State of SCS) right above the Ottoman lane,
    // so the 1918 curve from the State of SCS into Yugoslavia is short.
    ah: { before: 'ottoman' },
    // Russia's group below the Ottoman group (Greece is in it), so Austria-Hungary sits closer to Germany.
    russia: { after: 'greece' },
    // Scandinavia below the Russia group: Denmark (Iceland above Norway under it), then Sweden.
    denmark: { after: 'russia' },
    sweden: { after: 'denmark' },
    iceland: { order: -1 },
    // Then the western rows at the bottom of Europe, after Scandinavia (keeps Austria-Hungary next to Germany).
    portugal: { under: false, after: 'sweden' }, // under: false: it came from León (1139)
    sanmarino: { after: 'portugal' },
    spain: { after: 'sanmarino' },
    switzerland: { under: false, after: 'spain' }, // under: false: it came from the Holy Roman Empire (1291)
    uk: { after: 'switzerland' },
    // Georgia (1918, 1991) off Kartli-Kakheti's row, so the kingdom can sit by Russia with a short 1801 curve
    // and Georgia among the 1991 independences.
    georgia1: { newRow: true },
    // Also off their predecessors' rows, because it removes crossing curves (measured with ?debug; score 33.6 -> 30.4),
    // or shortens a long curve from an early absorption (Vietnam, Sri Lanka).
    nvietnam: { newRow: true },   // North Vietnam/Vietnam off Đại Nam
    srilanka: { newRow: true },   // Sri Lanka off the Kingdom of Kandy
    tuscany: { newRow: true },    // restored Tuscany off Etruria
    estonia2: { newRow: true }, latvia2: { newRow: true }, lithuania2: { newRow: true }, // 1991 off 1918–40
    burma: { newRow: true },      // Burma off the Konbaung kingdom
    brunei: { newRow: true },     // Brunei 1984 off the sultanate before the protectorate
    nejd2: { newRow: true },      // second Emirate of Nejd (1824) off the Emirate of Diriyah
    skorea: { newRow: true },     // South Korea off Joseon/the Korean Empire
    domrep: { newRow: true },     // the restored Dominican Republic (1865) off the first (1844–61)
    // From the 1700 extension (measured with ?debug; score 45.6 -> 40.4):
    // the Mughal row below its successor states, so the curves of Mysore, the Marathas, Kandy and the Sikhs
    // into the British lane don't cross it;
    mughal: { order: 5 },
    // the Crimean Khanate under Russia (absorbed 1783), not among the Ottoman rows, where it crossed Montenegro.
    crimea: { under: 'russia' },
    // Vientiane off Lan Xang's row, so Lan Xang keeps a visible label and Champasak's 1778 curve into Siam doesn't cross it.
    vientiane: { newRow: true },
    // From the 1500 extension (measured with ?debug; score 54 -> 36.8):
    // Aragonese Naples (to 1501) below Genoa, so its curve to France doesn't cross the Tuscan and Sienese rows;
    naples0: { under: false, after: 'liguria' },
    // Johor and Sulu above Siam, out of the way of the Lao kingdoms' 1778–79 curves into Siam;
    johor: { under: false, before: 'thailand' },
    sulu: { under: false, before: 'thailand' },
    // the Husainid beylik of Tunis (1705) off the Hafsid row, which uncrosses the Ottoman group in North Africa;
    tunis: { newRow: true },
    // the Northern Yuan above Qing, so the Ming-to-Qing curve doesn't cross it;
    northernyuan: { under: false, before: 'qing' },
    // Montenegro first in the Ottoman lane group, so its 1516 curve doesn't cross Rhodes.
    mont1: { order: -5 },
    // Pskov (annexed 1510) with Kazan and Astrakhan under Russia, not on its own below Poland-Lithuania.
    pskov: { under: 'russia' },
    // Tungning (from the Dutch Republic, so a top-level row) under Qing, next to the curve that ends it in 1683;
    tungning: { under: 'qing' },
    // the Neo-Inca State (from Spain) first in the Spain lane group, so its curves don't cross the Muisca row;
    neoinca: { order: -1 },
    // Tibet 1913 (from the Republic of China) off the old Tibet's row, so its curve doesn't cross the Republic's row.
    tibet: { newRow: true },
    // From the 1000 extension:
    // Iberia in one group: Córdoba, Portugal, then León with Castile/Spain under it, and Aragon first among the rows
    // under Spain, so its 1479 curve into Spain doesn't cross Granada and Navarre;
    cordoba: { before: 'portugal' },
    leon: { after: 'portugal' },
    aragon: { under: 'castile', order: -3 },
    // the Javanese kingdoms (Kediri–Singhasari, Srivijaya, Majapahit, Demak) right below the Dutch lane group, with Mataram
    // last in that group, so Demak’s 1587 curve into Mataram is short;
    kediri: { before: 'tahiti' },
    majapahit: { before: 'tahiti' },
    mataram: { order: 5 },
    // Jaffna and the Ahom kingdom above the Deccan rows, out of the way of the Hoysala curve into Vijayanagara (1343);
    jaffna: { order: -4 },
    ahom: { order: -4 },
    // the League of Mayapan (no links) at the top of the Americas, so the rows linked to Spain sit closer together;
    mayapan: { order: -4 },
    // Bosnia first in the Ottoman lane group, so its 1463 curve into the lane crosses no other row;
    bosnia0: { order: -6 },
    // modern Morocco off the row of the Moroccan dynasties.
    morocco: { newRow: true },
    // Bolivia, the Peru–Bolivian Confederation (nested under Bolivia) and Peru on adjacent rows.
    peru: { after: 'bolivia' },
    perubol: { under: 'bolivia' },
    // Gran Colombia (with Colombia, Panama, Venezuela, Ecuador) below Mexico's group under "Spain".
    grancol: { after: 'mexico' },
    // From the AD 1 extension (measured with ?debug; score 46 -> 39):
    // the Western Roman Empire (with Odoacer and the Ostrogoths) and the Tahirids first among their siblings;
    westrome: { order: -4 },
    tahirid: { order: -4 },
    // the Second Turkic Khaganate (with the Uyghurs and Qocho) off the first Göktürk row;
    gokturk2: { newRow: true },
    // and, among the later rows, Tunisia off the Husainid row (the Two Sicilies and restored Parma got newRow above).
    tunisia: { newRow: true },
    // From the 1000 BC extension (score 41 -> 39): Judah off the row of the United Kingdom of Israel, so Israel's
    // 720 BC curve into Assyria crosses no row; Japan pinned first in East Asia, above the Korean kingdoms.
    judah: { newRow: true },
    japan: { order: -6 },
    // The breakaway empires right under Rome's row, so their short split-and-return curves stay short (score unchanged):
    // the Gallic and Britannic Empires first in Europe, ahead of the Western Roman Empire's group; the Palmyrene Empire
    // first under the Roman lane in the Middle East (before: rather than order:, which re-sorts the groups above it).
    gallic: { order: -6 },
    britannic: { order: -5 },
    palmyra: { before: 'carthage' },
    // From the 5000 BC extension (score 47 -> 40): Babylonia and the United Kingdom of Israel pinned near the top of
    // their groups, so the Mesopotamian and Israelite curves into Assyria cross fewer rows; Jin pinned last, so its
    // successors Han, Zhao and Wei sit next to Qin, which absorbed them.
    babylon1: { order: -5 },
    israelunited: { order: -3 },
    jinstate: { order: 9 },
  },
};
