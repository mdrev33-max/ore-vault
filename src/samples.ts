import type { Cell, Grid, SymbolKind } from './rules.ts';

const symbols: Record<string, SymbolKind> = { S: 'silver', A: 'gold', D: 'diamond', C: 'charge' };
function row(pattern: string): Cell[] {
  return pattern.split(' ').map(code => {
    const kind = symbols[code];
    if (!kind) throw new Error('Unknown fixture symbol: ' + code);
    return { kind };
  });
}

export const samples: { name: string; grid: Grid }[] = [
  { name: 'Two clusters', grid: [row('S S D A A'), row('S D D A S'), row('S S D D A')] },
  { name: 'Loss', grid: [row('S D A S A'), row('D A D A S'), row('A D S D A')] },
  { name: 'Vault blast', grid: [row('S S S C A'), row('S S C A C'), row('D A D A D')] },
];
