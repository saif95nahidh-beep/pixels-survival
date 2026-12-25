// The small pictures family life needs: a cradle with a baby, and a grave.
import { createPixelCanvas } from './palette.js';
import { SKIN_TONES } from './survivor.js';

const rgb = (c) => `rgb(${c.join(',')})`;
const LINE = '#261814';

function paint(rows, colors) {
  const w = rows[0].length;
  const img = createPixelCanvas(w, rows.length, (c) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (!colors[ch]) return;
    c.fillStyle = colors[ch];
    c.fillRect(x, y, 1, 1);
  })));
  return { img, sx: 0, sy: 0, w, h: rows.length, foot: 3 };
}

const CRADLE = [
  '......########..............',
  '....##hhhhhhhh##............',
  '...#hhhhhhhhhhhh#...........',
  '..#hhssssssssssh#######.....',
  '..#hsssssssssssswwwwwww###..',
  '..#ssseesssseesswwWwwwwwww#.',
  '..#ssseesssseeswwwWWwwwwwww#',
  '..#sspsssssspsswwwwwWWwwwww#',
  '.##sssssmmsssswwwwwwwwWWwww#',
  '#bb#sssssssss#wwbwwwwwwwww##',
  '#bBb##sssss##wwwbbwwwwwwbbb#',
  '#BbBbb#####bbBbbBbbBbbBbBbB#',
  '#bBbBbbBbbBbbBbbBbbBbbBbBbb#',
  '.#BbBbbBbbBbbBbbBbbBbbBbBb#.',
  '.#dBdBdbBdbBdbBdbBdbBdBdBd#.',
  '..#ddBddBddBddBddBddBddBd#..',
  '...######################...',
];

const GRAVE = [
  '.......########.......',
  '.....##LLLLLLMM##.....',
  '....#LLLLLMMMMMMD#....',
  '...#LLLMMMMMMMMMDD#...',
  '...#LLMMMMMMMMMMDD#...',
  '...#LMMMMDDDMMMMDD#...',
  '...#LMMMDMMMDMMMDD#...',
  '...#LMMDMMDMMDMMDD#...',
  '...#LMMMDMDDMMMMDD#...',
  '...#LMMMMMMMMMMMDD#...',
  '...#LMMMMMMMMMMMDD#...',
  '...#MMMMMMMMMMMMDD#...',
  '.g.#MMMMMMMMMMMDDD#.g.',
  '#g##MMMMMMMMMMDDDD##g#',
  '#LMM#gMMDMMMMDDgD#LMM#',
  '#MMDD#gDDDDDDDgg#MMDD#',
  '.####.##########.####.',
];

/** Adds the pictures: cradle_<skin tone>, awake and asleep, and grave. */
export function addFamilyArt(art) {
  for (const { id, ramp } of SKIN_TONES) {
    const colors = {
      '#': LINE, h: rgb([106, 72, 44]), s: rgb(ramp[2]), p: rgb(ramp[3] ?? ramp[2]), e: LINE, m: rgb(ramp[0]),
      w: '#cbb48a', W: '#e6d6b0', b: '#a37f4c', B: '#8a673a', d: '#6b4d2a',
    };
    art[`cradle_${id}`] = [paint(CRADLE, colors), paint(CRADLE.map((row, y) => (y === 5 ? row.replace(/e/g, 's') : row)), colors)];
  }
  art.grave = [paint(GRAVE, { '#': LINE, L: '#b9bdc4', M: '#8d9299', D: '#666b74', g: '#5f8a3a' })];
}
