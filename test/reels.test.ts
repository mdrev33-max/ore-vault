import assert from 'node:assert/strict';
import test from 'node:test';
import { createReelMotion } from '../src/reels.ts';
import { REELS, ROWS, type Grid } from '../src/rules.ts';

function gridWithCharges(...indexes: number[]): Grid {
  return Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: REELS }, (_, column) => ({
      kind: indexes.includes(row * REELS + column) ? 'charge' : 'gold',
    })),
  );
}

test('normal and quick spins settle left to right near their usual durations', () => {
  const normal = createReelMotion(gridWithCharges(2, 4), false);
  assert.deepEqual([1295, 1296, 1422, 1548, 1674, 1800].map(time => normal.at(time).stopped), [0, 1, 2, 3, 4, 5]);
  assert.equal(normal.at(1800).anticipating, false);

  const quick = createReelMotion(gridWithCharges(0, 5, 1), true);
  assert.deepEqual([179, 181, 199, 216, 234, 251].map(time => quick.at(time).stopped), [0, 1, 2, 3, 4, 5]);
  assert.equal(quick.at(181).charges, 2);
  assert.equal(quick.at(181).anticipating, false);
});

test('normal reels keep moving at their slower pace from the start through mid-spin', () => {
  const grid = gridWithCharges();
  const normal = createReelMotion(grid, false);
  const quick = createReelMotion(grid, true);
  for (const time of [60, 125, 220, 480, 900]) {
    assert.equal(normal.at(time).progress, time / 1800);
    assert.ok(normal.at(time).progress < quick.at(time).progress);
  }
});

test('matching stopped reels have the same moving timeline regardless of the next outcome', () => {
  const miss = createReelMotion(gridWithCharges(0, 5), false);
  const bonus = createReelMotion(gridWithCharges(0, 5, 1), false);
  assert.equal(miss.at(1295).anticipating, false);
  assert.equal(miss.at(1296).anticipating, true);
  for (const time of [960, 1296, 1332, 1600, 1913]) assert.deepEqual(miss.at(time), bonus.at(time));
  assert.ok(miss.at(1913).progress > miss.at(1332).progress);

  assert.equal(bonus.at(1914).charges, 3);
  assert.equal(bonus.at(1914).anticipating, false);
  assert.equal(miss.at(1914).anticipating, true);
  assert.equal(bonus.at(2307).stopped, REELS);
  assert.equal(miss.at(2307).stopped, 2);
  assert.equal(miss.at(4014).stopped, REELS);
});

test('a speed transition preserves both position and velocity at the stopped reel boundary', () => {
  const motion = createReelMotion(gridWithCharges(0, 5, 1), false);
  const epsilon = 0.001;
  for (const boundary of [1296, 1914]) {
    const at = motion.at(boundary).progress;
    const before = (at - motion.at(boundary - epsilon).progress) / epsilon;
    const after = (motion.at(boundary + epsilon).progress - at) / epsilon;
    assert.ok(Math.abs(after - before) < 0.0000001);
    assert.ok(before > 0 && after > 0);
  }
});

test('three charges on a single stopped reel confirm the bonus without anticipation', () => {
  const motion = createReelMotion(gridWithCharges(0, 5, 10), false);
  assert.equal(motion.at(1296).charges, 3);
  assert.equal(motion.at(1297).anticipating, false);
  assert.equal(motion.at(1800).stopped, REELS);
});
