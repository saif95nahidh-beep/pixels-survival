// What marks a thing you can act on: a thin outline round its picture, and a badge that
// shows with what. Copies are made without reading pixels back, so any picture will do.
import { itemPicture } from './heldArt.js';
import { createPixelCanvas } from './palette.js';

const outlines = new WeakMap(); // frame -> {color: canvas}
const flashes = new WeakMap();
const mirrors = new WeakMap();

function copy(frame, more, fn) {
  return createPixelCanvas(frame.w + more * 2, frame.h + more * 2, (c) => {
    c.imageSmoothingEnabled = false;
    fn(c, (x, y) => c.drawImage(frame.img, frame.sx, frame.sy, frame.w, frame.h, x + more, y + more, frame.w, frame.h));
  });
}

/** A frame as large as the picture plus one px all round, with only its outer edge in it. */
export function outlineOf(frame, color) {
  let set = outlines.get(frame);
  if (!set) outlines.set(frame, set = {});
  return (set[color] ??= {
    img: copy(frame, 1, (c, stamp) => {
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) stamp(x, y);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = color;
      c.fillRect(0, 0, frame.w + 2, frame.h + 2);
      c.globalCompositeOperation = 'destination-out';
      stamp(0, 0);
    }),
    sx: 0, sy: 0, w: frame.w + 2, h: frame.h + 2, foot: frame.foot + 1, px: frame.px === undefined ? undefined : frame.px + 1,
  });
}

/** The same frame turned to the left, in a list of one as renderer.sprite() wants it. Made once. */
export function mirrorOf(frame) {
  let set = mirrors.get(frame);
  if (!set) {
    const img = createPixelCanvas(frame.w, frame.h, (c) => {
      c.imageSmoothingEnabled = false;
      c.setTransform(-1, 0, 0, 1, frame.w, 0);
      c.drawImage(frame.img, frame.sx, frame.sy, frame.w, frame.h, 0, 0, frame.w, frame.h);
    });
    mirrors.set(frame, set = [{ ...frame, img, sx: 0, sy: 0, px: frame.px === undefined ? undefined : frame.w - frame.px }]);
  }
  return set;
}

/** The same picture in one pale colour, laid over it for a moment when it is struck. */
export function flashOf(frame) {
  let f = flashes.get(frame);
  if (!f) {
    f = { ...frame, sx: 0, sy: 0, img: copy(frame, 0, (c, stamp) => {
      stamp(0, 0);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = '#fff3d0';
      c.fillRect(0, 0, frame.w, frame.h);
    }) };
    flashes.set(frame, f);
  }
  return f;
}

const COLORS = { '#': '#261814', s: '#e8b07c', S: '#c4834f', w: '#f6e7c4', g: '#8a673a' };
const PICTURES = {
  hand: [
    '...##.##....', '..#ss#ss##..', '..#ss#ss#s#.', '#.#ss#ss#s#.', 's##ss#ss#s#.', 'ss#sssssss#.',
    '#sssssssss#.', '.#ssssssss#.', '.#sssssssS#.', '..#sssssS#..', '...#SSSS#...', '....####....',
  ],
  talk: [
    '..########..', '.#wwwwwwww#.', '#wwwwwwwwww#', '#wgwwggwwgw#', '#wgwwggwwgw#', '#wwwwwwwwww#',
    '.#wwwwwwww#.', '..###ww###..', '....#w#.....', '....##......',
  ],
};
const drawn = {};
function picture(name) {
  return (drawn[name] ??= createPixelCanvas(12, PICTURES[name].length, (c) => PICTURES[name].forEach((row, y) => [...row].forEach((ch, x) => {
    if (!COLORS[ch]) return;
    c.fillStyle = COLORS[ch];
    c.fillRect(x, y, 1, 1);
  }))));
}

/** A small wooden badge with its point at (x, y). icon: 'hand', 'talk', or an item. missing: it is needed first. */
export function drawBadge(r, icon, x, y, missing = false) {
  [x, y] = [Math.round(x) - 11, Math.round(y) - 26];
  const [edge, wood, lit] = ['#21150d', '#dcc08c', missing ? '#a04a34' : '#8a5f35'];
  r.rect(x + 2, y, 18, 22, edge);
  r.rect(x, y + 2, 22, 18, edge);
  r.rect(x + 1, y + 1, 20, 20, edge);
  r.rect(x + 2, y + 2, 18, 18, lit);
  r.rect(x + 3, y + 3, 16, 16, wood);
  r.rect(x + 8, y + 22, 6, 1, edge);
  r.rect(x + 9, y + 23, 4, 1, edge);
  r.rect(x + 10, y + 24, 2, 1, edge);
  if (PICTURES[icon]) {
    const p = picture(icon);
    r.image(p, 0, 0, p.width, p.height, x + 5, y + 11 - (p.height >> 1));
  } else {
    const name = itemPicture(icon, r.art);
    const s = name && r.art[name][0];
    if (!s) return;
    const k = Math.min(1, 16 / Math.max(s.w, s.h));
    const [w, h] = [Math.round(s.w * k), Math.round(s.h * k)];
    if (missing) r.ctx.globalAlpha = 0.45;
    r.scaled(s, x + 11 - (w >> 1), y + 11 - (h >> 1), w, h);
    r.ctx.globalAlpha = 1;
  }
  if (missing) for (let i = 0; i < 12; i++) r.rect(x + 5 + i, y + 16 - i, 2, 1, '#c5321f');
}
