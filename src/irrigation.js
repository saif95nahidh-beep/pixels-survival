// Water for the fields: channels carry it from a river, a well or a fountain, from piece to
// piece, to the plots beside them. No DOM, no canvas.
import { SIDES, cellOf, joinsOf } from './grid.js';

export const WATERS = 320; // px around a well or fountain
const BESIDE = 118; // px from a channel with water in it
const SOURCE = 86; // px from a well to the first piece

const isWell = (o) => o.type === 'well' || o.type === 'fountain';

/**
 * The channels that have water in them, as a Set. Looked up again when something is built.
 * A pool from pits.js runs into them as well; springs: leave those out, or pits and canals would fill each other.
 */
export function wetChannels(world, springs = false) {
  const slot = springs ? 'springs' : 'channels';
  const memo = world[slot];
  const dug = springs ? 0 : world.pits?.changes ?? 0;
  if (memo?.changes === world.changes && memo.list === world.placed && memo.dug === dug) return memo.wet;
  const wells = world.placed.filter(isWell);
  const pool = (o) => !springs && !!world.pits?.tiles.size && Object.values(SIDES).some(([i, j]) => world.pits.wetAt(o.x + i * 48, o.y + j * 32));
  const wet = new Set();
  const queue = world.placed.filter((o) => o.type === 'channel' && (pool(o) || wells.some((w) => Math.hypot(w.x - o.x, w.y - o.y) < SOURCE)
    || [[-46, 0], [46, 0], [0, -34], [0, 34], [-24, 0], [24, 0], [0, 14], [0, -14]].some(([a, b]) => world.gen.isWater(o.x + a, o.y + b))));
  for (const o of queue) wet.add(o);
  while (queue.length) {
    const o = queue.pop();
    for (const [di, dj] of Object.values(SIDES)) {
      const next = world.cells.get(cellOf('channel', o.x, o.y, di, dj).key);
      if (!next || wet.has(next)) continue;
      wet.add(next);
      queue.push(next);
    }
  }
  world[slot] = { changes: world.changes, list: world.placed, dug, wet, looks: new Map() };
  return wet;
}

/** Which sides of a piece are open: towards its neighbours, and towards the river. */
export function channelLook(world, o) {
  wetChannels(world);
  const { looks } = world.channels;
  let look = looks.get(o);
  if (look === undefined) {
    const joins = joinsOf(world, o);
    look = Object.entries(SIDES).filter(([s, [di, dj]]) => joins.includes(s) || world.pits?.at(o.x + di * 48, o.y + dj * 32) || world.gen.isWater(o.x + di * 40, o.y + dj * 28)).map(([s]) => s).join('');
    looks.set(o, look);
  }
  return look;
}

const known = new WeakMap(); // field -> {changes, list, wet}

/** Does water reach this field? Looked up again when something was built. */
export function watered(world, o) {
  const memo = known.get(o);
  const dug = world.pits?.changes ?? 0;
  if (memo && world.changes !== undefined && memo.changes === world.changes && memo.list === world.placed && memo.dug === dug) return memo.wet;
  const wet = reaches(world, o);
  known.set(o, { changes: world.changes, list: world.placed, dug, wet });
  return wet;
}

function reaches(world, { x, y }) {
  if (world.placed.some((w) => isWell(w) && Math.hypot(w.x - x, w.y - y) < WATERS)) return true;
  if (world.pits?.poolNear(x, y, BESIDE)) return true;
  if (!world.gen || !world.placed.some((o) => o.type === 'channel')) return false;
  for (const o of wetChannels(world)) if (Math.hypot((o.x - x) * 0.85, (o.y - y) * 1.2) < BESIDE) return true;
  return false;
}
