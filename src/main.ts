import { createBoard, specimenImages } from './board.ts';
import {
  BET_SIZES, CLUSTER_PAYOUTS, MIN_CHARGES, REELS, UNITS_PER_CREDIT, VAULT_PAYOUTS,
  resolveSpin, type Grid, type Result, type SymbolKind,
} from './rules.ts';
import { samples } from './samples.ts';
import { createReelMotion } from './reels.ts';
import { createSound } from './sound.ts';
import { SYMBOL_WEIGHTS, drawGrid } from './spins.ts';

const STARTING_BALANCE = 1_000 * UNITS_PER_CREDIT;
const MIN_STAKE = BET_SIZES[0] * UNITS_PER_CREDIT;
const el = (id: string) => document.getElementById(id)!;
const play = el('play') as HTMLButtonElement;
const quickButton = el('quick') as HTMLButtonElement;
const betSelect = el('bet') as HTMLSelectElement;
const inspectButton = el('inspect-open') as HTMLButtonElement;
const sampleDialog = el('samples') as HTMLDialogElement;
const tray = el('tray');
const status = el('status');
const credits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const formatUnits = (units: number) => credits.format(units / UNITS_PER_CREDIT);
const signed = (units: number) => (units > 0 ? '+' : '') + formatUnits(units);
const names: Record<SymbolKind, string> = {
  silver: 'Silver coin', gold: 'Gold stack', diamond: 'Diamond', charge: 'C4',
};
const lineNames = ['Top', 'Middle', 'Bottom'];

function describe(grid: Grid) {
  const labels = grid.map((row, i) => lineNames[i] + ' row: ' + row.map(cell => names[cell.kind]).join(', '));
  tray.setAttribute('aria-label', labels.join('. '));
}

function inspect(result: Result) {
  const rows = result.clusters.map(cluster =>
    '<tr><td>' + names[cluster.ore] + '</td><td>' + cluster.cells.length + '</td><td>' + formatUnits(cluster.awardUnits) + '</td></tr>');
  const breakdown = rows.length
    ? '<table><thead><tr><th>Symbol</th><th>Cluster size</th><th>Award</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>'
    : '<p>No paying clusters.</p>';
  let vaultBreakdown = '';
  if (result.bonus) {
    const { silverCells, goldCells, awardUnits } = result.bonus;
    const bet = result.stakeUnits / UNITS_PER_CREDIT;
    vaultBreakdown = '<h3>Vault blast</h3><p>Opening adds ' + formatUnits(VAULT_PAYOUTS.base * bet) +
      ' credits. ' + silverCells.length + ' silver and ' + goldCells.length + ' gold add ' +
      formatUnits(awardUnits - VAULT_PAYOUTS.base * bet) + ' more.</p><p>Vault award ' +
      formatUnits(awardUnits) + ' credits.</p>';
  }
  el('inspect').innerHTML = breakdown + vaultBreakdown + '<p>Bet ' + formatUnits(result.stakeUnits) + ' · Award ' +
    formatUnits(result.totalUnits) + ' · Net ' + signed(result.netUnits) + ' credits.</p>';
}

function animateRoll(draw: (elapsed: number) => boolean) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const start = performance.now();
    function frame(time: number) {
      try {
        if (draw(time - start)) resolve();
        else requestAnimationFrame(frame);
      } catch (error) {
        reject(error);
      }
    }
    requestAnimationFrame(frame);
  });
}

function pause(ms: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  return new Promise<void>(resolve => setTimeout(resolve, ms));
}

async function start() {
  const sound = createSound();
  const soundButton = el('sound');
  soundButton.addEventListener('click', () => {
    const enabled = soundButton.getAttribute('aria-pressed') === 'false';
    sound.setEnabled(enabled);
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.textContent = enabled ? 'Sound on' : 'Sound off';
  });

  const board = await createBoard(tray);
  let displayed = samples[1].grid;
  let balance = STARTING_BALANCE;
  let bet: number = BET_SIZES[0];
  let busy = false;
  let quick = false;
  quickButton.addEventListener('click', () => {
    quick = !quick;
    quickButton.setAttribute('aria-pressed', String(quick));
  });
  const samplesButton = document.querySelector<HTMLButtonElement>('[data-dialog="samples"]')!;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-dialog]')) {
    const dialog = el(button.dataset.dialog!) as HTMLDialogElement;
    button.addEventListener('click', () => dialog.showModal());
  }
  const symbols = (Object.keys(specimenImages) as SymbolKind[]).map(kind => ({ kind, icon: specimenImages[kind].toDataURL() }));
  for (const size of BET_SIZES) {
    betSelect.add(new Option(String(size), String(size)));
  }

  function showPaytable() {
    el('paytable-bet').textContent = 'Awards at a ' + bet + '-credit bet.';
    el('paytable').innerHTML = symbols.map(({ kind, icon }) => {
      const label = '<tr><td><span class="menu-symbol"><img src="' + icon + '" alt=""><span>' + names[kind] +
        '</span></span></td><td>' + SYMBOL_WEIGHTS[kind] + '%</td>';
      if (kind === 'charge') return label + '<td colspan="2">Vault trigger</td></tr>';
      const { base, step } = CLUSTER_PAYOUTS[kind];
      return label + '<td>' + formatUnits(base * bet) + '</td><td>+' + formatUnits(step * bet) + '</td></tr>';
    }).join('');
    el('vault-rules').textContent = MIN_CHARGES + ' or more C4s anywhere open the vault once and pay ' +
      formatUnits(VAULT_PAYOUTS.base * bet) + ' credits, plus ' +
      formatUnits(VAULT_PAYOUTS.silver * bet) + ' for each silver or ' +
      formatUnits(VAULT_PAYOUTS.gold * bet) + ' for each gold touching a C4 by a side. Each neighbor counts once.';
  }

  function betTooHigh() {
    return balance >= MIN_STAKE && balance < bet * UNITS_PER_CREDIT;
  }

  function updateControls() {
    el('balance').textContent = formatUnits(balance);
    play.disabled = busy || betTooHigh();
    play.textContent = busy ? 'Spinning…' : balance < MIN_STAKE ? 'Reset credits' : 'Spin';
    betSelect.disabled = busy;
    quickButton.disabled = busy;
  }

  function readyMessage() {
    if (betTooHigh()) return 'Choose a lower bet for this balance.';
    if (balance < MIN_STAKE) return 'Reset to add demo credits.';
    return 'Spin for ' + bet + (bet === 1 ? ' credit.' : ' credits.');
  }

  async function run(grid: Grid, sample?: string) {
    if (busy) return;
    const result = resolveSpin(grid, bet);
    const motion = createReelMotion(grid, quick);
    busy = true;
    document.body.classList.remove('vault-open');
    document.body.toggleAttribute('data-quick-spin', quick);
    if (!sample) balance -= result.stakeUnits;
    updateControls();
    inspectButton.disabled = true;
    samplesButton.disabled = true;
    el('scenario').textContent = sample ? 'Sample · ' + sample : 'Regular spin';
    el('total').textContent = '—';
    status.textContent = 'Spinning the reels…';
    tray.setAttribute('aria-busy', 'true');
    tray.setAttribute('aria-label', 'Reels spinning');
    sound.start();

    let stoppedReels = 0;
    let wasAnticipating = false;
    let wasConfirmed = false;
    try {
      board.show(displayed);
      board.markStopped(grid, 0, false, false);
      await animateRoll(elapsed => {
        const { progress, stopped, charges, anticipating } = motion.at(elapsed);
        board.roll(displayed, grid, progress, stopped);
        if (stopped > stoppedReels) {
          const confirmed = charges >= MIN_CHARGES;
          board.markStopped(grid, stopped, anticipating, confirmed);
          sound.stop();
          if (confirmed && !wasConfirmed) status.textContent = 'Vault bonus confirmed!';
          else if (anticipating && !wasAnticipating) status.textContent = charges + ' C4s · One more opens the vault';
          stoppedReels = stopped;
          wasAnticipating = anticipating;
          wasConfirmed = confirmed;
        }
        return stopped === REELS;
      });
    } catch (error) {
      console.error(error);
    }
    function paintResult(collected: readonly number[] = []) {
      try {
        board.show(grid, result.clusters, result.bonus ? result.chargeCells : [], collected);
      } catch (error) {
        console.error(error);
      }
    }
    paintResult();
    displayed = grid;
    if (stoppedReels < REELS) sound.stop();
    if (!sample) balance += result.baseUnits;
    if (result.bonus) {
      el('total').textContent = formatUnits(result.baseUnits);
      updateControls();
      play.textContent = 'Opening…';
      status.textContent = result.chargeCells.length + ' C4s · Vault opening…';
      await pause(quick ? 65 : 200);
      document.body.classList.add('vault-open');
      sound.blast();
      await pause(quick ? 360 : 700);
      paintResult([...result.bonus.silverCells, ...result.bonus.goldCells]);
      if (!sample) balance += result.bonus.awardUnits;
    }
    if (result.totalUnits > 0) sound.win();
    el('total').textContent = formatUnits(result.totalUnits);
    const count = result.clusters.length;
    const outcome = result.bonus ? 'Vault bonus +' + formatUnits(result.bonus.awardUnits) :
      count ? count + (count === 1 ? ' cluster' : ' clusters') : 'No paying clusters';
    status.textContent = betTooHigh() ? readyMessage() : outcome + ' · ' + signed(result.netUnits) + ' net';
    describe(grid);
    tray.removeAttribute('aria-busy');
    inspect(result);
    busy = false;
    updateControls();
    inspectButton.disabled = false;
    samplesButton.disabled = false;
  }

  for (const sample of samples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice';
    button.textContent = sample.name;
    button.addEventListener('click', () => {
      sampleDialog.close();
      void run(sample.grid, sample.name);
    });
    el('choices').append(button);
  }
  board.show(displayed);
  describe(displayed);
  updateControls();
  showPaytable();
  status.textContent = readyMessage();
  betSelect.addEventListener('change', () => {
    if (busy) return;
    bet = Number(betSelect.value);
    updateControls();
    showPaytable();
    status.textContent = readyMessage();
  });
  play.addEventListener('click', () => {
    if (busy || betTooHigh()) return;
    if (balance < MIN_STAKE) {
      balance = STARTING_BALANCE;
      updateControls();
      status.textContent = 'Balance reset to ' + formatUnits(STARTING_BALANCE) + ' credits.';
      return;
    }
    void run(drawGrid());
  });
}

start().catch(error => {
  status.textContent = 'The tray could not start. Try reloading in a current browser.';
  console.error(error);
});
