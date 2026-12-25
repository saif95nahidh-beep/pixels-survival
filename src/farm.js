// The crops, and how they grow. A place where one grows is a farm plot (a building) or a tile of
// tilled soil, see soil.js; both keep {crop, grown 0..1, wet 0..1, fed 0..1}. No DOM, no canvas.
import { watered } from './irrigation.js';
import { DAY_SECONDS } from './config.js';

/**
 *   seconds  from seed to ripe, on dry ground in fair weather
 *   seeds    what can be sown, the best first     gives  from a farm plot    tile  from one tile
 *   year     how fast it grows in spring, summer, autumn and winter
 *   dry      how fast it grows without water      cold, heat  how much a cold or a hot land holds it back
 *   again    where it goes on from after a harvest, for what need not be sown anew
 */
export const CROPS = {
  wheat: { name: 'wheat', seconds: 300, seeds: ['seeds'], gives: [['wheat', 5], ['seeds', 2]], tile: [['wheat', 2], ['seeds', 1]], year: [1, 1.2, 0.9, 0.35], dry: 1, cold: 0.6, heat: 0.4 },
  carrot: { name: 'carrots', seconds: 200, seeds: ['carrotseed', 'seeds'], gives: [['carrot', 4], ['carrotseed', 1]], tile: [['carrot', 2], ['carrotseed', 1]], year: [1.2, 1, 1, 0.45], dry: 1, cold: 0.4, heat: 0.6 },
  cabbage: { name: 'cabbages', seconds: 280, seeds: ['cabbageseed'], gives: [['cabbage', 4], ['cabbageseed', 2]], tile: [['cabbage', 1], ['cabbageseed', 1]], year: [1.1, 0.8, 1.3, 0.8], dry: 0.55, cold: 0.2, heat: 0.8 },
  pumpkin: { name: 'pumpkins', seconds: 420, seeds: ['pumpkinseed'], gives: [['pumpkin', 4], ['pumpkinseed', 2]], tile: [['pumpkin', 1], ['pumpkinseed', 1]], year: [0.8, 1.3, 1.2, 0.05], dry: 0.5, cold: 0.9, heat: 0.3 },
  flax: { name: 'flax', seconds: 260, seeds: ['flaxseed'], gives: [['flax', 5], ['flaxseed', 2]], tile: [['flax', 2], ['flaxseed', 1]], year: [1.2, 1.2, 0.7, 0.1], dry: 0.8, cold: 0.6, heat: 0.6 },
  berry: { name: 'berries', seconds: 380, seeds: ['berryseed'], gives: [['redberry', 9]], tile: [['redberry', 3]], year: [1, 1.2, 0.8, 0], dry: 0.7, cold: 0.5, heat: 0.7, again: 0.5 },
};
export const SEEDS = Object.fromEntries(Object.entries(CROPS).reverse().flatMap(([id, c]) => c.seeds.map((s) => [s, id])));
const SEASON = ['spring', 'summer', 'autumn', 'winter'];

export const FEED = 0.5; // compost that one harvest uses up
const MOIST = 0.12; // wetter than this counts as watered
const DRIES = 0.8; // days until soaked ground is dry again
const MOST = 40; // seconds moved on at once, so that water and growth keep pace

/** Seasons in which a crop does well, for the player to read. */
export const bestIn = (crop) => {
  const { year } = CROPS[crop];
  return SEASON.filter((_, i) => year[i] >= 1).join(' and ');
};

const climates = new WeakMap(); // o -> {hot, cold}: the land does not move
function climateAt(world, o) {
  let c = climates.get(o);
  if (!c) climates.set(o, c = world.gen?.climate?.(o.x, o.y) ?? { hot: 0, cold: 0 });
  return c;
}

export const isWet = (o) => (o.wet ?? 0) > MOIST;

/** How much faster than by itself a crop grows now. env: {rain, season 0..3, known(research)} */
export function growth(world, o, { rain = 0, season, known } = {}, crop = CROPS[o.crop] ?? CROPS.wheat) {
  const { hot, cold } = climateAt(world, o);
  const year = season === undefined ? 1 - 0.65 * (world.frost ?? 0) : crop.year[season];
  const land = Math.max(0.05, 1 - cold * crop.cold - hot * crop.heat);
  const water = isWet(o) || rain > 0.3 || watered(world, o) ? 1.5 : crop.dry;
  return year * land * water * (o.fed > 0 ? 1.35 : 1) * (known?.('rotation') ? 1.5 : 1);
}

/** Everything crops grow on. */
export const bedsOf = (world) => [...world.placed.filter((o) => o.type === 'farmplot'), ...(world.soil?.tiles.values() ?? [])];

/** Rain, wells and channels wet the ground, sun and heat dry it. */
function soak(world, o, days, { rain = 0, season } = {}) {
  if (watered(world, o)) o.wet = 1;
  else if (rain > 0.15) o.wet = Math.min(1, (o.wet ?? 0) + days * rain * 14);
  else if (o.wet) o.wet = Math.max(0, o.wet - (days / DRIES) * (1 + climateAt(world, o).hot + (season === 1 ? 0.4 : 0)));
}

export function growPlots(world, seconds, env) {
  const beds = bedsOf(world);
  for (let left = seconds; left > 0; left -= MOST) {
    const now = Math.min(MOST, left);
    for (const o of beds) {
      soak(world, o, now / DAY_SECONDS, env);
      if (o.crop && o.grown < 1) o.grown = Math.min(1, o.grown + (now / CROPS[o.crop].seconds) * growth(world, o, env));
    }
  }
}

export const ripe = (o) => !!o.crop && o.grown >= 1;

/** Which of its four pictures a crop shows. */
export const stageOf = (grown) => (grown >= 1 ? 3 : grown >= 0.55 ? 2 : grown >= 0.2 ? 1 : 0);

export function sow(o, crop) {
  Object.assign(o, { crop, grown: 0 });
}

/** Empties a ripe plot: [[item, n], ...]. more: extra from tools and knowledge, for a whole plot. */
export function harvest(o, more = 0, rng = Math.random) {
  const c = CROPS[o.crop];
  const tile = !o.type;
  const extra = (tile ? (rng() < more * 0.2 ? 1 : 0) : more) + (o.fed > 0 ? (tile ? 1 : 2) : 0);
  if (o.fed) o.fed = Math.max(0, o.fed - FEED);
  Object.assign(o, c.again ? { grown: c.again } : { crop: null, grown: 0, last: o.crop });
  return (tile ? c.tile : c.gives).map(([item, n], i) => [item, n + (i ? 0 : extra)]);
}

/** The seed a crop can be sown from, out of what count(item) finds, or null. */
export const seedFor = (crop, count) => CROPS[crop].seeds.find((s) => count(s) > 0) ?? null;

const ROUND = 5; // tiles a farmer gets done in one round of work

/**
 * One round of a farmer's work at home: harvests what is ripe and sows again, or sows what is bare,
 * or waters what is dry. Returns what is brought in, or null if there was nothing to do.
 */
export function tend(world, home, stock, reach, more = 0) {
  const beds = bedsOf(world).filter((o) => Math.hypot(o.x - home.x, o.y - home.y) < reach);
  const plots = beds.filter((o) => o.type);
  const tiles = beds.filter((o) => !o.type);
  const [plot] = plots.filter(ripe);
  const done = plot ? [plot] : tiles.filter(ripe).slice(0, ROUND);
  const sum = {};
  for (const o of done) for (const [item, n] of harvest(o, more)) sum[item] = (sum[item] ?? 0) + n;
  let sown = 0;
  const bare = done.length ? done.filter((o) => !o.crop) : plots.some((o) => !o.crop) ? plots.filter((o) => !o.crop).slice(0, 1) : tiles.filter((o) => !o.crop).slice(0, ROUND);
  for (const o of bare) {
    const count = (item) => (sum[item] ?? 0) + stock.count(item);
    // The same again where there is seed for it, or else whichever there is least of.
    const [crop] = Object.keys(CROPS).filter((c) => seedFor(c, count)).sort((a, b) => (b === o.last) - (a === o.last) || stock.count(CROPS[a].gives[0][0]) - stock.count(CROPS[b].gives[0][0]));
    if (!crop) break;
    const seed = seedFor(crop, count);
    if (sum[seed] > 0) sum[seed]--;
    else stock.take(seed, 1);
    sow(o, crop);
    sown++;
  }
  const dry = done.length || sown ? [] : tiles.filter((o) => o.crop && o.grown < 1 && !isWet(o)).slice(0, ROUND + 3);
  for (const o of dry) o.wet = 1;
  if (!done.length && !sown && !dry.length) return null;
  return Object.entries(sum).filter(([, n]) => n > 0);
}

/** The tile or plot a farmer goes to next: what is ripe, then bare, then dry. */
export function nextBed(beds, rng = Math.random) {
  const rank = (o) => (ripe(o) ? 0 : !o.crop ? 1 : !isWet(o) ? 2 : 3);
  return beds.map((o) => [rank(o) + rng() * 0.9, o]).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
}
