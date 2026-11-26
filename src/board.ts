import { Application, Sprite, Texture } from 'pixi.js';
import { REELS, ROWS, type Grid, type Result, type SymbolKind } from './rules.ts';
import { drawSpecimen } from './art.ts';

const CELL_W = 112, CELL_H = 112, ICON = 106;
const CHARGE_ICON = 160;
const WIDTH = REELS * CELL_W, HEIGHT = ROWS * CELL_H;
const ROLL_START = 0.05, ROLL_END = 0.05;
const ROLL_DISTANCE = 21;
type Piece = { kind: SymbolKind; x: number; y: number; size: number };
type Paint = (pieces: Piece[]) => void;

export const specimenImages = {
  silver: drawSpecimen('silver'), gold: drawSpecimen('gold'), diamond: drawSpecimen('diamond'),
  charge: drawSpecimen('charge'),
};

const kinds = Object.keys(specimenImages) as SymbolKind[];

function piece(kind: SymbolKind, row: number, column: number, size = ICON): Piece {
  return { kind, x: (column + 0.5) * CELL_W, y: (row + 0.5) * CELL_H, size };
}

function drawSettledReel(grid: Grid, column: number, pieces: Piece[], lifted: Set<number>) {
  for (let row = 0; row < ROWS; row++) {
    const kind = grid[row][column].kind;
    if (kind === 'charge') lifted.add(row * REELS + column);
    else pieces.push(piece(kind, row, column));
  }
}

function rollPosition(time: number) {
  const steadyDistance = 1 - (ROLL_START + ROLL_END) / 2;
  if (time < ROLL_START) return time ** 2 / (2 * ROLL_START * steadyDistance);
  if (time > 1 - ROLL_END) return 1 - (1 - time) ** 2 / (2 * ROLL_END * steadyDistance);
  return (time - ROLL_START / 2) / steadyDistance;
}

async function createPainter(host: HTMLElement): Promise<Paint> {
  try {
    const app = new Application();
    await app.init({ width: WIDTH, height: HEIGHT, backgroundAlpha: 0, autoStart: false,
      resolution: 2, antialias: false, preference: 'webgl', hello: false });
    app.canvas.setAttribute('aria-hidden', 'true');
    host.append(app.canvas);
    const textures = Object.fromEntries(Object.entries(specimenImages).map(([kind, image]) => {
      const texture = Texture.from(image);
      texture.source.scaleMode = 'nearest';
      return [kind, texture];
    }));
    const sprites = Array.from({ length: (ROWS + 1) * REELS }, () => {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      app.stage.addChild(sprite);
      return sprite;
    });
    host.dataset.renderer = 'pixi';
    return frame => {
      sprites.forEach((sprite, i) => {
        const state = frame[i];
        sprite.visible = state !== undefined;
        if (!state) return;
        sprite.texture = textures[state.kind];
        sprite.width = sprite.height = state.size;
        sprite.position.set(state.x, state.y);
      });
      app.render();
    };
  } catch {
    // A file opened on a machine with disabled WebGL still has an identical replay.
    host.querySelector('canvas')?.remove();
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * 2; canvas.height = HEIGHT * 2;
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);
    ctx.imageSmoothingEnabled = false;
    host.dataset.renderer = 'canvas';
    return frame => {
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      for (const p of frame) {
        ctx.drawImage(specimenImages[p.kind], p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    };
  }
}

export async function createBoard(host: HTMLElement) {
  const cells = Array.from({ length: ROWS * REELS }, (_, index) => {
    const cell = document.createElement('i');
    const row = Math.floor(index / REELS);
    const column = index % REELS;
    cell.style.setProperty('--shine-delay', 170 + column * 120 + row * 45 + 'ms');
    host.append(cell);
    return cell;
  });
  const paint = await createPainter(host);
  host.style.setProperty('--charge-size', CHARGE_ICON / CELL_W * 100 + '%');
  const chargeSource = specimenImages.charge.toDataURL();
  const foreground = cells.map(cell => {
    const img = document.createElement('img');
    img.className = 'charge-foreground';
    img.src = chargeSource;
    img.alt = '';
    img.hidden = true;
    cell.append(img);
    return img;
  });

  function renderFrame(pieces: Piece[], lifted: Set<number>) {
    paint(pieces);
    foreground.forEach((img, index) => {
      const hidden = !lifted.has(index);
      if (img.hidden !== hidden) img.hidden = hidden;
    });
  }

  function show(grid: Grid, clusters: Result['clusters'] = [], charges: readonly number[] = [], collected: readonly number[] = []) {
    host.removeAttribute('data-anticipating');
    cells.forEach((cell, index) => {
      delete cell.dataset.paid;
      delete cell.dataset.charge;
      delete cell.dataset.collected;
      delete cell.dataset.awaiting;
      delete cell.dataset.next;
      const symbol = grid[Math.floor(index / REELS)][index % REELS];
      cell.toggleAttribute('data-diamond', symbol.kind === 'diamond');
    });
    for (const cluster of clusters) {
      for (const index of cluster.cells) cells[index].dataset.paid = cluster.ore;
    }
    for (const index of charges) cells[index].dataset.charge = '';
    for (const index of collected) cells[index].dataset.collected = grid[Math.floor(index / REELS)][index % REELS].kind;
    const pieces: Piece[] = [];
    const lifted = new Set<number>();
    for (let column = 0; column < REELS; column++) drawSettledReel(grid, column, pieces, lifted);
    renderFrame(pieces, lifted);
  }

  function markStopped(grid: Grid, stopped: number, anticipating: boolean, confirmed: boolean) {
    host.toggleAttribute('data-anticipating', anticipating);
    host.toggleAttribute('data-bonus-confirmed', confirmed);
    cells.forEach((cell, index) => {
      const column = index % REELS;
      const kind = grid[Math.floor(index / REELS)][column].kind;
      cell.toggleAttribute('data-charge', column < stopped && kind === 'charge');
      cell.toggleAttribute('data-awaiting', anticipating && column >= stopped);
      cell.toggleAttribute('data-next', anticipating && column === stopped);
    });
  }

  function roll(from: Grid, to: Grid, progress: number, stopped: number) {
    const frame: Piece[] = [];
    const lifted = new Set<number>();
    for (let column = 0; column < REELS; column++) {
      const time = Math.max(0, Math.min(1, (progress - column * 0.07) / 0.72));
      if (column < stopped || time === 0) {
        drawSettledReel(column < stopped ? to : from, column, frame, lifted);
        continue;
      }
      const distance = ROLL_DISTANCE + column;
      const travel = distance * rollPosition(time);
      const steps = Math.floor(travel);
      const offset = travel - steps;
      // One extra row just above the tray rolls in as the current symbols move down.
      for (let row = -1; row < ROWS; row++) {
        const stripRow = row - steps;
        const filler = kinds[(-stripRow + column + kinds.length) % kinds.length];
        const incoming = to[stripRow + distance]?.[column];
        const outgoing = from[stripRow]?.[column];
        const kind = incoming?.kind ?? outgoing?.kind ?? filler;
        const lift = incoming ? Math.max(0, (time - 0.77) / 0.23) :
          outgoing ? Math.max(0, 1 - time / 0.12) : 0;
        const size = kind === 'charge' ? ICON + (CHARGE_ICON - ICON) * lift : ICON;
        frame.push(piece(kind, row + offset, column, size));
      }
    }
    renderFrame(frame, lifted);
  }

  return { show, roll, markStopped };
}
