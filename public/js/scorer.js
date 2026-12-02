/*
 * mahjong-mcr-scorer — pure JavaScript MCR (Mahjong Competition Rules)
 * hand validation & scoring engine.
 *
 * Runs identically in Node (server) and the browser (client).
 * Implements a documented subset of the 81 official MCR scoring elements
 * ("fan"). See README.md / public/RULES_COVERAGE.md for the exact coverage list.
 */

import {
  getComplexHandFan,
  getKnittedStraightRemainders,
  getUnmeldedComplexHandCandidates,
  isValidComplexHand,
} from './complex_hands.js';

export const SUITS = [
  { id: 'm', name: 'Characters', cn: '万', color: '#1f2937' },   // wan / characters
  { id: 'p', name: 'Dots',       cn: '筒', color: '#b91c1c' },   // pin / dots
  { id: 's', name: 'Bamboo',     cn: '条', color: '#15803d' },   // sou / bamboo
];

export const HONORS = [
  { id: 'E', name: 'East Wind',  cn: '東', color: '#1f2937' },
  { id: 'S', name: 'South Wind', cn: '南', color: '#1f2937' },
  { id: 'W', name: 'West Wind',  cn: '西', color: '#1f2937' },
  { id: 'N', name: 'North Wind', cn: '北', color: '#1f2937' },
  { id: 'Z', name: 'Red Dragon', cn: '中', color: '#b91c1c' },
  { id: 'F', name: 'Green Dragon', cn: '發', color: '#15803d' },
  { id: 'B', name: 'White Dragon', cn: '白', color: '#1f2937' },
];

export const FLOWERS = [
  { id: 'f1', name: 'Spring',    cn: '春' },
  { id: 'f2', name: 'Summer',    cn: '夏' },
  { id: 'f3', name: 'Autumn',    cn: '秋' },
  { id: 'f4', name: 'Winter',    cn: '冬' },
  { id: 'f5', name: 'Plum',      cn: '梅' },
  { id: 'f6', name: 'Orchid',    cn: '蘭' },
  { id: 'f7', name: 'Bamboo',    cn: '竹' },
  { id: 'f8', name: 'Chrysanthemum', cn: '菊' },
];

// Maps each tile key to its image file in /tiles/
export const TILE_IMAGE_MAP = {
  // Characters (cracks / wan)
  'm1': '/tiles/tile_cracks (1).png',
  'm2': '/tiles/tile_cracks (2).png',
  'm3': '/tiles/tile_cracks (3).png',
  'm4': '/tiles/tile_cracks (4).png',
  'm5': '/tiles/tile_cracks (5).png',
  'm6': '/tiles/tile_cracks (6).png',
  'm7': '/tiles/tile_cracks (7).png',
  'm8': '/tiles/tile_cracks (8).png',
  'm9': '/tiles/tile_cracks (9).png',
  // Dots (circles / pin)
  'p1': '/tiles/tile_dots (1).png',
  'p2': '/tiles/tile_dots (2).png',
  'p3': '/tiles/tile_dots (3).png',
  'p4': '/tiles/tile_dots (4).png',
  'p5': '/tiles/tile_dots (5).png',
  'p6': '/tiles/tile_dots (6).png',
  'p7': '/tiles/tile_dots (7).png',
  'p8': '/tiles/tile_dots (8).png',
  'p9': '/tiles/tile_dots (9).png',
  // Bamboo (sou)
  's1': '/tiles/tile_Bamboo (1).png',
  's2': '/tiles/tile_Bamboo (2).png',
  's3': '/tiles/tile_Bamboo (3).png',
  's4': '/tiles/tile_Bamboo (4).png',
  's5': '/tiles/tile_Bamboo (5).png',
  's6': '/tiles/tile_Bamboo (6).png',
  's7': '/tiles/tile_Bamboo (7).png',
  's8': '/tiles/tile_Bamboo (8).png',
  's9': '/tiles/tile_Bamboo (9).png',
  // Winds
  'hE': '/tiles/tile_winds (E).png',
  'hS': '/tiles/tile_winds (S).png',
  'hW': '/tiles/tile_winds (W).png',
  'hN': '/tiles/tile_winds (N).png',
  // Dragons
  'hZ': '/tiles/tile_cracks (Dragon).png',   // Red Dragon
  'hF': '/tiles/tile_Bamboo (Dragon).png',   // Green Dragon
  'hB': '/tiles/tile_dots (Dragon).png',     // White Dragon
  // Flowers (1-8)
  'f1': '/tiles/tile_flowers (1).png',
  'f2': '/tiles/tile_flowers (2).png',
  'f3': '/tiles/tile_flowers (3).png',
  'f4': '/tiles/tile_flowers (4).png',
  'f5': '/tiles/tile_flowers (5).png',
  'f6': '/tiles/tile_flowers (6).png',
  'f7': '/tiles/tile_flowers (7).png',
  'f8': '/tiles/tile_flowers (8).png',
};

export function tileImage(key) {
  return TILE_IMAGE_MAP[key] || null;
}

// Canonical tile key: suits -> "m1".."m9", honors -> "hE".."hN","hZ","hF","hB", flowers -> "f1".."f8"
export function tileKey(suit, num, id) {
  if (suit === 'h') return `h${id}`;
  if (suit === 'f') return id.startsWith('f') ? id : `f${id}`;
  return `${suit}${num}`;
}

export function parseKey(key) {
  if (key.startsWith('h')) return { suit: 'h', id: key.slice(1) };
  if (key.startsWith('f')) return { suit: 'f', id: key.slice(1) };
  return { suit: key[0], num: Number(key.slice(1)) };
}

export function tileDef(key) {
  const p = parseKey(key);
  if (p.suit === 'f') {
    const f = FLOWERS.find(x => x.id === p.id);
    return f ? { ...f, suit: 'f', key } : { suit: 'f', id: p.id, name: 'Flower', cn: '花', key };
  }
  if (p.suit === 'h') {
    const h = HONORS.find(x => x.id === p.id);
    return h ? { ...h, suit: 'h', key } : { suit: 'h', id: p.id, name: 'Honor', cn: p.id, key };
  }
  const s = SUITS.find(x => x.id === p.suit);
  return s ? { ...s, num: p.num, key, name: `${p.num}${s.cn}`, cn: `${p.num}${s.cn}` } : null;
}

export const TILE_DEFS = {
  suits: SUITS,
  honors: HONORS,
  flowers: FLOWERS,
};

// ---------------------------------------------------------------------------
// Core helpers
// ---------------------------------------------------------------------------

function isHonor(key) { return key.startsWith('h'); }
function isFlower(key) { return key.startsWith('f'); }
function isTerminal(key) {
  const p = parseKey(key);
  return p.suit !== 'h' && p.suit !== 'f' && (p.num === 1 || p.num === 9);
}
function isSuitTile(key) { return !key.startsWith('h') && !key.startsWith('f'); }
function suitOf(key) { return parseKey(key).suit; }
function numOf(key) { return parseKey(key).num; }

// "Green" tiles for All Green (#3): 2,3,4,6,8 Bamboo + Green Dragon
const GREEN_TILES = new Set(['s2', 's3', 's4', 's6', 's8', 'hF']);
// Vertically symmetrical ("reversible") tiles for #40
const REVERSIBLE = new Set([
  'p1', 'p2', 'p3', 'p4', 'p5', 'p8', 'p9',
  's2', 's4', 's5', 's6', 's8', 's9',
  'hB',
]);

function groupKey(tiles) {
  return [...tiles].sort().join(',');
}

// Count copies of every tile across groups + pair
function handCounts(groups, pair) {
  const c = {};
  for (const g of groups) for (const t of g.tiles) c[t] = (c[t] || 0) + 1;
  if (pair) for (const t of pair) c[t] = (c[t] || 0) + 1;
  return c;
}

function tileHogKeys(groups, counts) {
  return Object.keys(counts).filter(key =>
    isSuitTile(key) &&
    counts[key] === 4 &&
    !groups.some(g => g.type === 'kong' && g.tiles.every(t => t === key))
  );
}

function allHandTiles(groups, pair) {
  const out = [];
  for (const g of groups) out.push(...g.tiles);
  if (pair) out.push(...pair);
  return out;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export function validateHand(input) {
  const errors = [];
  const groups = (input.groups || []).map(g => ({
    type: g.type,
    concealed: g.concealed !== false,
    tiles: Array.isArray(g.tiles) ? g.tiles.slice() : [],
  }));
  const pair = input.pair && Array.isArray(input.pair) ? input.pair.slice() : null;
  const flowers = Array.isArray(input.flowers) ? input.flowers.slice() : [];
  const thirteenOrphansTiles = Array.isArray(input.thirteenOrphansTiles) ? input.thirteenOrphansTiles : [];
  const complexHand = input.complexHand || null;
  const complexTiles = complexHand && Array.isArray(complexHand.tiles) ? complexHand.tiles : [];

  // 1) Tile validity & copy limits (max 4 identical suit/honor tiles; flowers unique)
  const counts = handCounts(groups, pair);
  for (const tile of complexTiles) counts[tile] = (counts[tile] || 0) + 1;
  for (const [key, n] of Object.entries(counts)) {
    if (!isFlower(key) && n > 4) {
      errors.push(`Too many copies of ${tileDef(key).cn} (${n}; max 4)`);
    }
  }
  for (const tile of complexTiles) {
    if (!VALID_TILE_KEYS.has(tile)) errors.push(`Unknown tile "${tile}"`);
  }
  const flowerCounts = {};
  for (const f of flowers) {
    if (!isFlower(f)) errors.push(`"${f}" is not a flower tile`);
    else {
      flowerCounts[f] = (flowerCounts[f] || 0) + 1;
      if (flowerCounts[f] > 1) errors.push(`Duplicate flower ${tileDef(f).cn}`);
    }
  }

  // 2) Each group must be internally valid
  for (const g of groups) {
    const tiles = g.tiles;
    if (g.type === 'kong' && tiles.length !== 4) {
      errors.push('Kong must contain exactly 4 identical tiles');
    } else if (g.type === 'pung' && tiles.length !== 3) {
      errors.push('Pung must contain exactly 3 identical tiles');
    } else if (g.type === 'pair' && tiles.length !== 2) {
      errors.push('Pair must contain exactly 2 identical tiles');
    } else if (g.type === 'chow') {
      if (tiles.length !== 3) errors.push('Chow must contain exactly 3 tiles');
      else {
        const p = tiles.map(parseKey);
        const sameSuit = p.every(x => x.suit === p[0].suit && x.suit !== 'h' && x.suit !== 'f');
        const nums = p.map(x => x.num).sort((a, b) => a - b);
        const consecutive = nums[1] === nums[0] + 1 && nums[2] === nums[0] + 2;
        if (!sameSuit || !consecutive) {
          errors.push(`Invalid chow: ${tiles.map(t => tileDef(t).cn).join('')}`);
        }
      }
    }
    if (g.type !== 'pair' && g.type !== 'chow' && g.type !== 'pung' && g.type !== 'kong') {
      errors.push(`Unknown group type "${g.type}"`);
    }
  }
  if (pair && pair.length === 2 && pair[0] !== pair[1]) {
    errors.push('Pair must be two identical tiles');
  }

  const handTiles = [...allHandTiles(groups, pair), ...complexTiles];

  // 4) Structure
  let structure = complexHand ? isValidComplexHand(complexHand, groups, pair) : null;
  if (complexHand && !structure) errors.push('Invalid special hand structure');
  const nGroups = groups.length;
  const hasPair = !!pair;

  const pairGroups = groups.filter(g => g.type === 'pair');
  if (!structure && ((pairGroups.length === 7) || (pairGroups.length === 6 && hasPair))) {
    structure = 'sevenPairs';
  } else if (!structure && nGroups === 4 && hasPair) {
    // Standard: 4 sets + 1 pair. Kongs count as a set (4 tiles), so totals may exceed 14;
    // that's legal in MCR (kong replacement tile). Validate by structure, not strict count.
    structure = 'standard';
  } else if (nGroups === 0 && pair) {
    // thirteen orphans is entered via a dedicated flag
  }

  // Thirteen Orphans: 13 distinct terminals/honors + a pair of the 13th (14 tiles)
  if (!structure && thirteenOrphansTiles.length === 14) {
    const thSet = new Set(['m1','m9','p1','p9','s1','s9','hE','hS','hW','hN','hZ','hF','hB']);
    const distinct = [...new Set(thirteenOrphansTiles.filter(t => thSet.has(t)))];
    const tc = {};
    for (const t of thirteenOrphansTiles) tc[t] = (tc[t] || 0) + 1;
    if (distinct.length === 13) {
      const singles = distinct.filter(k => (tc[k] || 0) === 1);
      const pairs = distinct.filter(k => (tc[k] || 0) >= 2);
      if (singles.length === 12 && pairs.length === 1) structure = 'thirteenOrphans';
    }
  }

  if (!structure) {
    errors.push('Hand must be 4 sets + 1 pair, seven pairs, or thirteen orphans');
  }

  return {
    valid: errors.length === 0,
    errors,
    groups,
    pair,
    flowers,
    structure,
    complexHand: structure && complexHand ? { ...complexHand, tiles: complexTiles } : null,
  };
}

// ============================================================================
// Raw-hand decomposition
// ----------------------------------------------------------------------------
// Accepts flat tile lists (melded / concealed / flowers) and derives the
// chow/pung/kong groups plus pair. Used by the freeform tile entry UI and the
// /api/score endpoint. Multiple valid readings are returned as candidates so
// the scorer can choose the highest-scoring interpretation.
// ============================================================================

const TERMINAL_HONOR_SET = new Set([
  'm1', 'm9', 'p1', 'p9', 's1', 's9', 'hE', 'hS', 'hW', 'hN', 'hZ', 'hF', 'hB',
]);

const VALID_TILE_KEYS = new Set([
  ...SUITS.flatMap((s) => Array.from({ length: 9 }, (_, i) => tileKey(s.id, i + 1))),
  ...HONORS.map((h) => tileKey('h', null, h.id)),
  ...FLOWERS.map((f) => tileKey('f', null, f.id)),
]);

const SUIT_ORDER = { m: 0, p: 1, s: 2, h: 3, f: 4 };

function compareTileKeys(a, b) {
  const A = parseKey(a);
  const B = parseKey(b);
  const so = (SUIT_ORDER[A.suit] ?? 9) - (SUIT_ORDER[B.suit] ?? 9);
  if (so) return so;
  const no = (A.num || 0) - (B.num || 0);
  if (no) return no;
  return String(a).localeCompare(String(b));
}

function tileCounts(tiles) {
  const c = {};
  for (const t of tiles) c[t] = (c[t] || 0) + 1;
  return c;
}

function setTypeOf(tiles) {
  if (tiles.length === 4) return 'kong';
  if (tiles.length === 3 && tiles[0] === tiles[1] && tiles[1] === tiles[2]) return 'pung';
  return 'chow';
}

// Enumerate every way the remaining counts can be split into sets of 3 or 4.
function collectSetDecompositions(counts, out, sets, limit = 120) {
  if (out.length >= limit) return;

  const remaining = Object.keys(counts).filter((k) => counts[k] > 0).sort(compareTileKeys);
  if (remaining.length === 0) {
    out.push(sets.map((s) => s.slice()));
    return;
  }
  const key = remaining[0];
  const n = counts[key];
  const d = parseKey(key);

  // Kong (4 identical)
  if (n >= 4) {
    counts[key] -= 4;
    sets.push([key, key, key, key]);
    collectSetDecompositions(counts, out, sets, limit);
    sets.pop();
    counts[key] += 4;
  }
  if (out.length >= limit) return;

  // Pung (3 identical)
  if (n >= 3) {
    counts[key] -= 3;
    sets.push([key, key, key]);
    collectSetDecompositions(counts, out, sets, limit);
    sets.pop();
    counts[key] += 3;
  }
  if (out.length >= limit) return;

  // Chow (only suits). Because `key` is the smallest remaining tile, a chow
  // containing it must start at it (no smaller tile remains to be its start).
  if (d.suit !== 'h' && d.suit !== 'f' && d.num >= 1 && d.num <= 7) {
    const k2 = tileKey(d.suit, d.num + 1);
    const k3 = tileKey(d.suit, d.num + 2);
    if ((counts[k2] || 0) > 0 && (counts[k3] || 0) > 0) {
      counts[key] -= 1;
      counts[k2] -= 1;
      counts[k3] -= 1;
      sets.push([key, k2, k3]);
      collectSetDecompositions(counts, out, sets, limit);
      sets.pop();
      counts[key] += 1;
      counts[k2] += 1;
      counts[k3] += 1;
    }
  }
}

function buildStandardCandidates(meldedCounts, concealedCounts, flowers, expectedGroups = 4) {
  const candidates = [];

  // Pair can come from concealed tiles; fall back to melded only if concealed
  // has no duplicate at all.
  const pairPool = new Map();
  for (const [k, n] of Object.entries(concealedCounts)) {
    if (n >= 2) pairPool.set(k, 'concealed');
  }
  if (pairPool.size === 0) {
    for (const [k, n] of Object.entries(meldedCounts)) {
      if (n >= 2) pairPool.set(k, 'melded');
    }
  }

  for (const [pk, pool] of pairPool) {
    const mc = { ...meldedCounts };
    const cc = { ...concealedCounts };
    if (pool === 'concealed') cc[pk] -= 2;
    else mc[pk] -= 2;

    const meldedDecomps = [];
    collectSetDecompositions(mc, meldedDecomps, []);
    if (!meldedDecomps.length) continue;

    const concealedDecomps = [];
    collectSetDecompositions(cc, concealedDecomps, []);
    if (!concealedDecomps.length) continue;

    for (const ms of meldedDecomps) {
      for (const cs of concealedDecomps) {
        if (ms.length + cs.length !== expectedGroups) continue;
        const groups = [
          ...ms.map((t) => ({ type: setTypeOf(t), concealed: false, tiles: t })),
          ...cs.map((t) => ({ type: setTypeOf(t), concealed: true, tiles: t })),
        ];
        candidates.push({
          groups,
          pair: [pk, pk],
          flowers: flowers.slice(),
          structure: 'standard',
        });
      }
    }
  }
  return candidates;
}

/**
 * Decompose raw tile lists into candidate group/pair readings.
 * @param {{melded?: string[], concealed?: string[], flowers?: string[]}} input
 * @returns {{ok: boolean, errors: string[], candidates: object[], melded: string[], concealed: string[], flowers: string[]}}
 */
export function decomposeHand(input = {}) {
  const meldedRaw = Array.isArray(input.melded) ? input.melded.slice() : [];
  const concealedRaw = Array.isArray(input.concealed) ? input.concealed.slice() : [];
  const flowersRaw = Array.isArray(input.flowers) ? input.flowers.slice() : [];

  const errors = [];
  const flowers = [];
  const melded = [];
  const concealed = [];

  for (const t of [...flowersRaw, ...meldedRaw, ...concealedRaw]) {
    if (isFlower(t) && !flowers.includes(t)) flowers.push(t);
  }
  for (const t of meldedRaw) if (!isFlower(t)) melded.push(t);
  for (const t of concealedRaw) if (!isFlower(t)) concealed.push(t);

  if (flowers.length > 8) errors.push('Too many flowers (max 8)');

  const all = [...melded, ...concealed];
  for (const t of all) {
    if (!VALID_TILE_KEYS.has(t)) errors.push(`Unknown tile "${t}"`);
  }
  const counts = tileCounts(all);
  for (const [k, n] of Object.entries(counts)) {
    if (n > 4) errors.push(`Too many copies of ${tileDef(k).cn} (${n}; max 4)`);
  }
  if (errors.length) {
    return { ok: false, errors, candidates: [], melded, concealed, flowers };
  }

  const candidates = [];

  // Special hands that use the entire concealed hand require no exposed tiles.
  if (melded.length === 0) {
    const cc = tileCounts(concealed);

    // Thirteen Orphans: 14 tiles, 13 distinct terminals/honors + one duplicate.
    if (concealed.length === 14 && concealed.every((t) => TERMINAL_HONOR_SET.has(t))) {
      const distinct = Object.keys(cc);
      const singles = distinct.filter((k) => cc[k] === 1).length;
      const pairs = distinct.filter((k) => cc[k] >= 2).length;
      if (distinct.length === 13 && singles === 12 && pairs === 1) {
        candidates.push({
          groups: [],
          pair: null,
          flowers: flowers.slice(),
          thirteenOrphansTiles: concealed.slice(),
          structure: 'thirteenOrphans',
        });
      }
    }

    // Seven Pairs (four identical = two pairs).
    if (concealed.length === 14) {
      const values = Object.values(cc);
      const pairTotal = values.reduce((s, n) => s + Math.floor(n / 2), 0);
      if (values.every((n) => n % 2 === 0) && pairTotal === 7) {
        const groups = [];
        for (const [k, n] of Object.entries(cc)) {
          for (let i = 0; i < n / 2; i++) {
            groups.push({ type: 'pair', concealed: true, tiles: [k, k] });
          }
        }
        candidates.push({ groups, pair: null, flowers: flowers.slice(), structure: 'sevenPairs' });
      }
    }

    candidates.push(...getUnmeldedComplexHandCandidates(concealed, flowers));
  }

  candidates.push(...buildStandardCandidates(tileCounts(melded), tileCounts(concealed), flowers));

  for (const knitted of getKnittedStraightRemainders(concealed)) {
    const remainingCandidates = buildStandardCandidates(
      tileCounts(melded),
      tileCounts(knitted.remainingTiles),
      flowers,
      1
    );
    for (const candidate of remainingCandidates) {
      candidates.push({
        ...candidate,
        structure: 'knittedStraight',
        complexHand: {
          no: 35,
          name: 'Knitted Straight',
          tiles: knitted.knittedTiles,
        },
      });
    }
  }

  // Deduplicate equivalent readings.
  const seen = new Set();
  const unique = [];
  for (const c of candidates) {
    const sig = JSON.stringify({
      g: c.groups.map((g) => g.tiles.join('+')).sort(),
      p: c.pair,
      t: c.thirteenOrphansTiles || null,
      x: c.complexHand ? [c.complexHand.no, c.complexHand.tiles.slice().sort()] : null,
    });
    if (seen.has(sig)) continue;
    seen.add(sig);
    unique.push(c);
  }

  if (unique.length === 0) {
    errors.push('Hand does not form a valid MCR structure (4 sets + pair, seven pairs, or thirteen orphans).');
    return { ok: false, errors, candidates: [], melded, concealed, flowers };
  }

  return { ok: true, errors: [], candidates: unique, melded, concealed, flowers };
}

/*
 * Full scoring entry point.
 * input: {
 *   // Either structured groups/pair...
 *   groups: [{type:'chow'|'pung'|'kong', concealed:boolean, tiles:[key,...]}],
 *   pair: [key, key] | null,
 *   // ...or raw tile lists (decomposed automatically):
 *   melded: [key,...], concealed: [key,...],
 *   flowers: [key, ...],
 *   winMethod: 'selfdraw'|'discard'|'robkong'|'lasttile',
 *   seatWind: 'E'|'S'|'W'|'N' | null,
 *   prevalentWind: 'E'|'S'|'W'|'N' | null,
 *   winningTile: key | null,          // the tile that completed the hand (for wait detection)
 *   waitType: 'auto'|'edge'|'closed'|'single'|'none',
 *   thirteenOrphansTiles: [key,...]   // optional: 14 tiles for thirteen orphans input
 * }
 */
function scoreCore(input) {
  const fan = [];
  const notes = [];

  const v = validateHand(input);
  if (!v.valid) return { valid: false, errors: v.errors };

  const { groups, pair, flowers } = v;
  const complexHand = v.complexHand;
  const complexHandFan = getComplexHandFan(complexHand);
  if (complexHandFan) fan.push(complexHandFan);
  const winMethod = input.winMethod || 'selfdraw';
  const seatWind = input.seatWind || null;
  const prevalentWind = input.prevalentWind || null;
  const winningTile = input.winningTile || null;
  const waitType = input.waitType || 'auto';

  const counts = handCounts(groups, pair);
  for (const tile of (complexHand ? complexHand.tiles : [])) {
    counts[tile] = (counts[tile] || 0) + 1;
  }
  const handTiles = [...allHandTiles(groups, pair), ...(complexHand ? complexHand.tiles : [])];
  const flowerCount = flowers.length;

  const nMelded = groups.filter(g => !g.concealed).length;
  const nConcealed = groups.filter(g => g.concealed).length;
  const nKongs = groups.filter(g => g.type === 'kong').length;
  const nConcealedKongs = groups.filter(g => g.type === 'kong' && g.concealed).length;
  const nMeldedKongs = groups.filter(g => g.type === 'kong' && !g.concealed).length;
  const nPungs = groups.filter(g => g.type === 'pung').length;
  const nConcealedPungs = groups.filter(g => g.type === 'pung' && g.concealed).length;
  const nChows = groups.filter(g => g.type === 'chow').length;
  const fullyConcealed = nMelded === 0;

  const suitTiles = handTiles.filter(isSuitTile);
  const honorTiles = handTiles.filter(isHonor);
  const suitsPresent = [...new Set(suitTiles.map(suitOf))];
  const nSuits = suitsPresent.length;
  const winningTileGroup = input.winningTileGroup;
  const winningTileCompletesPair = !winningTile || winningTileGroup === 'pair';

  // ---- Pung / Kong structure summaries ----
  const pungSignatures = groups
    .filter(g => g.type === 'pung' || g.type === 'kong')
    .map(g => groupKey(g.tiles));
  const chowSignatures = groups
    .filter(g => g.type === 'chow')
    .map(g => {
      const nums = g.tiles.map(numOf).sort((a, b) => a - b);
      return `${suitOf(g.tiles[0])}${nums[0]}`;
    });

  // ---- Helpers to find pungs/kongs of a specific tile ----
  function pungsOfKey(key) {
    return groups.filter(g => (g.type === 'pung' || g.type === 'kong') && g.tiles.length > 0 && g.tiles[0] === key);
  }
  function hasPungOf(key) {
    return groups.some(g => (g.type === 'pung' || g.type === 'kong') && g.tiles.every(t => t === key));
  }

  const dragons = ['hZ', 'hF', 'hB'];
  const nDragonPungs = dragons.filter(hasPungOf).length;
  const winds = ['hE', 'hS', 'hW', 'hN'];
  const nWindPungs = winds.filter(hasPungOf).length;

  // =========================================================================
  // 88-POINT FANS
  // =========================================================================

  // 1 Big Four Winds: pungs/kongs of all four winds
  if (winds.every(hasPungOf)) {
    fan.push({ no: 1, name: 'Big Four Winds', cn: '大四喜', pts: 88,
               detail: 'Pungs or Kongs of all four Wind tiles' });
  }
  // 2 Big Three Dragons
  if (nDragonPungs === 3) {
    fan.push({ no: 2, name: 'Big Three Dragons', cn: '大三元', pts: 88,
               detail: 'Pungs or Kongs of all three Dragon tiles' });
  }
  // 3 All Green
  if (handTiles.length > 0 && handTiles.every(t => GREEN_TILES.has(t))) {
    fan.push({ no: 3, name: 'All Green', cn: '绿一色', pts: 88,
               detail: 'Only 2,3,4,6,8 Bamboo and Green Dragon' });
  }
  // 4 Nine Gates: 1112345678999 in one suit + any 14th tile of that suit
  (() => {
    for (const suit of ['m', 'p', 's']) {
      const st = handTiles.filter(t => suitOf(t) === suit);
      const c = {};
      for (const t of st) c[numOf(t)] = (c[numOf(t)] || 0) + 1;
      const base = { 1: 3, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 3 };
      let ok = true;
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        if ((c[n] || 0) < base[n]) { ok = false; break; }
      }
      // 13 tiles accounted; the 14th must be of the same suit
      if (ok && st.length >= 13 && honorTiles.length === 0 &&
          handTiles.filter(t => suitOf(t) !== suit).length === 0) {
        fan.push({ no: 4, name: 'Nine Gates', cn: '九莲宝灯', pts: 88,
                   detail: '1-1-1-2-3-4-5-6-7-8-9-9-9 in one suit, plus any 14th tile of that suit' });
        break;
      }
    }
  })();
  // 5 Four Kongs
  if (nKongs === 4) {
    fan.push({ no: 5, name: 'Four Kongs', cn: '四杠', pts: 88,
               detail: 'Any four Kongs, concealed or melded' });
  }
  // 6, 20, 34, and 35 are recognized as complex-hand candidates.
  // 7 Thirteen Orphans: 13 distinct terminals/honors + pair of the 13th
  (() => {
    const thInput = Array.isArray(input.thirteenOrphansTiles) ? input.thirteenOrphansTiles : handTiles;
    const terminalHonorSet = new Set(
      ['m1', 'm9', 'p1', 'p9', 's1', 's9', ...winds, ...dragons]
    );
    const distinctTH = [...new Set(thInput.filter(t => terminalHonorSet.has(t)))];
    if (distinctTH.length === 13 && thInput.length === 14) {
      const tc = {};
      for (const t of thInput) tc[t] = (tc[t] || 0) + 1;
      const singles = distinctTH.filter(k => (tc[k] || 0) === 1);
      const pairs = distinctTH.filter(k => (tc[k] || 0) >= 2);
      if (singles.length === 12 && pairs.length === 1) {
        fan.push({ no: 7, name: 'Thirteen Orphans', cn: '国士无双', pts: 88,
                   detail: 'Singles of 12 terminals/honors plus a pair of the 13th' });
      }
    }
  })();

  // =========================================================================
  // 64-POINT FANS
  // =========================================================================

  // 8 All Terminals: all 1s and 9s, no honors
  if (handTiles.length > 0 && handTiles.every(isTerminal)) {
    fan.push({ no: 8, name: 'All Terminals', cn: '清幺九', pts: 64,
               detail: 'All sets and pair are 1 or 9 tiles only' });
  }
  // 9 Little Four Winds: 3 wind pungs + pair of the 4th wind
  (() => {
    const pungWinds = winds.filter(hasPungOf);
    if (pungWinds.length === 3 && pair) {
      const missing = winds.find(w => !pungWinds.includes(w));
      if (pair.every(t => t === missing)) {
        fan.push({ no: 9, name: 'Little Four Winds', cn: '小四喜', pts: 64,
                   detail: 'Three Wind pungs/kongs and a pair of the fourth Wind' });
      }
    }
  })();
  // 10 Little Three Dragons: 2 dragon pungs + pair of 3rd dragon
  (() => {
    const pungDragons = dragons.filter(hasPungOf);
    if (pungDragons.length === 2 && pair) {
      const missing = dragons.find(d => !pungDragons.includes(d));
      if (pair.every(t => t === missing)) {
        fan.push({ no: 10, name: 'Little Three Dragons', cn: '小三元', pts: 64,
                   detail: 'Two Dragon pungs/kongs and a pair of the third Dragon' });
      }
    }
  })();
  // 11 All Honors
  if (handTiles.length > 0 && handTiles.every(isHonor)) {
    fan.push({ no: 11, name: 'All Honors', cn: '字一色', pts: 64,
               detail: 'All sets and pair are Honor tiles' });
  }
  // 12 Four Concealed Pungs/Kongs
  if (nConcealedPungs + nConcealedKongs === 4 && winningTileCompletesPair) {
    fan.push({ no: 12, name: 'Four Concealed Pungs', cn: '四暗刻', pts: 64,
               detail: 'Four concealed Pungs or Kongs, with the winning tile completing the pair' });
  }
  // 13 Pure Terminal Chows: 123 & 789 twice in one suit + pair of 5s
  (() => {
    for (const suit of ['m', 'p', 's']) {
      const st = handTiles.filter(t => suitOf(t) === suit);
      if (st.length !== 14) continue;
      const c = {};
      for (const t of st) c[numOf(t)] = (c[numOf(t)] || 0) + 1;
      if (
        (c[1] || 0) === 2 &&
        (c[2] || 0) === 2 &&
        (c[3] || 0) === 2 &&
        (c[5] || 0) === 2 &&
        (c[7] || 0) === 2 &&
        (c[8] || 0) === 2 &&
        (c[9] || 0) === 2 &&
        (c[4] || 0) === 0 &&
        (c[6] || 0) === 0
      ) {
        fan.push({ no: 13, name: 'Pure Terminal Chows', cn: '清幺九? 纯终幺', pts: 64,
                   detail: 'Two each of 1-2-3 and 7-8-9 chows in one suit, plus a pair of 5s' });
        break;
      }
    }
  })();

  // =========================================================================
  // 48-POINT FANS
  // =========================================================================

  // 14 Quadruple Chow: four identical chows in same suit
  (() => {
    const c = {};
    for (const sig of chowSignatures) c[sig] = (c[sig] || 0) + 1;
    if (Object.values(c).some(n => n >= 4)) {
      fan.push({ no: 14, name: 'Quadruple Chow', cn: '四同顺', pts: 48,
                 detail: 'Four identical chows in the same suit' });
    }
  })();
  // 15 Four Pure Shifted Pungs
  (() => {
    const sigs = pungSignatures.map(k => {
      const n = Number(k.slice(1));
      return `${parseKey(k).suit === 'h' ? 'h' : ''}${n}`;
    });
    // need 4 pungs same suit shifted by exactly 1
    const bySuit = {};
    for (const g of groups) {
      if (g.type === 'pung' || g.type === 'kong') {
        const n = numOf(g.tiles[0]);
        bySuit[g.tiles[0][0]] = bySuit[g.tiles[0][0]] || [];
        bySuit[g.tiles[0][0]].push(n);
      }
    }
    for (const suit of Object.keys(bySuit)) {
      if (suit === 'h') continue;
      const ns = bySuit[suit].sort((a, b) => a - b);
      for (let i = 0; i + 3 < ns.length; i++) {
        if (ns[i + 3] === ns[i] + 3 && ns[i + 1] === ns[i] + 1 && ns[i + 2] === ns[i] + 2) {
          fan.push({ no: 15, name: 'Four Pure Shifted Pungs', cn: '四步高', pts: 48,
                     detail: 'Four Pungs/Kongs in one suit, each shifted up one' });
          break;
        }
      }
    }
  })();

  // =========================================================================
  // 32-POINT FANS
  // =========================================================================

  // 16 Four Shifted Chows (same suit, shifted 1 or 2, not mixed)
  (() => {
    for (const suit of ['m', 'p', 's']) {
      const starts = chowSignatures.filter(s => s.startsWith(suit)).map(s => Number(s.slice(1))).sort((a, b) => a - b);
      for (let i = 0; i + 3 < starts.length; i++) {
        const a = starts[i], b = starts[i + 1], c = starts[i + 2], d = starts[i + 3];
        const step1 = b === a + 1 && c === a + 2 && d === a + 3;
        const step2 = b === a + 2 && c === a + 4 && d === a + 6;
        if (step1 || step2) {
          fan.push({ no: 16, name: 'Four Shifted Chows', cn: '四连刻? 一色四步高', pts: 32,
                     detail: 'Four chows in one suit, each shifted one or two up' });
          return;
        }
      }
    }
  })();
  // 17 Three Kongs
  if (nKongs === 3) {
    fan.push({ no: 17, name: 'Three Kongs', cn: '三杠', pts: 32,
               detail: 'Any three Kongs' });
  }
  // 18 All Terminals and Honors
  if (handTiles.length > 0 && handTiles.every(t => isTerminal(t) || isHonor(t))) {
    fan.push({ no: 18, name: 'All Terminals and Honors', cn: '幺九一色', pts: 32,
               detail: 'All sets and pair are 1/9 or Honor tiles' });
  }

  // =========================================================================
  // 24-POINT FANS
  // =========================================================================

  // 19 Seven Pairs
  if (v.structure === 'sevenPairs') {
    fan.push({ no: 19, name: 'Seven Pairs', cn: '七对子', pts: 24,
               detail: 'Seven pairs, no sets' });
  }
  // 21 All Even Pungs (20 Greater Honors and Knitted is scored separately)
  (() => {
    const pungNums = groups.filter(g => (g.type === 'pung' || g.type === 'kong')).map(g => numOf(g.tiles[0]));
    const allEvenPungs = pungNums.length > 0 && pungNums.every(n => n % 2 === 0);
    const pairEven = pair ? pair.every(t => numOf(t) % 2 === 0) : false;
    const noChows = nChows === 0;
    if (allEvenPungs && pairEven && noChows && pungNums.length >= 2) {
      fan.push({ no: 21, name: 'All Even Pungs', cn: '全双刻', pts: 24,
                 detail: 'Pungs/Kongs of 2-4-6-8 and a pair of the same' });
    }
  })();
  // 22 Full Flush: one suit only
  if (nSuits === 1 && honorTiles.length === 0) {
    fan.push({ no: 22, name: 'Full Flush', cn: '清一色', pts: 24,
               detail: 'Entire hand in a single suit' });
  }
  // 23 Pure Triple Chow
  (() => {
    const c = {};
    for (const sig of chowSignatures) c[sig] = (c[sig] || 0) + 1;
    if (Object.values(c).some(n => n >= 3)) {
      fan.push({ no: 23, name: 'Pure Triple Chow', cn: '三同顺', pts: 24,
                 detail: 'Three identical chows in the same suit' });
    }
  })();
  // 24 Pure Shifted Pungs
  (() => {
    const bySuit = {};
    for (const g of groups) {
      if (g.type === 'pung' || g.type === 'kong') {
        bySuit[g.tiles[0][0]] = bySuit[g.tiles[0][0]] || [];
        bySuit[g.tiles[0][0]].push(numOf(g.tiles[0]));
      }
    }
    for (const suit of Object.keys(bySuit)) {
      if (suit === 'h') continue;
      const ns = bySuit[suit].sort((a, b) => a - b);
      for (let i = 0; i + 2 < ns.length; i++) {
        if (ns[i + 2] === ns[i] + 2 && ns[i + 1] === ns[i] + 1) {
          fan.push({ no: 24, name: 'Pure Shifted Pungs', cn: '三步高', pts: 24,
                     detail: 'Three Pungs/Kongs in one suit, each shifted up one' });
          return;
        }
      }
    }
  })();
  // 25 Upper Tiles (7,8,9 only)
  if (suitTiles.length > 0 && suitTiles.every(t => numOf(t) >= 7) && honorTiles.length === 0) {
    fan.push({ no: 25, name: 'Upper Tiles', cn: '幺九? 老少副? 上张', pts: 24,
               detail: 'All tiles are 7, 8, 9' });
  }
  // 26 Middle Tiles (4,5,6 only)
  if (suitTiles.length > 0 && suitTiles.every(t => numOf(t) >= 4 && numOf(t) <= 6) && honorTiles.length === 0) {
    fan.push({ no: 26, name: 'Middle Tiles', cn: '中张', pts: 24,
               detail: 'All tiles are 4, 5, 6' });
  }
  // 27 Lower Tiles (1,2,3 only)
  if (suitTiles.length > 0 && suitTiles.every(t => numOf(t) <= 3) && honorTiles.length === 0) {
    fan.push({ no: 27, name: 'Lower Tiles', cn: '下张', pts: 24,
               detail: 'All tiles are 1, 2, 3' });
  }

  // =========================================================================
  // 16-POINT FANS
  // =========================================================================

  // 28 Pure Straight: 123, 456, 789 same suit
  (() => {
    for (const suit of ['m', 'p', 's']) {
      const starts = chowSignatures.filter(s => s.startsWith(suit)).map(s => Number(s.slice(1))).sort((a, b) => a - b);
      if (starts.includes(1) && starts.includes(4) && starts.includes(7)) {
        fan.push({ no: 28, name: 'Pure Straight', cn: '一色三同顺? 一般高', pts: 16,
                   detail: 'Chows 1-2-3, 4-5-6, 7-8-9 in the same suit' });
        return;
      }
    }
  })();
  // 29 Three-Suited Terminal Chows
  (() => {

    for (const pairSuit of ['m','p','s']) {

      if (
        !pair ||
        !pair.every(t => t === `${pairSuit}5`)
      ) {
        continue;
      }

      const otherSuits =
        ['m','p','s'].filter(
          s => s !== pairSuit
        );

      const s1 = otherSuits[0];
      const s2 = otherSuits[1];

      const has123s1 =
        chowSignatures.includes(`${s1}1`);

      const has789s1 =
        chowSignatures.includes(`${s1}7`);

      const has123s2 =
        chowSignatures.includes(`${s2}1`);

      const has789s2 =
        chowSignatures.includes(`${s2}7`);

      if (
        has123s1 &&
        has789s1 &&
        has123s2 &&
        has789s2
      ) {

        fan.push({
          no: 29,
          name: 'Three-Suited Terminal Chows',
          cn: '三色双龙会',
          pts: 16,
          detail:
            '123 and 789 in two suits, pair of 5s in the third'
        });

        return;
      }
    }

  })();
  // 30 Pure Shifted Chows
  (() => {
    for (const suit of ['m', 'p', 's']) {
      const starts = chowSignatures.filter(s => s.startsWith(suit)).map(s => Number(s.slice(1))).sort((a, b) => a - b);
      for (let i = 0; i + 2 < starts.length; i++) {
        const a = starts[i], b = starts[i + 1], c = starts[i + 2];
        const step1 = b === a + 1 && c === a + 2;
        const step2 = b === a + 2 && c === a + 4;
        if (step1 || step2) {
          fan.push({ no: 30, name: 'Pure Shifted Chows', cn: '一色三步高', pts: 16,
                     detail: 'Three chows in one suit, each shifted one or two up' });
          return;
        }
      }
    }
  })();
  // 31 All Fives: every set includes a 5
  (() => {
    const allSets = [...groups];
    if (allSets.length === 0) return;
    const setHasFive = g => g.tiles.some(t => !isHonor(t) && numOf(t) === 5);
    const pairHasFive = pair ? pair.some(t => !isHonor(t) && numOf(t) === 5) : false;
    if (allSets.every(setHasFive) && pairHasFive) {
      fan.push({ no: 31, name: 'All Fives', cn: '五门齐', pts: 16,
                 detail: 'Every set (and the pair) includes a 5 tile' });
    }
  })();
  // 32 Triple Pung
  (() => {

    const byNum = {};

    for (const g of groups) {

      if (
        g.type !== 'pung' &&
        g.type !== 'kong'
      ) continue;

      if (isHonor(g.tiles[0]))
        continue;

      const n = numOf(g.tiles[0]);

      byNum[n] = byNum[n] || new Set();

      byNum[n].add(
        suitOf(g.tiles[0])
      );
    }

    if (
      Object.values(byNum)
        .some(suits => suits.size === 3)
    ) {

      fan.push({
        no: 32,
        name: 'Triple Pung',
        cn: '三色三同刻',
        pts: 16,
        detail:
          'Same-number pungs in all three suits'
      });
    }

  })();
  // 33 Three Concealed Pungs
  if (nConcealedPungs >= 3) {
    fan.push({ no: 33, name: 'Three Concealed Pungs', cn: '三暗刻', pts: 16,
               detail: 'Three concealed Pungs or Kongs' });
  }

  // =========================================================================
  // 12-POINT FANS
  // =========================================================================

  // 36 Upper Four (suit tiles 6-9 only)
  if (suitTiles.length > 0 && suitTiles.every(t => numOf(t) >= 6) && honorTiles.length === 0) {
    fan.push({ no: 36, name: 'Upper Four', cn: '六七八九? 上四', pts: 12,
               detail: 'Suit tiles only, all in 6-9' });
  }
  // 37 Lower Four (suit tiles 1-4 only)
  if (suitTiles.length > 0 && suitTiles.every(t => numOf(t) <= 4) && honorTiles.length === 0) {
    fan.push({ no: 37, name: 'Lower Four', cn: '下四', pts: 12,
               detail: 'Suit tiles only, all in 1-4' });
  }
  // 38 Big Three Winds
  if (nWindPungs === 3) {
    fan.push({ no: 38, name: 'Big Three Winds', cn: '大三喜', pts: 12,
               detail: 'Pungs/Kongs of three Wind tiles' });
  }

  // =========================================================================
  // 8-POINT FANS
  // =========================================================================

  // 39 Mixed Straight
  (() => {
    const s1 = chowSignatures.includes('m1') || chowSignatures.includes('p1') || chowSignatures.includes('s1');
    // need 1-2-3 in one suit, 4-5-6 in another, 7-8-9 in the third
    const bySuitStarts = {};
    for (const sig of chowSignatures) {
      const suit = sig[0]; const n = Number(sig.slice(1));
      bySuitStarts[suit] = bySuitStarts[suit] || [];
      bySuitStarts[suit].push(n);
    }
    const suits = ['m', 'p', 's'];
    let found = false;
    for (const a of suits) for (const b of suits) for (const c2 of suits) {
      if (a === b || b === c2 || a === c2) continue;
      if (bySuitStarts[a]?.includes(1) && bySuitStarts[b]?.includes(4) && bySuitStarts[c2]?.includes(7)) found = true;
    }
    if (found) {
      fan.push({ no: 39, name: 'Mixed Straight', cn: '三色三步高? 一般高', pts: 8,
                 detail: 'Chows 1-2-3, 4-5-6, 7-8-9 in three different suits' });
    }
  })();
  // 40 Reversible Tiles
  if (handTiles.length > 0 && handTiles.every(t => REVERSIBLE.has(t))) {
    fan.push({ no: 40, name: 'Reversible Tiles', cn: '翻花? 可胡? 连六', pts: 8,
               detail: 'Only vertically symmetrical tiles (1,2,3,4,5,8,9 Dots; 2,4,5,6,8,9 Bamboo; White Dragon)' });
  }
  // 41 Mixed Triple Chow
  (() => {
    const starts = {};
    for (const sig of chowSignatures) {
      const n = Number(sig.slice(1));
      starts[n] = starts[n] || [];
      starts[n].push(sig[0]);
    }
    if (
      Object.values(starts).some(suits => new Set(suits).size === 3)) {
      fan.push({ no: 41, name: 'Mixed Triple Chow', cn: '三色三同顺', pts: 8,
                 detail: 'Same chow sequence in all three suits' });
    }
  })();
  // 42 Mixed Shifted Pungs (three suited shifted pungs)
  (() => {
    const pungs = groups.filter(
      g => g.type === 'pung' || g.type === 'kong'
    );

    const entries = pungs
      .filter(g => !isHonor(g.tiles[0]))
      .map(g => ({
        suit: suitOf(g.tiles[0]),
        num: numOf(g.tiles[0]),
      }));

    for (const a of entries) {
      for (const b of entries) {
        for (const c of entries) {

          const suits = new Set([a.suit, b.suit, c.suit]);

          if (suits.size !== 3)
            continue;

          const nums = [a.num, b.num, c.num].sort((x,y)=>x-y);

          if (
            nums[1] === nums[0] + 1 &&
            nums[2] === nums[0] + 2
          ) {
            fan.push({
              no: 42,
              name: 'Mixed Shifted Pungs',
              cn: '三色三节高',
              pts: 8,
              detail:
                'Three pungs in different suits with consecutive numbers'
            });
            return;
          }
        }
      }
    }
  })();
  // 44 Last Tile Draw / 45 Last Tile Claim / 58 Last Tile
  if (winMethod === 'lasttile') {
    fan.push({ no: 58, name: 'Last Tile', cn: '海底摸月? 河底捞鱼', pts: 4,
               detail: 'Winning on the last tile of the wall/game' });
  }
  // 47 Robbing the Kong
  if (winMethod === 'robkong') {
    fan.push({ no: 47, name: 'Robbing the Kong', cn: '抢杠', pts: 8,
               detail: 'Winning on the tile added to a melded pung to make a Kong' });
  }
  // 48 Two Concealed Kongs
  if (nConcealedKongs === 2) {
    fan.push({ no: 48, name: 'Two Concealed Kongs', cn: '两暗杠', pts: 8,
               detail: 'Two concealed Kongs' });
  }

  // =========================================================================
  // 6-POINT FANS
  // =========================================================================

  // 49 All Pungs: four pungs/kongs + pair
  if (nPungs + nKongs === 4 && pair) {
    fan.push({ no: 49, name: 'All Pungs', cn: '碰碰和', pts: 6,
               detail: 'Four Pungs/Kongs and one pair' });
  }
  // 50 Half Flush
  if (nSuits === 1 && honorTiles.length > 0) {
    fan.push({ no: 50, name: 'Half Flush', cn: '混一色', pts: 6,
               detail: 'One suit plus Honor tiles' });
  }
  // 51 Mixed Shifted Chows
  (() => {
    const bySuitStarts = {};
    for (const sig of chowSignatures) {
      const suit = sig[0]; const n = Number(sig.slice(1));
      bySuitStarts[suit] = (bySuitStarts[suit] || []).concat(n);
    }
    const suits = ['m', 'p', 's'];
    for (const a of suits) for (const b of suits) for (const c2 of suits) {
      if (a === b || b === c2 || a === c2) continue;
      const A = bySuitStarts[a] || [], B = bySuitStarts[b] || [], C = bySuitStarts[c2] || [];
      for (const x of A) for (const y of B) for (const z of C) {
        if (y === x + 1 && z === x + 2) {
          fan.push({ no: 51, name: 'Mixed Shifted Chows', cn: '三色三步高? 混一色三步高', pts: 6,
                     detail: 'Three chows, one in each suit, each shifted up one' });
          return;
        }
      }
    }
  })();
  // 52 All Types: five sets each of a different type
  (() => {
    const types = new Set();
    for (const g of groups) {
      if (g.type === 'chow') types.add('chow');
      else if (g.type === 'pung') types.add('pung');
      else if (g.type === 'kong') types.add('kong');
    }
    if (pair) types.add('pair');
    // five distinct types among chow/pung/kong/pair plus honors distinction -> simplified:
    const honorTypes = new Set(groups.filter(g => (g.type === 'pung' || g.type === 'kong')).map(g => suitOf(g.tiles[0])));
    if (types.size >= 4 && honorTiles.length > 0 && suitTiles.length > 0) {
      fan.push({ no: 52, name: 'All Types', cn: '五齐? 五门齐?', pts: 6,
                 detail: 'Each of the five sets is of a different tile type' });
    }
  })();

  // ---- Wait-based fans (need the winning tile) ----
  const waitFans = detectWaitFans(groups, pair, winningTile, waitType, winMethod, winningTileGroup);
  fan.push(...waitFans);
  const waitFanNos = new Set(waitFans.map(f => f.no));


  // 53 Melded Hand (needs all sets exposed + win on discard single wait — flag-based)
  if (winMethod === 'discard' && nMelded === groups.length && groups.length === 4 && (waitFanNos.has(79) || input.waitType === 'single')) {
    fan.push({ no: 53, name: 'Melded Hand', cn: '门前清? 碰碰和? 局? 全带? ', pts: 6,
               detail: 'Every set completed from discards; win by discard on a single wait' });
  }
  // 54 Two Dragon Pungs
  if (nDragonPungs === 2) {
    fan.push({ no: 54, name: 'Two Dragon Pungs', cn: '两双龙', pts: 6,
               detail: 'Two Pungs/Kongs of Dragon tiles' });
  }
  // 55 Outside Hand
  (() => {

    const setOK = (g) => {

      if (g.type === 'chow') {
        return g.tiles.some(
          t => isTerminal(t) || isHonor(t)
        );
      }

      return isTerminal(g.tiles[0]) ||
            isHonor(g.tiles[0]);
    };

    const pairOK =
      pair &&
      pair.some(t => isTerminal(t) || isHonor(t));

    if (groups.every(setOK) && pairOK) {

      fan.push({
        no: 55,
        name: 'Outside Hand',
        cn: '全带幺',
        pts: 4,
        detail:
          'Every set and the pair contains a terminal or honor'
      });
    }

  })();
  // =========================================================================
  // 4-POINT FANS
  // =========================================================================

  // 56 Fully Concealed (concealed hand + self-draw)
  if (fullyConcealed && winMethod === 'selfdraw') {
    fan.push({ no: 56, name: 'Fully Concealed Hand', cn: '门前清自摸', pts: 4,
               detail: 'No melded sets; won by self-draw' });
  }
  // 57 Two Melded Kongs / 57B one melded + one concealed
  if (nMeldedKongs === 2) {
    fan.push({ no: 57, name: 'Two Melded Kongs', cn: '两明杠', pts: 4,
               detail: 'Two melded Kongs' });
  }
  if (nMeldedKongs === 1 && nConcealedKongs === 1) {
    fan.push({ no: 57, name: 'One Melded and One Concealed Kong', cn: '一明一暗杠', pts: 6,
               detail: 'One melded Kong and one concealed Kong' });
  }

  // =========================================================================
  // 2-POINT FANS
  // =========================================================================

  // 59 Dragon Pung (unless Big Three Dragons / Little Three Dragons already score)
  const bigThreeDragons = fan.some(f => f.no === 2);
  const littleThreeDragons = fan.some(f => f.no === 10);
  if (!bigThreeDragons && !littleThreeDragons) {
    for (const d of dragons) {
      if (hasPungOf(d)) {
        fan.push({ no: 59, name: 'Dragon Pung', cn: '台? 三元刻', pts: 2,
                   detail: `Pung or Kong of ${tileDef(d).cn}` });
      }
    }
  } else if (nDragonPungs === 2 && !littleThreeDragons) {
    // Two dragon pungs without a pair of the third -> score Two Dragon Pungs (6) already above;
    // do not double-count Dragon Pung.
  }
  // 60 Prevalent Wind
  if (prevalentWind && hasPungOf(`h${prevalentWind}`)) {
    fan.push({ no: 60, name: 'Prevalent Wind', cn: '圈风', pts: 2,
               detail: `Pung or Kong of the prevalent wind (${prevalentWind})` });
  }
  // 61 Seat Wind
  if (seatWind && hasPungOf(`h${seatWind}`)) {
    fan.push({ no: 61, name: 'Seat Wind', cn: '门风', pts: 2,
               detail: `Pung or Kong of your seat wind (${seatWind})` });
  }
  // 62 Concealed Hand: no melds, win by discard
  if (fullyConcealed && winMethod === 'discard') {
    fan.push({ no: 62, name: 'Concealed Hand', cn: '门前清', pts: 2,
               detail: 'No melded sets; won on a discard' });
  }
  // 63 All Chows
  if (nChows === 4 && honorTiles.length === 0 && pair) {
    fan.push({ no: 63, name: 'All Chows', cn: '平和? 一色四顺? ', pts: 2,
               detail: 'Four chows, no honors' });
  }
  // 64 Tile Hog: four copies of one suit tile not used as a kong
  const tileHogs = tileHogKeys(groups, counts);
  if (tileHogs.length > 0) {
    fan.push({ no: 64, name: 'Tile Hog', cn: '四归一? 独杠? ', pts: 2 * tileHogs.length,
               detail: `${tileHogs.length} Tile Hog${tileHogs.length === 1 ? '' : 's'}: ${tileHogs.map(key => tileDef(key).cn).join(', ')} (2 points each)` });
  }
  // 65 Double Pung
  (() => {
    const byNum = {};
    for (const g of groups) {
      if ((g.type !== 'pung' && g.type !== 'kong') || isHonor(g.tiles[0])) continue;
      const n = numOf(g.tiles[0]);
      byNum[n] = ((byNum[n] && Array.isArray(byNum[n])) ? byNum[n] : []).concat(suitOf(g.tiles[0]));
    }
    const doublePungNumbers = Object.keys(byNum).filter(n =>
      new Set(byNum[n]).size >= 2
    );
    if (doublePungNumbers.length > 0) {
      fan.push({ no: 65, name: 'Double Pung', cn: '双同刻', pts: 2 * doublePungNumbers.length,
                 detail: `Pungs/Kongs of the same number in two suits (${doublePungNumbers.join(', ')})` });
    }
  })();
  // 66 Two Concealed Pungs
  if (nConcealedPungs === 2) {
    fan.push({ no: 66, name: 'Two Concealed Pungs', cn: '两暗刻', pts: 2,
               detail: 'Two concealed Pungs' });
  }
  // 67 Concealed Kong
  if (nConcealedKongs > 0) {
    fan.push({ no: 67, name: 'Concealed Kong', cn: '暗杠',
      pts: 2 * nConcealedKongs,
      detail: `${nConcealedKongs} concealed kong(s)`
    });
  }
  // =========================================================================
  // 1-POINT FANS
  // =========================================================================

  // 68 All Simples: no terminals or honors
  if (handTiles.length > 0 && handTiles.every(t => !isTerminal(t) && !isHonor(t))) {
    fan.push({ no: 68, name: 'All Simples', cn: '断幺', pts: 1,
               detail: 'No terminal (1 or 9) or Honor tiles' });
  }
  // 69 Pure Double Chow
  (() => {
    const c = {};
    for (const sig of chowSignatures) c[sig] = (c[sig] || 0) + 1;
    const pureDoubleChowCount = Object.values(c).filter(n => n === 2).length;
    if (pureDoubleChowCount > 0) {
      fan.push({ no: 69, name: 'Pure Double Chow', cn: '双同顺', pts: pureDoubleChowCount,
                 detail: `${pureDoubleChowCount} pair(s) of identical chows in the same suit` });
    }
  })();
  // 70 Mixed Double Chow
  (() => {
    const byNumSuits = {};
    for (const sig of chowSignatures) {
      const n = Number(sig.slice(1));
      byNumSuits[n] = (byNumSuits[n] || []).concat(sig[0]);
    }
    let count = 0;

    for (const suits of Object.values(byNumSuits)) {
      const uniqueSuits = new Set(suits);

      if (uniqueSuits.size >= 2) {
        count++;
      }
    }

    if (count > 0) {
      fan.push({
        no: 70,
        name: 'Mixed Double Chow',
        cn: '双碰同顺? 混双顺',
        pts: count,
        detail: `${count} mixed double chow(s)`
      });
    }
  })();
  // 71 Short Straight
  (() => {
    let shortStraightCount = 0;
    for (const suit of ['m', 'p', 's']) {
      const starts = chowSignatures.filter(s => s.startsWith(suit)).map(s => Number(s.slice(1))).sort((a, b) => a - b);
      for (let i = 0; i < starts.length; i++) {
        for (let j = i + 1; j < starts.length; j++) {
          if (starts[j] === starts[i] + 3) shortStraightCount++;
        }
      }
    }
    if (shortStraightCount > 0) {
      fan.push({ no: 71, name: 'Short Straight', cn: '连六', pts: shortStraightCount,
                 detail: `${shortStraightCount} pair(s) of consecutive chows in the same suit` });
    }
  })();
  // 72 Two Terminal Chows
  (() => {
    const bySuit = {};
    for (const sig of chowSignatures) {
      const start = Number(sig.slice(1));
      if (start !== 1 && start !== 7) continue;
      const suit = sig[0];
      bySuit[suit] = bySuit[suit] || { ones: 0, sevens: 0 };
      bySuit[suit][start === 1 ? 'ones' : 'sevens']++;
    }
    const twoTerminalChowCount = Object.values(bySuit)
      .reduce((count, chows) => count + chows.ones * chows.sevens, 0);
    if (twoTerminalChowCount > 0) {
      fan.push({ no: 72, name: 'Two Terminal Chows', cn: '双龙会', pts: twoTerminalChowCount,
                 detail: `${twoTerminalChowCount} pair(s) of 1-2-3 and 7-8-9 chows in the same suit` });
    }
  })();
  // 73 Pung of Terminals (1 or 9 or Winds; Dragons score 2 via #59 instead)
  if (!bigThreeDragons) {
    const windOrTerminalPungs = winds.filter(hasPungOf).length;
    const terminalNumPungs = groups.filter(g => (g.type === 'pung' || g.type === 'kong') && !isHonor(g.tiles[0]) && (numOf(g.tiles[0]) === 1 || numOf(g.tiles[0]) === 9)).length;
    if (windOrTerminalPungs + terminalNumPungs > 0 && nDragonPungs === 0) {
      fan.push({ no: 73, name: 'Pung of Terminals or Honors', cn: '幺九刻', pts: windOrTerminalPungs + terminalNumPungs,
                 detail: `Pung/Kong of 1, 9, or Winds (x${windOrTerminalPungs + terminalNumPungs})` });
    }
  }
  // 74 Melded Kong
  if (nMeldedKongs > 0) {
    fan.push({ no: 74, name: 'Melded Kong', cn: '明杠',
      pts: nMeldedKongs,
      detail: `${nMeldedKongs} melded kong(s)`
    });
  }
  // 75 One Voided Suit: exactly two suits
  if (nSuits === 2) {
    fan.push({ no: 75, name: 'One Voided Suit', cn: '缺一门', pts: 1,
               detail: 'Tiles from only two of the three suits' });
  }
  // 76 No Honors
  if (handTiles.length > 0 && honorTiles.length === 0) {
    fan.push({ no: 76, name: 'No Honors', cn: '无字', pts: 1,
               detail: 'Suit tiles only' });
  }

  // 80 Self-Drawn (not combinable with Last Tile Draw per rulebook)
  const lastTileDraw = fan.some(f => f.no === 44);
  if (winMethod === 'selfdraw' && !lastTileDraw) {
    fan.push({ no: 80, name: 'Self-Drawn', cn: '自摸', pts: 1,
               detail: 'Winning tile drawn from the wall' });
  }

  // =========================================================================
  // Exclusion (non-repeat) principles — curated subset
  // =========================================================================
  const nos = new Set(fan.map(f => f.no));
  const drop = new Set();

  if (nos.has(6)) {
    [19, 22, 62, 76, 79].forEach(n => drop.add(n));
  }
  if (nos.has(20) || nos.has(34)) {
    [52, 62, 79].forEach(n => drop.add(n));
  }
  if (nos.has(1)) { // Big Four Winds
    [12, 38, 49, 60, 61, 73].forEach(n => drop.add(n)); // Big Three Winds, All Pungs, Prevalent/Seat wind, Pung of Terminals
  }
  if (nos.has(9)) { // Little Four Winds
    drop.add(38); // Big Three Winds
    drop.add(73); // Pung of Terminals or Honors
  }
  if (nos.has(2)) { // Big Three Dragons
    drop.add(59); drop.add(10);
  }
  if (nos.has(3)) { // All Green
    // drop.add(22);
  }
  if (nos.has(4)) { // Nine Gates
    [22, 62, 73, 76].forEach(n => drop.add(n));
  }
  if (nos.has(10)) { // Little Three Dragons
    drop.add(54);
  }
  if (nos.has(5)) { // Four Kongs
    [48, 49, 57, 67, 74, 79].forEach(n => drop.add(n));
  }
  if (nos.has(12)) { // Four Concealed Pungs -> implies All Pungs and Three Concealed Pungs
    drop.add(33);
    drop.add(49);
    drop.add(62);
  }
  if (nos.has(14)) { // Quadruple Chows
    drop.add(23);
    drop.add(64); // Tile Hog (per rulebook note)
    drop.add(63); // All Chows (per rulebook note)
  }
  if (nos.has(15)) { // Four Pure Shifted Pungs
    [24, 49].forEach(n => drop.add(n));
  }
  if (nos.has(16)) { // Four Shifted Chows
    [30, 71, 72].forEach(n => drop.add(n));
  }
  if (nos.has(48)) { // Two Concealed Kongs
    drop.add(67);
  }
  if (nos.has(32)) { // Triple Pung
    drop.add(65); // Double Pung from the same three pungs
  }
  if (nos.has(53)) { // Melded Hand
    drop.add(79); // Single Wait
  }
  if (nos.has(57)) { // Two Melded Kongs
    drop.add(74);
  }
  if (nos.has(17)) { // Three Kongs -> implies All Pungs
    drop.add(49);
    [48, 57, 67, 74].forEach(n => drop.add(n));
  }
  if (nos.has(7)) { // Thirteen Orphans
    [52, 55, 62, 79].forEach(n => drop.add(n));
  }
  if (nos.has(19)) { // Seven Pairs
    drop.add(56); // Fully Concealed (per rulebook note)
    drop.add(62); // Concealed Hand is not scored with Seven Pairs.
    drop.add(79); // Single Wait
  }
  if (nos.has(25)) { // Upper Tiles
    [36, 76].forEach(n => drop.add(n));
  }
  if (nos.has(26)) { // Middle Tiles
    [68, 76].forEach(n => drop.add(n));
  }
  if (nos.has(27)) { // Lower Tiles
    [37, 76].forEach(n => drop.add(n));
  }
  if (nos.has(21)) { // All Even Pungs
    [49, 68, 76].forEach(n => drop.add(n));
  }
  if (nos.has(40)) { // Reversible Tiles
    drop.add(75);
  }
  if (nos.has(41)) { // Mixed Triple Chow
    drop.add(70); // Mixed Double Chow from the same three chows
  }
  if (nos.has(56)) { // Fully Concealed Hand
    drop.add(80); // Self-Drawn
  }
  if (nos.has(68)) { // All Simples
    drop.add(76); // No Honors
  }
  if (nos.has(13)) { // Pure Terminal Chows
    [22, 63, 69, 72, 76].forEach(n => drop.add(n));
  }
  if (nos.has(11)) { // All Honors -> implies All Terminals and Honors
    drop.add(18);
    drop.add(55); // Outside Hand (per rulebook note)
  }
  if (nos.has(22)) { // Full Flush -> implies One Voided Suit, No Honors, All Simples
    [75, 76].forEach(n => drop.add(n));
  }
  if (nos.has(29)) { // Three-Suited Terminal Chows
    drop.add(75);
    drop.add(72); // Two Terminal Chows
    drop.add(70); // Mixed Double Chow (per rulebook note)
    drop.add(63); // All Chows (per rulebook note)
  }
  if (nos.has(31)) { // Melded Hand
    drop.add(76); // No Honors
    drop.add(68); // All Simples
  }
  if (nos.has(50)) { // Half Flush -> implies One Voided Suit
    drop.add(75);
  }
  if (nos.has(50)) { // Melded Hand
    drop.add(75);
  }
  if (nos.has(8)) { // All Terminals
    [18, 49, 55, 73, 76].forEach(n => drop.add(n));
  }
  if (nos.has(49)) { // All Pungs vs concealed pung fans: keep both (different principle) — nothing
  }
  if (nos.has(63)) { // All Chows implies No Honors
    drop.add(76);
  }
  if (nos.has(80) && nos.has(44)) drop.add(80); // self-drawn not with last tile draw

  if (nos.has(28)) { // Pure Straight
    if (! nos.has(69)) { // No Pure Double Chow
      drop.add(71); // Short Straight
    }
    drop.add(72); // Two Terminal Chows
  }
  const finalFan = fan.filter(f => !drop.has(f.no));

  // 43 Chicken Hand: only if no other fan (excluding flowers)
  let baseTotal = finalFan.reduce((s, f) => s + f.pts, 0);
  if (baseTotal === 0) {
    finalFan.push({ no: 43, name: 'Chicken Hand', cn: '和了? 没番', pts: 8,
                    detail: 'No other scoring element (excluding flowers)' });
    baseTotal = 8;
  }

  const grandTotal = baseTotal + flowerCount;
  const winnable = baseTotal >= 8;

  const scoredFan = attachFanTiles(finalFan, groups, pair, winningTile, seatWind, prevalentWind, complexHand);

  return {
    valid: true,
    structure: v.structure,
    tilesCount: handTiles.length,
    flowersCount: flowerCount,
    fan: scoredFan.sort((a, b) => b.pts - a.pts),
    baseTotal,
    flowerTotal: flowerCount,
    grandTotal,
    winnable,
    notes,
    exclusionNote: 'Overlapping fans follow MCR non-repeat principles (curated subset). Rare overlap cases may need manual adjudication.',
  };
}

/**
 * Attach the tiles that produced each fan, so the UI can highlight them when
 * a scoring line is selected.
 *   tiles    — distinct tile keys (handy for text/key fallback)
 *   tileRefs — exact displayed instances: `g<group>t<pos>`, `p<pos>`, or `x<pos>`.
 *              `null` means "match by key" (winning-tile fans).
 */
function attachFanTiles(fan, groups, pair, winningTile, seatWind, prevalentWind, complexHand) {
  const sets = groups.filter(g => g.type === 'pung' || g.type === 'kong');
  const pungs = groups.filter(g => g.type === 'pung');
  const kongs = groups.filter(g => g.type === 'kong');
  const chows = groups.filter(g => g.type === 'chow');

  const uniq = (arr) => [...new Set(arr)];
  const complexTiles = complexHand ? complexHand.tiles : [];
  const all = uniq([...groups.flatMap(g => g.tiles), ...(pair || []), ...complexTiles]);
  const pairKeys = pair ? uniq(pair) : [];
  const flat = (gs) => uniq(gs.flatMap(g => g.tiles));

  const isHonor = (k) => parseKey(k).suit === 'h';
  const isDragon = (k) => ['hZ', 'hF', 'hB'].includes(k);
  const isWind = (k) => ['hE', 'hS', 'hW', 'hN'].includes(k);
  const isTerminal = (k) => {
    const p = parseKey(k);
    return ['m', 'p', 's'].includes(p.suit) && (p.num === 1 || p.num === 9);
  };
  const numOfKey = (k) => parseKey(k).num;

  const setsWith = (pred) => sets.filter(g => pred(g.tiles[0]));
  const groupRefs = (gs) => gs.flatMap((g) => {
    const gi = groups.indexOf(g);
    return g.tiles.map((_, ti) => `g${gi}t${ti}`);
  });
  const pairRefs = (pred) => (pair || [])
    .map((t, ti) => ({ t, ti }))
    .filter(({ t }) => !pred || pred(t))
    .map(({ ti }) => `p${ti}`);
  const complexRefs = () => complexTiles.map((_, index) => `x${index}`);
  const keyRefs = (keys) => {
    const set = new Set(keys);
    const out = [];
    groups.forEach((g, gi) => g.tiles.forEach((t, ti) => { if (set.has(t)) out.push(`g${gi}t${ti}`); }));
    (pair || []).forEach((t, ti) => { if (set.has(t)) out.push(`p${ti}`); });
    complexTiles.forEach((tile, index) => { if (set.has(tile)) out.push(`x${index}`); });
    return out;
  };

  // Chow selection helpers (chows are stored low-to-high; tiles[0] is the start)
  const chowStart = (g) => numOfKey(g.tiles[0]);
  const chowSuit = (g) => parseKey(g.tiles[0]).suit;
  const findChow = (suit, start) => chows.find(g => chowSuit(g) === suit && chowStart(g) === start);

  function pickPureStraight() {
    for (const suit of ['m', 'p', 's']) {
      const a = findChow(suit, 1);
      const b = findChow(suit, 4);
      const c = findChow(suit, 7);
      if (a && b && c) return [a, b, c];
    }
    return chows;
  }

  function pickShortStraight() {
    for (const suit of ['m', 'p', 's']) {
      const starts = uniq(chows.filter(g => chowSuit(g) === suit).map(chowStart))
        .sort((a, b) => a - b);
      for (let i = 0; i < starts.length - 1; i++) {
        if (starts[i + 1] - starts[i] === 3 && starts[i] <= 4) {
          return [findChow(suit, starts[i]), findChow(suit, starts[i + 1])];
        }
      }
    }
    return chows.slice(0, 2);
  }

  function pickTerminalChows() {
    for (const suit of ['m', 'p', 's']) {
      const a = findChow(suit, 1);
      const b = findChow(suit, 7);
      if (a && b) return [a, b];
    }
    return chows.filter(g => [1, 7].includes(chowStart(g)));
  }

  function pickThreeSuitedTerminalChows() {
    for (const s1 of ['m', 'p', 's']) {
      for (const s2 of ['m', 'p', 's']) {
        if (s1 === s2) continue;
        const a = findChow(s1, 1);
        const b = findChow(s1, 7);
        const c = findChow(s2, 1);
        const d = findChow(s2, 7);
        if (a && b && c && d) return [a, b, c, d];
      }
    }
    return chows.filter(g => [1, 7].includes(chowStart(g)));
  }

  function pickMixedStraight() {
    const ones = chows.filter(g => chowStart(g) === 1);
    const fours = chows.filter(g => chowStart(g) === 4);
    const sevens = chows.filter(g => chowStart(g) === 7);
    for (const a of ones) {
      for (const b of fours) {
        for (const c of sevens) {
          if (new Set([chowSuit(a), chowSuit(b), chowSuit(c)]).size === 3) return [a, b, c];
        }
      }
    }
    return chows;
  }

  return fan.map((f) => {
    let gs = null;          // selected groups
    let pairPred = null;    // selected pair tiles
    let keys = null;        // selected tile keys
    let winningOnly = false;

    switch (f.no) {
      // Dragon / wind based
      case 2:
      case 54:
      case 59:
        gs = setsWith(isDragon);
        break;
      case 9: // Little Four Winds: wind sets + wind pair
        gs = setsWith(isWind);
        pairPred = isWind;
        break;
      case 10: // Little Three Dragons: dragon sets + dragon pair
        gs = setsWith(isDragon);
        pairPred = isDragon;
        break;
      case 60: // Prevalent Wind
        gs = prevalentWind ? sets.filter(g => g.tiles[0] === `h${prevalentWind}`) : [];
        break;
      case 61: // Seat Wind
        gs = seatWind ? sets.filter(g => g.tiles[0] === `h${seatWind}`) : [];
        break;

      // Concealed / melded set fans
      case 12:
      case 66:
        gs = pungs.filter(g => g.concealed);
        break;
      case 48:
      case 67:
        gs = kongs.filter(g => g.concealed);
        break;
      case 74:
        gs = kongs.filter(g => !g.concealed);
        break;
      case 57:
        gs = kongs;
        break;
      case 49: // All Pungs
      case 65: // Double Pung
      case 15:
      case 24:
      case 42:
        gs = sets;
        break;
      case 73: // Pung of Terminals or Honors
        gs = setsWith(k => isTerminal(k) || isHonor(k));
        break;
      case 53: // Melded Hand
        gs = groups.filter(g => !g.concealed);
        break;

      // Chow based
      case 13: // Pure Terminal Chows
        gs = pickTerminalChows();
        break;
      case 72: // Two Terminal Chows
        gs = chows.filter(g =>
          [1, 7].includes(chowStart(g)) &&
          findChow(chowSuit(g), 1) &&
          findChow(chowSuit(g), 7)
        );
        break;
      case 14:
      case 16:
      case 30:
      case 51:
      case 69:
      case 70:
        gs = chows;
        break;
      case 28: // Pure Straight: 123 + 456 + 789 in one suit
        gs = pickPureStraight();
        break;
      case 29: // Three-Suited Terminal Chows: 123+789 in two suits
        gs = pickThreeSuitedTerminalChows();
        break;
      case 39: // Mixed Straight: 123 + 456 + 789 in three suits
        gs = pickMixedStraight();
        break;
      case 71: // Short Straight: two consecutive chows (6 tiles)
        gs = pickShortStraight();
        break;

      // Tile subsets
      case 31: // All Fives
        keys = all.filter(k => numOfKey(k) === 5);
        break;
      case 55: // Outside Hand
        keys = all.filter(k => isTerminal(k) || isHonor(k));
        break;
      case 64: { // Tile Hog: each suit tile with 4 copies and no kong
        const counts = handCounts(groups, pair);
        complexTiles.forEach(tile => { counts[tile] = (counts[tile] || 0) + 1; });
        keys = tileHogKeys(groups, counts);
        break;
      }

      // Win-condition fans point at the winning tile
      case 47:
      case 58:
      case 77:
      case 78:
      case 79:
        winningOnly = true;
        break;

      // Everything else is a property of the whole hand
      default:
        break;
    }

    if (gs) {
      return {
        ...f,
        tiles: uniq([...flat(gs), ...(pairPred ? pairKeys.filter(pairPred) : [])]),
        tileRefs: [...groupRefs(gs), ...(pairPred ? pairRefs(pairPred) : [])],
      };
    }
    if (keys) return { ...f, tiles: uniq(keys), tileRefs: keyRefs(keys) };
    if (winningOnly) return { ...f, tiles: winningTile ? [winningTile] : all, tileRefs: null };
    return { ...f, tiles: all, tileRefs: [...complexRefs(), ...groupRefs(groups), ...pairRefs()] };
  });
}

/**
 * Score a hand, accepting either structured groups/pair or raw tile lists.
 * When raw lists are provided, every valid reading is scored and the
 * highest-scoring interpretation is returned (with `decomposition`).
 */
export function scoreHand(input) {
  const hasRaw = input && (Array.isArray(input.melded) || Array.isArray(input.concealed));
  if (!hasRaw) return scoreCore(input);

  const d = decomposeHand(input);
  if (!d.ok) return { valid: false, errors: d.errors };

  let best = null;
  for (const cand of d.candidates) {
    const res = scoreCore({
      ...input,
      groups: cand.groups,
      pair: cand.pair,
      flowers: cand.flowers,
      complexHand: cand.complexHand || null,
      thirteenOrphansTiles: cand.thirteenOrphansTiles || [],
    });
    if (!res.valid) continue;
    res.decomposition = {
      structure: cand.structure,
      groups: cand.groups,
      pair: cand.pair,
      flowers: cand.flowers,
      complexHand: cand.complexHand || null,
      thirteenOrphansTiles: cand.thirteenOrphansTiles || null,
    };
    if (!best || res.grandTotal > best.grandTotal) best = res;
  }

  if (!best) return { valid: false, errors: ['Hand does not form a valid MCR structure.'] };

  best.raw = { melded: d.melded, concealed: d.concealed, flowers: d.flowers };
  return best;
}

/*
 * Detect wait-based fans (#77 Edge Wait, #78 Closed Wait, #79 Single Wait).
 * winningTile: the tile that completed the hand. We look at which group it belongs to.
 */
function detectWaitFans(groups, pair, winningTile, waitType, winMethod, winningTileGroup) {
  const out = [];
  if (!winningTile) return out;

  let detected = 'none';
  const p = parseKey(winningTile);

  // Single wait: winning tile completes the pair
  //if (pair && pair.every(t => t === winningTile)) detected = 'single';
  if (winningTileGroup === 'pair') detected = 'single';

  // Otherwise look at the group containing the winning tile
  if (detected === 'none' && winningTileGroup !== 'complexHand') {
    for (const g of groups) {
      if (!g.tiles.includes(winningTile)) continue;
        if (g.type === 'chow') {

          const nums = g.tiles
            .map(numOf)
            .sort((a, b) => a - b);

          const winNum = numOf(winningTile);

          // Edge wait:
          // winning on 3 to complete 123
          // winning on 7 to complete 789

          if (
              nums[0] === 1 &&
              nums[1] === 2 &&
              nums[2] === 3 &&
              winNum === 3
            ) {
            detected = 'edge';
          }
          else if (
              nums[0] === 7 &&
              nums[1] === 8 &&
              nums[2] === 9 &&
              winNum === 7
            ) {
            detected = 'edge';
          }
          else if (winNum === nums[1]) {
            detected = 'closed';
          }
        }
      // pung/kong waits don't score wait fans in MCR
      break;
    }
  }

  const chosen = waitType === 'auto' ? detected : waitType;
  if (chosen === 'edge') {
    out.push({ no: 77, name: 'Edge Wait', cn: '边张', pts: 1,
               detail: 'Waiting solely on 1 (for 1-2-3) or 9 (for 7-8-9)' });
  } else if (chosen === 'closed') {
    out.push({ no: 78, name: 'Closed Wait', cn: '坎张', pts: 1,
               detail: 'Waiting solely on the middle tile of a chow' });
  } else if (chosen === 'single') {
    out.push({ no: 79, name: 'Single Wait', cn: '单钓将', pts: 1,
               detail: 'Waiting solely on a tile to complete the pair' });
  }
  return out;
}
