import type { SymbolKind } from './rules.ts';

// One character is one brush pixel, with transparent spaces around each silhouette.
const art: Record<SymbolKind, { colors: string[]; rows: string[] }> = {
  silver: {
    colors: ['#475b70', '#657d92', '#8da4b5', '#a7bbc8', '#bfcfd8', '#dae5ea', '#f4f8f6'],
    rows: [
      '',
      '      777777',
      '    7755555566',
      '   775666555466',
      '  77566655555463',
      '  75666555555543',
      ' 7566655555554443',
      ' 7566555555544423',
      ' 7565555555444423',
      ' 7555555554444321',
      ' 7555555544443321',
      ' 7555555444433321',
      '  64555444433321',
      '  66454444333211',
      '   664444333211',
      '    3342222211',
      '      333111',
      '',
    ],
  },
  gold: {
    colors: ['#452a1c', '#71461b', '#a7681b', '#c98a22', '#ecae2a', '#ffd552', '#ffe68a', '#fff5bb'],
    rows: [
      '',
      '          775',
      '        876667',
      '      877666674',
      '    87765667443',
      '   766666744554',
      '   877774455532',
      '   55556355532',
      '   665553332 775',
      ' 8774332244876667',
      '766666744877666674',
      '877774487765667443',
      '555563766666744554',
      '665553877774455532',
      ' 4332255556355532',
      '      665553332',
      '       43322',
      '',
    ],
  },
  diamond: {
    colors: ['#1b3b55', '#2a5777', '#447fa3', '#68abc7', '#a1d8e8', '#d9f1f6'],
    rows: [
      '',
      '',
      '    6666655544',
      '   665555554443',
      '  66545555544432',
      ' 6654445555444321',
      '666554455554433221',
      '554444455544443211',
      ' 4444455555443221',
      '  434445555443221',
      '   4344555443221',
      '    33445543321',
      '     334543321',
      '      3344321',
      '       34321',
      '        431',
      '         3',
      '',
    ],
  },
  charge: {
    colors: ['#30383a', '#795d48', '#b99267', '#e1c39a', '#9da8a7', '#e6e5d8', '#39543d', '#bbd88d', '#c45145', '#ffdc70', '#e8a829'],
    rows: [
      '   AAAAAAAAABBB',
      '  A444244424444B',
      ' A43332333234332B',
      ' A43788888888872B',
      'A994787778787872B',
      'A994787888787872B',
      'A924787888777872B',
      ' A43787778887872B',
      ' A43788888888872B',
      ' A66666666665555B',
      ' A55521111111552B',
      ' A43321616161332B',
      ' A43321111111332B',
      ' A43321616161332B',
      ' A43321111111332B',
      ' A43321616161332B',
      ' B66651111111665B',
      ' B55555555555552B',
      ' B43332333233332B',
      '  B222B222B2222B',
      '   BBB BBB BBBB',
    ],
  },
};

export function drawSpecimen(kind: SymbolKind): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 22;
  canvas.height = 22;
  const ctx = canvas.getContext('2d')!;
  const { rows, colors } = art[kind];
  const top = Math.ceil((canvas.height - rows.length) / 2);
  rows.forEach((row, y) => [...row].forEach((value, x) => {
    if (value === ' ') return;
    ctx.fillStyle = colors[parseInt(value, 36) - 1];
    ctx.fillRect(2 + x, top + y, 1, 1);
  }));
  if (kind !== 'charge') return canvas;

  // Bake the angle once so the reels, canvas fallback, and paytable share the same icon.
  const tilted = document.createElement('canvas');
  tilted.width = tilted.height = canvas.width * 3;
  const face = tilted.getContext('2d')!;
  face.imageSmoothingEnabled = false;
  face.translate(tilted.width / 2, tilted.height / 2);
  face.rotate(Math.PI / 4);
  const fittedSide = tilted.width * 0.83;
  face.drawImage(canvas, -fittedSide / 2, -fittedSide / 2, fittedSide, fittedSide);
  return tilted;
}
