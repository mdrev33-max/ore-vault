import { REELS, ROWS, type Grid, type SymbolKind } from './rules.ts';

export const SYMBOL_WEIGHTS = {
  silver: 37,
  gold: 36,
  diamond: 23,
  charge: 4,
} as const satisfies Record<SymbolKind, number>;

const weightedSymbols = Object.entries(SYMBOL_WEIGHTS) as [SymbolKind, number][];
const totalWeight = weightedSymbols.reduce((sum, [, weight]) => sum + weight, 0);

// Supply numbers in [0, 1), one draw per cell, in row-major order.
export function drawGrid(random: () => number = Math.random): Grid {
  return Array.from({ length: ROWS }, () => Array.from({ length: REELS }, () => {
    const value = random();
    if (!(value >= 0 && value < 1)) throw new RangeError('Expected a random number in [0, 1).');
    let pick = value * totalWeight;
    for (const [kind, weight] of weightedSymbols) {
      if (pick < weight) return { kind };
      pick -= weight;
    }
    return { kind: weightedSymbols[weightedSymbols.length - 1][0] };
  }));
}
