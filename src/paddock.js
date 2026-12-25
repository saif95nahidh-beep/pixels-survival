// Land closed in by fences: from a gate the ground is walked tile by tile until fences, walls, water
// or cliffs stop it on every side. What is closed in this way is a home for animals. No DOM, no canvas.
import { SIDES, cellOf } from './grid.js';

const W = 48;
const H = 32;
const MOST = 260; // tiles: more than that is open country
const LEAST = 4;
const EACH = 3; // tiles an animal needs
const known = new WeakMap();

/** {tiles: Map of 'i,j' -> {x, y}, room, x, y} of the ground a gate closes, or null when it stands open somewhere. */
export function paddockOf(world, gate) {
  const memo = known.get(gate);
  if (memo && memo.changes === world.changes && memo.list === world.placed) return memo.paddock;
  const paddock = find(world, gate);
  known.set(gate, { changes: world.changes, list: world.placed, paddock });
  return paddock;
}

function find(world, gate) {
  const { i, j } = cellOf(gate.type, gate.x, gate.y);
  const found = Object.values(SIDES).map(([a, b]) => flood(world, i + a, j + b)).filter(Boolean);
  return found.sort((a, b) => a.tiles.size - b.tiles.size)[0] ?? null;
}

function flood(world, i0, j0) {
  const { cells } = world;
  const free = (i, j) => {
    if (cells.has(`wall${i},${j}`)) return false;
    const [x, y] = [(i + 0.5) * W, (j + 0.5) * H];
    return !world.gen.isWater(x, y) && !world.isCliff(x, y);
  };
  if (!free(i0, j0)) return null;
  const tiles = new Map();
  const queue = [[i0, j0]];
  tiles.set(`${i0},${j0}`, null);
  while (queue.length) {
    const [i, j] = queue.pop();
    tiles.set(`${i},${j}`, { x: (i + 0.5) * W, y: (j + 0.5) * H });
    if (tiles.size > MOST) return null;
    for (const [a, b] of Object.values(SIDES)) {
      const key = `${i + a},${j + b}`;
      if (tiles.has(key) || !free(i + a, j + b)) continue;
      tiles.set(key, null);
      queue.push([i + a, j + b]);
    }
  }
  if (tiles.size < LEAST) return null;
  const all = [...tiles.values()];
  const mean = (k) => all.reduce((sum, t) => sum + t[k], 0) / all.length;
  return { tiles, room: Math.min(18, Math.max(2, Math.floor(tiles.size / EACH))), x: mean('x'), y: mean('y') };
}

export const inPaddock = (p, x, y) => p.tiles.has(`${Math.floor(x / W)},${Math.floor(y / H)}`);

/** A place to walk to. */
export function spotIn(p, rng) {
  const all = p.spots ??= [...p.tiles.values()];
  const t = all[Math.floor(rng() * all.length)];
  return { x: t.x + (rng() - 0.5) * 24, y: t.y + (rng() - 0.5) * 12 };
}
