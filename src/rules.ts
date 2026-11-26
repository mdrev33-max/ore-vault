export type Ore = 'silver' | 'gold' | 'diamond';
export type SymbolKind = Ore | 'charge';
export type Cell = Readonly<{ kind: SymbolKind }>;
export type Grid = readonly (readonly Cell[])[];
export const ROWS = 3;
export const REELS = 5;
export const BET_SIZES = [1, 2, 5, 10, 25, 50, 100] as const;
export const UNITS_PER_CREDIT = 10;
export const MIN_CLUSTER = 5;
export const MIN_CHARGES = 3;
export const VAULT_PAYOUTS = { base: 10, silver: 5, gold: 10 } as const;
export const CLUSTER_PAYOUTS = {
  silver: { base: 11, step: 1 },
  gold: { base: 14, step: 4 },
  diamond: { base: 20, step: 12 },
} as const satisfies Record<Ore, { base: number; step: number }>;

export type Cluster = { ore: Ore; cells: number[]; awardUnits: number };
type VaultBonus = { silverCells: number[]; goldCells: number[]; awardUnits: number };

const neighbors = Array.from({ length: ROWS * REELS }, (_, index) => {
  const row = Math.floor(index / REELS);
  const column = index % REELS;
  const adjacent: number[] = [];
  if (row > 0) adjacent.push(index - REELS);
  if (row < ROWS - 1) adjacent.push(index + REELS);
  if (column > 0) adjacent.push(index - 1);
  if (column < REELS - 1) adjacent.push(index + 1);
  return adjacent;
});

export function resolveSpin(grid: Grid, bet: number = BET_SIZES[0]) {
  if (!BET_SIZES.some(size => size === bet)) {
    throw new RangeError('Expected one of the supported bet sizes.');
  }
  if (grid.length !== ROWS || grid.some(row => row.length !== REELS)) {
    throw new Error('Expected a tray of three rows and five reels.');
  }
  const board = grid.flat();
  const visited = new Uint8Array(board.length);
  const clusters: Cluster[] = [];
  const chargeCells: number[] = [];
  for (let first = 0; first < board.length; first++) {
    const ore = board[first].kind;
    if (ore === 'charge') {
      chargeCells.push(first);
      continue;
    }
    if (visited[first]) continue;

    // Keep one queue for the entire connected group, using row-major board indexes.
    const cells = [first];
    visited[first] = 1;
    for (let next = 0; next < cells.length; next++) {
      for (const adjacent of neighbors[cells[next]]) {
        if (visited[adjacent] || board[adjacent].kind !== ore) continue;
        visited[adjacent] = 1;
        cells.push(adjacent);
      }
    }
    if (cells.length >= MIN_CLUSTER) {
      const { base, step } = CLUSTER_PAYOUTS[ore];
      const awardUnits = (base + (cells.length - MIN_CLUSTER) * step) * bet;
      clusters.push({ ore, cells, awardUnits });
    }
  }
  const stakeUnits = bet * UNITS_PER_CREDIT;
  const baseUnits = clusters.reduce((sum, cluster) => sum + cluster.awardUnits, 0);
  let bonus: VaultBonus | null = null;
  if (chargeCells.length >= MIN_CHARGES) {
    const silverCells: number[] = [];
    const goldCells: number[] = [];
    // Visit each reward cell once, even when several charges border it.
    for (const [index, cell] of board.entries()) {
      if (!neighbors[index].some(adjacent => board[adjacent].kind === 'charge')) continue;
      if (cell.kind === 'silver') silverCells.push(index);
      if (cell.kind === 'gold') goldCells.push(index);
    }
    const awardUnits = (VAULT_PAYOUTS.base + VAULT_PAYOUTS.silver * silverCells.length +
      VAULT_PAYOUTS.gold * goldCells.length) * bet;
    bonus = { silverCells, goldCells, awardUnits };
  }
  const totalUnits = baseUnits + (bonus?.awardUnits ?? 0);
  return { grid, clusters, chargeCells, baseUnits, bonus, stakeUnits, totalUnits, netUnits: totalUnits - stakeUnits };
}

export type Result = ReturnType<typeof resolveSpin>;
