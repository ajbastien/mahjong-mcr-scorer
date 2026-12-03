const SUITS = ['m', 'p', 's'];
const HONORS = ['hE', 'hS', 'hW', 'hN', 'hZ', 'hF', 'hB'];
const KNITTED_RANKS = [
  [1, 4, 7],
  [2, 5, 8],
  [3, 6, 9],
];

const KNITTED_PATTERNS = [];
for (const first of SUITS) {
  for (const second of SUITS) {
    if (second === first) continue;
    const third = SUITS.find(suit => suit !== first && suit !== second);
    KNITTED_PATTERNS.push([
      ...KNITTED_RANKS[0].map(rank => `${first}${rank}`),
      ...KNITTED_RANKS[1].map(rank => `${second}${rank}`),
      ...KNITTED_RANKS[2].map(rank => `${third}${rank}`),
    ]);
  }
}

function countsOf(tiles) {
  const counts = new Map();
  for (const tile of tiles) counts.set(tile, (counts.get(tile) || 0) + 1);
  return counts;
}

function makeCandidate(no, tiles, flowers, structure) {
  const names = {
    6: 'Seven Shifted Pairs',
    20: 'Greater Honors and Knitted Tiles',
    34: 'Lesser Honors and Knitted Tiles',
    35: 'Knitted Straight',
  };
  return {
    groups: [],
    pair: null,
    flowers: flowers.slice(),
    structure,
    complexHand: { no, name: names[no], tiles: tiles.slice() },
  };
}

function isSevenShiftedPairs(tiles) {
  if (tiles.length !== 14 || !tiles.every(tile => /^[mps][1-9]$/.test(tile))) return false;
  const counts = countsOf(tiles);
  if (counts.size !== 7 || [...counts.values()].some(count => count !== 2)) return false;
  const keys = [...counts.keys()];
  if (new Set(keys.map(tile => tile[0])).size !== 1) return false;
  const ranks = keys.map(tile => Number(tile[1])).sort((a, b) => a - b);
  return ranks.every((rank, index) => index === 0 || rank === ranks[index - 1] + 1);
}

function knittedPatternFor(tiles) {
  if (tiles.length !== 9 || new Set(tiles).size !== 9) return null;
  const tileSet = new Set(tiles);
  return KNITTED_PATTERNS.find(pattern =>
    pattern.length === tileSet.size && pattern.every(tile => tileSet.has(tile))
  ) || null;
}

function isHonorsAndKnitted(tiles, expectedHonorCount) {
  if (tiles.length !== 14) return false;
  const honors = tiles.filter(tile => tile.startsWith('h'));
  const suited = tiles.filter(tile => /^[mps][1-9]$/.test(tile));
  if (honors.length !== expectedHonorCount ||
      new Set(honors).size !== expectedHonorCount ||
      honors.some(tile => !HONORS.includes(tile)) ||
      honors.length + suited.length !== 14 ||
      new Set(suited).size !== suited.length) {
    return false;
  }

  const suitedCount = 14 - expectedHonorCount;
  return KNITTED_PATTERNS.some(pattern =>
    suited.length === suitedCount && suited.every(tile => pattern.includes(tile))
  );
}

export function getUnmeldedComplexHandCandidates(tiles, flowers) {
  const candidates = [];
  if (isSevenShiftedPairs(tiles)) {
    candidates.push(makeCandidate(6, tiles, flowers, 'sevenShiftedPairs'));
  }
  if (isHonorsAndKnitted(tiles, 7)) {
    candidates.push(makeCandidate(20, tiles, flowers, 'greaterHonorsKnitted'));
  }
  if (isHonorsAndKnitted(tiles, 5) || isHonorsAndKnitted(tiles, 6)) {
    candidates.push(makeCandidate(34, tiles, flowers, 'lesserHonorsKnitted'));
  }
  return candidates;
}

export function getKnittedStraightRemainders(tiles) {
  const counts = countsOf(tiles);
  const candidates = [];
  for (const pattern of KNITTED_PATTERNS) {
    if (!pattern.every(tile => counts.has(tile))) continue;
    const remaining = new Map(counts);
    for (const tile of pattern) {
      const count = remaining.get(tile);
      if (count === 1) remaining.delete(tile);
      else remaining.set(tile, count - 1);
    }
    candidates.push({
      knittedTiles: pattern.slice(),
      remainingTiles: [...remaining].flatMap(([tile, count]) => Array(count).fill(tile)),
    });
  }
  return candidates;
}

export function isValidComplexHand(complexHand, groups, pair) {
  if (!complexHand || !Array.isArray(complexHand.tiles)) return null;
  const { no, tiles } = complexHand;

  if (no === 6 && groups.length === 0 && !pair && isSevenShiftedPairs(tiles)) {
    return 'sevenShiftedPairs';
  }
  if (no === 20 && groups.length === 0 && !pair && isHonorsAndKnitted(tiles, 7)) {
    return 'greaterHonorsKnitted';
  }
  if (no === 34 && groups.length === 0 && !pair &&
      (isHonorsAndKnitted(tiles, 5) || isHonorsAndKnitted(tiles, 6))) {
    return 'lesserHonorsKnitted';
  }
  if (no === 35 && knittedPatternFor(tiles) && groups.length === 1 &&
      Array.isArray(pair) && pair.length === 2 && pair[0] === pair[1]) {
    const [group] = groups;
    const validSet = ['chow', 'pung', 'kong'].includes(group.type) &&
      (group.type === 'chow' ||
        (group.tiles.length > 0 && group.tiles.every(tile => tile === group.tiles[0])));
    if (validSet) return 'knittedStraight';
  }
  return null;
}

export function getComplexHandFan(complexHand) {
  if (!complexHand) return null;
  const fans = {
    6: {
      name: 'Seven Shifted Pairs',
      cn: '连七对',
      pts: 88,
      detail: 'Seven consecutive pairs in one suit',
    },
    20: {
      name: 'Greater Honors and Knitted Tiles',
      cn: '七星不靠',
      pts: 24,
      detail: 'All seven honors plus seven distinct tiles from a knitted straight',
    },
    34: {
      name: 'Lesser Honors and Knitted Tiles',
      cn: '全不靠',
      pts: 12,
      detail: 'Five or six distinct honors with the remaining distinct tiles from a knitted straight',
    },
    35: {
      name: 'Knitted Straight',
      cn: '组合龙',
      pts: 12,
      detail: 'A knitted straight plus one set and a pair',
    },
  };
  const fan = fans[complexHand.no];
  return fan ? { no: complexHand.no, ...fan } : null;
}
