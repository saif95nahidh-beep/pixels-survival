// Where a building may stand, and what putting it there changes. No DOM, no canvas.
import { JOINED, cellOf } from './grid.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';

const RING = [[0, 0], [1, 0], [-1, 0], [0, 0.55], [0, -0.55], [0.7, 0.4], [-0.7, 0.4], [0.7, -0.4], [-0.7, -0.4]];
const STEP = { front: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
const LONGEST = 460; // px a bridge can span
export const NO_SITE = {
  shore: 'It needs flat ground right beside the river',
  river: 'Stand at the bank of deep water to launch it',
  track: 'Place it on rail track',
  cross: 'Stand at the bank and face the river',
};

const free = (world, x, y, r) => RING.every(([a, b]) => !world.isBlocked(x + a * r, y + b * r) && !world.gen.isWater(x + a * r, y + b * r));

/** Is there room for something flat, such as a field, between what stands around? */
function open(world, x, y, rx, ry) {
  let ok = true;
  world.eachObject(x - rx, y - ry, x + rx, y + ry, (o, picked) => {
    if (!picked && !o.lift && (OBJECTS[o.type].solid || OBJECTS[o.type].own)) ok = false;
  });
  return ok && [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].every(([a, b]) => !world.isCliff(x + a * rx, y + b * ry) && !world.gen.isWater(x + a * rx, y + b * ry));
}

const FAR = 215; // px a building can be put down from the player, and as much more as it is wide

/** What it covers: [px to each side, px up and down, is it a rectangle?]. site: for a bridge, how long it is. */
export function footprint(type, site = {}) {
  if (type === 'bridge') return site.along === 'y' ? [38, (site.length ?? 96) / 2, true] : [(site.length ?? 96) / 2, 34, true];
  if (JOINED[type]) return [JOINED[type].w / 2, JOINED[type].h / 2, true];
  if (type === 'farmplot') return [66, 34, true];
  if (type === 'pen') return [96, 62, true];
  const r = OBJECTS[type].solid;
  return r ? [r, r * 0.55, false] : [46, 18, true];
}

/** Why nothing can stand here, in a few words. */
function whyNot(world, x, y, rx, ry) {
  const spots = RING.map(([a, b]) => [x + a * rx, y + b * ry]);
  if (spots.some(([a, b]) => world.gen.isWater(a, b))) return 'Not in the water';
  if (spots.some(([a, b]) => world.isCliff(a, b))) return 'The ground is too steep here';
  let near = null;
  let best = Infinity;
  world.eachObject(x - rx - 90, y - ry - 60, x + rx + 90, y + ry + 60, (o, picked) => {
    const def = OBJECTS[o.type];
    const d = Math.hypot(o.x - x, (o.y - y) * 1.6) - def.solid;
    if (!picked && !o.lift && (def.solid || def.own) && d < best) [near, best] = [def.tall && def.use === 'gather' ? 'A tree' : ITEMS[o.type]?.name ?? 'Something', d];
  });
  return near ? `${near} is in the way` : 'No room for that here';
}

/**
 * Could it stand here? {x, y, ok, why, ...what is kept with it}. spot: where the player points,
 * or null for just ahead. bodies: everyone who must not end up inside.
 */
export function checkSite(world, player, type, spot = null, bodies = []) {
  const { solid: r, site } = OBJECTS[type];
  const no = (p, why) => ({ x: Math.round(p.x), y: Math.round(p.y), ok: false, why });
  if (site && site !== 'grid') {
    const p = siteFor(world, player, type);
    return p ? { ...p, ok: true, why: '' } : no(player.ahead(70), NO_SITE[site]);
  }
  const [rx, ry, square] = footprint(type);
  let p = spot ?? (site ? gridSite(world, player, type) ?? player.ahead(46) : aheadOf(player, type));
  if (site) {
    const c = cellOf(type, p.x, p.y);
    p = { x: c.x, y: c.y };
    if (world.cells.has(c.key)) return no(p, 'There is one already');
  }
  const on = (b, more = 0) => (square ? Math.abs(b.x - p.x) < rx + more && Math.abs(b.y - p.y) < ry + more * 0.6 : ((b.x - p.x) / (rx + 11 + more)) ** 2 + ((b.y - p.y) / (ry + 6 + more * 0.6)) ** 2 < 1);
  if (Math.hypot(p.x - player.x, p.y - player.y) > FAR + rx) return no(p, 'Too far away. Walk closer');
  if (r && on(player)) return no(p, 'You stand in the way');
  if (r && bodies.some((b) => b !== player && on(b))) return no(p, 'Someone stands there');
  if (world.soil?.sownIn(p.x, p.y, rx, ry)) return no(p, 'Crops grow here');
  if (type !== 'bridge' && world.pits?.within(p.x, p.y, square ? rx - 8 : rx * 0.8, square ? ry - 6 : ry * 0.8)) return no(p, 'There is a pit here. Fill it in first');
  const flat = !site && world.placed.find((o) => !OBJECTS[o.type].solid && OBJECTS[o.type].own && o.type !== 'bridge' && Math.abs(o.x - p.x) < rx + footprint(o.type)[0] - 6 && Math.abs(o.y - p.y) < ry + footprint(o.type)[1] - 6);
  if (flat) return no(p, `${ITEMS[flat.type].name} is in the way`);
  const fits = site ? !world.isWater(p.x, p.y) && !world.isCliff(p.x, p.y) && !solidIn(world, p.x, p.y, type)
    : square ? open(world, p.x, p.y, rx, ry) : free(world, p.x, p.y, r);
  return fits ? { x: Math.round(p.x), y: Math.round(p.y), ok: true, why: '' } : no(p, whyNot(world, p.x, p.y, rx, ry));
}

/** The point a building that stands freely goes to when nobody points anywhere. */
function aheadOf(player, type) {
  if (type !== 'farmplot' && type !== 'pen') return player.ahead(38 + OBJECTS[type].solid);
  const [rx, ry] = footprint(type);
  return player.ahead(player.facing === 'left' || player.facing === 'right' ? rx + 26 : (ry + 34) / 0.8);
}

/** A spot in front of the player for this object: {x, y, ...what is kept with it}, or null. */
export function siteFor(world, player, type) {
  const { solid: r, site } = OBJECTS[type];
  const ways = {
    grid: () => gridSite(world, player, type),
    shore: () => shoreSite(world, player, r),
    river: () => nearby(player, 150, (x, y) => [[-46, 0], [46, 0], [0, -10], [0, 10], [0, 0]].every(([a, b]) => world.gen.isWater(x + a, y + b)) && world.gen.riverDistance(x, y) < -34),
    track: () => trackSite(world, player),
    cross: () => crossing(world, player),
  };
  if (site) return ways[site]();
  if (type === 'farmplot' || type === 'pen') {
    const [rx, ry] = footprint(type);
    const p = aheadOf(player, type);
    return open(world, p.x, p.y, rx, ry) ? p : null;
  }
  const p = aheadOf(player, type);
  return free(world, p.x, p.y, r) ? p : null;
}

function nearby({ x, y }, most, test) {
  for (let d = 30; d <= most; d += 15) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const p = { x: Math.round(x + Math.cos(a) * d), y: Math.round(y + Math.sin(a) * d) };
      if (test(p.x, p.y)) return p;
    }
  }
  return null;
}

function gridSite(world, player, type) {
  const [di, dj] = STEP[player.facing];
  const near = player.ahead(JOINED[type].family === 'wall' ? 46 : 30);
  for (let k = 0; k < 2; k++) {
    const c = cellOf(type, near.x, near.y, di * k, dj * k);
    const r = OBJECTS[type].solid;
    // Not on top of the player's own feet.
    if (r && ((c.x - player.x) / (r + 12)) ** 2 + ((c.y - player.y) / (r * 0.55 + 7)) ** 2 < 1.1) continue;
    if (world.cells.has(c.key) || world.isCliff(c.x, c.y)) continue;
    const wet = world.isWater(c.x, c.y);
    if (wet || solidIn(world, c.x, c.y, type)) return null;
    return { x: c.x, y: c.y };
  }
  return null;
}

function solidIn(world, x, y, type) {
  let hit = false;
  world.eachObject(x - 80, y - 50, x + 80, y + 50, (o, picked) => {
    const { solid } = OBJECTS[o.type];
    if (picked || o.lift || !solid || JOINED[o.type]?.family === JOINED[type].family) return;
    if (Math.abs(o.x - x) < solid * 0.8 + 20 && Math.abs(o.y - y) < solid * 0.45 + 12) hit = true;
  });
  return hit;
}

function shoreSite(world, player, r) {
  let side = 0;
  const p = nearby(player, 170, (x, y) => {
    if (Math.hypot(x - player.x, y - player.y) < r + 24 || !free(world, x, y, r * 0.8)) return false;
    side = [1, -1].find((s) => world.gen.isWater(x + s * 74, y) && world.gen.isWater(x + s * 92, y + 6)) ?? 0;
    return side;
  });
  return p && { ...p, side };
}

function trackSite(world, player) {
  let best = null;
  for (const [key, o] of world.cells) {
    if (!key.startsWith('rail')) continue;
    const d = Math.hypot(o.x - player.x, o.y - player.y);
    if (d < 110 && d < (best?.d ?? Infinity) && !world.placed.some((v) => v.type === 'locomotive' && v.x === o.x && v.y === o.y)) best = { x: o.x, y: o.y, d };
  }
  return best && { x: best.x, y: best.y };
}

/** From the bank the player stands on to the other one. */
function crossing(world, player) {
  const [dx, dy] = STEP[player.facing];
  const wet = (d) => world.gen.isWater(player.x + dx * d, player.y + dy * d);
  let from = 0;
  while (from <= 90 && !wet(from)) from += 6;
  if (from > 90) return null;
  let to = from;
  let dry = 0;
  for (let d = from; d < from + LONGEST && dry < 24; d += 6) {
    if (wet(d)) {
      to = d;
      dry = 0;
    } else dry += 6;
  }
  if (dry < 24) return null;
  while (wet(from) && from > -120) from -= 6; // in case the player stands in the water already
  const length = Math.ceil((to - from + 44) / 48) * 48;
  const mid = (from + to) / 2;
  const site = { x: Math.round(player.x + dx * mid), y: Math.round(player.y + dy * mid), along: dx ? 'x' : 'y', length };
  const end = length / 2 + 14;
  for (const s of [-1, 1]) if (world.isCliff(site.x + (dx ? s * end : 0), site.y + (dy ? s * end : 0))) return null;
  return site;
}

/** Puts it there. Reeds, grass and small plants make way. */
export function putUp(world, type, { x, y, ok, why, ...more }) {
  const o = Object.assign(world.place(type, x, y), more);
  const def = OBJECTS[type];
  const [rx, ry] = type === 'bridge' ? (o.along === 'x' ? [o.length / 2, 34] : [40, o.length / 2])
    : { farmplot: [66, 36], pen: [92, 56], rail: [24, 24], channel: [26, 18] }[type] ?? [def.solid, def.solid * 0.55];
  world.soil?.clear(x, y, rx, ry);
  const gone = [];
  world.eachObject(x - rx, y - ry, x + rx, y + ry, (p, picked) => {
    if (picked || p.lift || world.placed.includes(p)) return;
    if (['tallgrass', 'fern', 'flower', 'reeds', 'steppingstone', 'bush', 'stump', 'nest', 'burrow'].includes(p.type)) gone.push(p);
  });
  for (const p of gone) world.remove(p);
  return o;
}
