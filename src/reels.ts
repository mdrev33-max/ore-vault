import { MIN_CHARGES, REELS, type Grid } from './rules.ts';

const FIRST_STOP = 648;
const STOP_GAP = 63;
// Both speeds follow the same reel path. The rate converts elapsed milliseconds to path units.
const REEL_PATH = FIRST_STOP + (REELS - 1) * STOP_GAP;
const NORMAL_RATE = REEL_PATH / 1800;
const QUICK_RATE = REEL_PATH / 250;
// Give the first highlighted reel half a second to settle, even when it is the last one.
const ANTICIPATION_RATE = 0.09;
const RAMP_DURATION = 36;

type Interval = {
  starts: number;
  ends: number;
  progressAtStart: number;
  stopped: number;
  charges: number;
  anticipating: boolean;
  ramp: number;
  from: number;
  to: number;
};

export function createReelMotion(grid: Grid, quick: boolean) {
  const intervals: Interval[] = [];
  let elapsed = 0;
  let charges = 0;
  const spinRate = quick ? QUICK_RATE : NORMAL_RATE;
  let previousRate = spinRate;

  for (let column = 0; column < REELS; column++) {
    // The interval can depend only on charges revealed at the previous stops.
    const anticipating = !quick && charges === MIN_CHARGES - 1;
    const rate = anticipating ? ANTICIPATION_RATE : spinRate;
    const distance = column === 0 ? FIRST_STOP : STOP_GAP;
    const ramp = rate === previousRate ? 0 : RAMP_DURATION;
    const rampDistance = ramp * (previousRate + rate) / 2;
    const duration = ramp + (distance - rampDistance) / rate;
    intervals.push({
      starts: elapsed,
      ends: elapsed + duration,
      progressAtStart: column === 0 ? 0 : FIRST_STOP + (column - 1) * STOP_GAP,
      stopped: column,
      charges,
      anticipating,
      ramp,
      from: previousRate,
      to: rate,
    });
    elapsed += duration;
    previousRate = rate;
    for (const row of grid) {
      if (row[column].kind === 'charge') charges++;
    }
  }

  function at(time: number) {
    const interval = intervals.find(segment => time < segment.ends);
    if (!interval) return { progress: 1, stopped: REELS, charges, anticipating: false };
    const age = Math.max(0, time - interval.starts);
    const inRamp = Math.min(age, interval.ramp);
    const rampDistance = interval.ramp === 0 ? 0 :
      interval.from * inRamp + (interval.to - interval.from) * inRamp ** 2 / (2 * interval.ramp);
    const distance = rampDistance + (age - inRamp) * interval.to;
    return {
      progress: (interval.progressAtStart + distance) / REEL_PATH,
      stopped: interval.stopped,
      charges: interval.charges,
      anticipating: interval.anticipating,
    };
  }

  return { at };
}
