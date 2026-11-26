import { BET_SIZES, UNITS_PER_CREDIT, resolveSpin } from './src/rules.ts';
import { drawGrid } from './src/spins.ts';

const count = Number(process.argv[2] ?? 100_000);
const bet = Number(process.argv[3] ?? BET_SIZES[0]);
if (!Number.isSafeInteger(count) || count < 1) {
  console.error('Pass a positive integer spin count.');
  process.exit(1);
}
if (!BET_SIZES.some(size => size === bet)) {
  console.error('Bet must be one of ' + BET_SIZES.join(', ') + ' credits.');
  process.exit(1);
}

let paidUnits = 0;
let hits = 0;
let bonuses = 0;
for (let spin = 0; spin < count; spin++) {
  const { totalUnits, bonus } = resolveSpin(drawGrid(), bet);
  paidUnits += totalUnits;
  if (totalUnits > 0) hits++;
  if (bonus) bonuses++;
}
const average = paidUnits / (count * UNITS_PER_CREDIT);
console.log('Spins: ' + count);
console.log('Bet: ' + bet + ' credits');
console.log('Average payout: ' + average.toFixed(6) + ' credits');
console.log('RTP: ' + (100 * average / bet).toFixed(4) + '%');
console.log('Hit rate: ' + (100 * hits / count).toFixed(4) + '%');
console.log('Vault bonus frequency: ' + (100 * bonuses / count).toFixed(4) + '%');
