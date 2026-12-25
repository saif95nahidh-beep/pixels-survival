// Things that join up with their neighbours: walls, rails and water channels. They stand on a grid of their
// own, and how each one looks follows from what is beside it. No DOM, no canvas.

// family: what joins with what   w, h: the cell in px
const WALL = { family: 'wall', w: 48, h: 32 };
export const JOINED = {
  palisade: WALL,
  palisadegate: WALL,
  stonewall: WALL,
  fence: WALL,
  fencegate: WALL,
  rail: { family: 'rail', w: 48, h: 48 },
  channel: { family: 'channel', w: 48, h: 32 },
};
export const SIDES = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
export const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

/** The cell of a point: {i, j, x, y, key}, with x and y in its middle. */
export function cellOf(type, x, y, di = 0, dj = 0) {
  const { family, w, h } = JOINED[type];
  const i = Math.floor(x / w) + di;
  const j = Math.floor(y / h) + dj;
  return { i, j, x: (i + 0.5) * w, y: (j + 0.5) * h, key: `${family}${i},${j}` };
}

/** Which sides of o have a neighbour it joins, such as 'ew'. */
export function joinsOf(world, o) {
  return Object.entries(SIDES).filter(([, [di, dj]]) => world.cells.has(cellOf(o.type, o.x, o.y, di, dj).key)).map(([s]) => s).join('');
}

/** The pictures of a stretch of rail with these neighbours. */
export function railLook(joins) {
  if (joins.length >= 3) return ['ew', 'ns'];
  if (joins === 'es') return ['es'];
  if (joins === 'sw') return ['sw'];
  if (joins === 'ne') return ['ne'];
  if (joins === 'nw') return ['nw'];
  return [joins.includes('n') || joins.includes('s') ? 'ns' : 'ew'];
}
