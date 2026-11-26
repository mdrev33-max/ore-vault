import test from 'node:test';
import assert from 'node:assert/strict';
import { BET_SIZES, REELS, ROWS, UNITS_PER_CREDIT, resolveSpin, type Cell, type Grid, type Ore, type SymbolKind } from '../src/rules.ts';
import { samples } from '../src/samples.ts';
import { drawGrid, SYMBOL_WEIGHTS } from '../src/spins.ts';

const cellCount = REELS * ROWS;

test('replays both samples and pays only side-connected groups', () => {
  const [win, loss] = samples.map(({ grid }) => resolveSpin(grid));
  assert.deepEqual(win.clusters.map(({ ore, cells, awardUnits }) => [ore, cells.length, awardUnits]), [
    ['silver', 5, 11],
    ['diamond', 5, 20],
  ]);
  assert.equal(win.totalUnits, 31);
  assert.equal(win.netUnits, 21);
  assert.equal(loss.grid.flat().filter(cell => cell.kind === 'diamond').length, 5);
  assert.deepEqual(loss.clusters, []);
  assert.equal(loss.netUnits, -10);
  assert.deepEqual(win, resolveSpin(structuredClone(samples[0].grid)));
});

function boardWith(ore: Ore, occupancy: number): Grid {
  const fillers = (['silver', 'gold', 'diamond'] as const).filter(kind => kind !== ore);
  return Array.from({ length: ROWS }, (_, row) => Array.from({ length: REELS }, (_, column) => ({
    kind: occupancy & (1 << (row * REELS + column)) ? ore : fillers[(row + column) % fillers.length],
  })));
}
const maskOf = (...positions: number[]) => positions.reduce((mask, index) => mask | (1 << index), 0);

test('counts disconnected clusters separately and settles each large cluster once', () => {
  const separate = resolveSpin(boardWith('silver', maskOf(0, 1, 5, 6, 10, 3, 4, 8, 9, 13)));
  assert.deepEqual(separate.clusters.map(cluster => cluster.cells.length), [5, 5]);
  assert.equal(separate.totalUnits, 22);
  const diamond = resolveSpin(boardWith('diamond', maskOf(2, 3, 7, 11, 12, 13)));
  assert.equal(diamond.clusters.length, 1);
  assert.equal(diamond.totalUnits, 32);
  assert.equal(resolveSpin(drawGrid(() => 0.8)).totalUnits, 140);
});

test('settles the vault sample exactly and collects each shared neighbor once', () => {
  const grid = samples[2].grid;
  for (const bet of BET_SIZES) {
    const result = resolveSpin(grid, bet);
    assert.deepEqual(result.chargeCells, [3, 7, 9]);
    assert.ok(result.bonus);
    assert.deepEqual([...result.bonus.silverCells].sort((a, b) => a - b), [2, 6]);
    assert.deepEqual([...result.bonus.goldCells].sort((a, b) => a - b), [4, 8]);
    assert.equal(result.baseUnits, 11 * bet);
    assert.equal(result.bonus.awardUnits, 40 * bet);
    assert.equal(result.totalUnits, 51 * bet);
    assert.equal(result.netUnits, 41 * bet);
    assert.deepEqual(result, resolveSpin(structuredClone(grid), bet));
  }
});

test('three charges trigger once, with side contact only and without reel wrap', () => {
  const board: Cell[] = Array.from({ length: cellCount }, () => ({ kind: 'diamond' }));
  for (const index of [4, 7]) board[index] = { kind: 'charge' };
  board[5] = { kind: 'silver' };
  board[1] = { kind: 'silver' };
  board[9] = { kind: 'gold' };
  const toGrid = () => Array.from({ length: ROWS }, (_, row) => board.slice(row * REELS, (row + 1) * REELS));
  assert.equal(resolveSpin(toGrid()).bonus, null);
  board[13] = { kind: 'charge' };
  const three = resolveSpin(toGrid());
  assert.deepEqual(three.bonus, { silverCells: [], goldCells: [9], awardUnits: 20 });
  board[11] = { kind: 'charge' };
  assert.equal(resolveSpin(toGrid()).bonus?.awardUnits, 20);
  const onlyCharges = resolveSpin(drawGrid(() => 0.99));
  assert.equal(onlyCharges.chargeCells.length, cellCount);
  assert.deepEqual(onlyCharges.clusters, []);
  assert.equal(onlyCharges.totalUnits, 10);
});

test('rarer ores pay more for every qualifying cluster size', () => {
  const ores: Ore[] = ['silver', 'gold', 'diamond'];
  for (let size = 5; size <= cellCount; size++) {
    const awards = ores.map(ore => resolveSpin(boardWith(ore, (1 << size) - 1)).totalUnits);
    assert.ok(awards[0] < awards[1] && awards[1] < awards[2], 'cluster size ' + size);
  }
});

test('board edges cannot join across consecutive rows', () => {
  const grid = boardWith('gold', maskOf(2, 3, 4, 5, 6));
  assert.equal(resolveSpin(grid).totalUnits, 0);
});

test('the bet scales each award and the stake exactly', () => {
  for (const bet of BET_SIZES) {
    const win = resolveSpin(samples[0].grid, bet);
    const loss = resolveSpin(samples[1].grid, bet);
    assert.deepEqual(win.clusters.map(cluster => cluster.awardUnits), [11 * bet, 20 * bet]);
    assert.equal(win.stakeUnits, UNITS_PER_CREDIT * bet);
    assert.equal(win.totalUnits, 31 * bet);
    assert.equal(win.netUnits, 21 * bet);
    assert.equal(loss.totalUnits, 0);
    assert.equal(loss.netUnits, -UNITS_PER_CREDIT * bet);
  }
  assert.throws(() => resolveSpin(samples[0].grid, 0), RangeError);
  assert.throws(() => resolveSpin(samples[0].grid, 7), RangeError);
});

test('draws each cell once and uses the four configured weight intervals', () => {
  const rolls = [0, 0.36999, 0.37, 0.72999, 0.73, 0.95999, 0.96, 0.99999, 0.1, 0.5, 0.8, 0.99, 0.1, 0.5, 0.8];
  const expected: SymbolKind[] = ['silver', 'silver', 'gold', 'gold', 'diamond', 'diamond', 'charge', 'charge',
    'silver', 'gold', 'diamond', 'charge', 'silver', 'gold', 'diamond'];
  let draws = 0;
  const grid = drawGrid(() => rolls[draws++]);
  assert.deepEqual(grid.map(row => row.length), [5, 5, 5]);
  assert.equal(draws, 15);
  assert.deepEqual(grid.flat().map(cell => cell.kind), expected);
});

// Independent component finder: merge touching pairs, then count the members of each set.
function groupSizes(mask: number) {
  const members = Array.from({ length: cellCount }, (_, index) => index).filter(index => mask & (1 << index));
  const parent = Array.from({ length: cellCount }, (_, index) => index);
  const find = (index: number): number => parent[index] === index ? index : find(parent[index]);
  for (const a of members) {
    for (const b of members) {
      const gap = Math.abs(Math.floor(a / REELS) - Math.floor(b / REELS)) + Math.abs(a % REELS - b % REELS);
      if (b > a && gap === 1) parent[find(b)] = find(a);
    }
  }
  const sizes = new Map<number, number>();
  for (const index of members) {
    const root = find(index);
    sizes.set(root, (sizes.get(root) ?? 0) + 1);
  }
  return { occupied: members.length, sizes: [...sizes.values()].filter(size => size >= 5).sort((a, b) => a - b) };
}

test('all 32,768 occupancy patterns match the independent scorer and theoretical return', () => {
  const payouts = { silver: [1.1, 0.1], gold: [1.4, 0.4], diamond: [2, 1.2] } as const;
  const weightedAwards = (Object.keys(payouts) as Ore[]).map(ore => ({
    p: SYMBOL_WEIGHTS[ore] / 100,
    pay: (size: number) => payouts[ore][0] + (size - 5) * payouts[ore][1],
  }));
  let baseAverage = 0;
  let bonusAverage = 0;
  let triggerFrequency = 0;
  const chargeChance = SYMBOL_WEIGHTS.charge / 100;
  const valueOfAnUnchargedCell = (0.5 * SYMBOL_WEIGHTS.silver + SYMBOL_WEIGHTS.gold) / (100 - SYMBOL_WEIGHTS.charge);
  for (let mask = 0; mask < 1 << cellCount; mask++) {
    const { occupied, sizes } = groupSizes(mask);
    const actual = resolveSpin(boardWith('silver', mask)).clusters.map(cluster => cluster.cells.length).sort((a, b) => a - b);
    assert.deepEqual(actual, sizes, 'occupancy pattern ' + mask);
    for (const { p, pay } of weightedAwards) {
      const award = sizes.reduce((sum, size) => sum + pay(size), 0);
      baseAverage += p ** occupied * (1 - p) ** (cellCount - occupied) * award;
    }
    if (occupied >= 3) {
      let border = 0;
      for (let cell = 0; cell < cellCount; cell++) {
        if (mask & (1 << cell)) continue;
        for (let mark = 0; mark < cellCount; mark++) {
          if (!(mask & (1 << mark))) continue;
          const distance = Math.abs(Math.floor(cell / REELS) - Math.floor(mark / REELS)) + Math.abs(cell % REELS - mark % REELS);
          if (distance !== 1) continue;
          border++;
          break;
        }
      }
      const probability = chargeChance ** occupied * (1 - chargeChance) ** (cellCount - occupied);
      triggerFrequency += probability;
      bonusAverage += probability * (1 + border * valueOfAnUnchargedCell);
    }
  }
  assert.ok(Math.abs(baseAverage + bonusAverage - 0.9495724498995624) < 1e-10);
  assert.ok(Math.abs(triggerFrequency - 0.0202918030638779) < 1e-10);
});
