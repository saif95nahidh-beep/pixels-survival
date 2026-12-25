// Work that goes on without anyone standing there: meat on the drying rack, clay in the kiln,
// ore in the smelter. A building keeps it as jobs: [{id, left, of}], and saves it with itself.
// No DOM, no canvas.
import { speedOf } from './buildings.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { RECIPES } from './recipes.js';

export const PLACES = 3; // batches at one building
const PATIENCE = 14; // a batch takes this many times as long as doing it by hand
export const ROOF = 95; // px from the middle of a shelter that stay dry
const byId = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
const VERBS = { fire: 'Roasts', dryingrack: 'Dries', kiln: 'Bakes', smelter: 'Melts', blastfurnace: 'Melts', bakeoven: 'Bakes', brewvat: 'Brews', loom: 'Weaves', millstone: 'Grinds', windmill: 'Grinds', waterwheel: 'Grinds', tanningframe: 'Cures', forge: 'Glows' };

/** Is there a roof over this spot? */
export const covered = (world, x, y) => world.placed.some((o) => OBJECTS[o.type].rest && Math.hypot(o.x - x, o.y - y) < Math.max(ROOF, OBJECTS[o.type].solid + 40));

/** What can be left to get done at a building, in this age: goods and food, never tools. */
export function batchesAt(o, era) {
  const { station, also = [] } = OBJECTS[o.type];
  const does = [station, ...also];
  return RECIPES.filter((r) => does.includes(r.at) && r.era <= era && (r.cat === 'resources' || (r.cat === 'hunting' && ITEMS[r.makes].food)));
}

export const batchTime = (recipe) => Math.round(recipe.time * PATIENCE);
export const verbOf = (o) => VERBS[OBJECTS[o.type].station] ?? 'Works on';
export const readyAt = (o) => (o.jobs ?? []).filter((j) => j.left <= 0);

/** Why nothing goes on here now, or ''. rain: 0..1 at the building. */
export function haltOf(world, o, rain = 0) {
  if (o.type === 'plaza' && !(o.fuel > 0)) return 'Waits for wood on the fire';
  return o.type === 'dryingrack' && rain > 0.15 && !covered(world, o.x, o.y) ? 'Waits for the rain to stop. A shelter beside it keeps it dry' : '';
}

/** Lays in one batch. Returns false if there is no place for it. The caller takes the materials. */
export function layIn(o, recipe) {
  if ((o.jobs?.length ?? 0) >= PLACES) return false;
  (o.jobs ??= []).push({ id: recipe.id, left: batchTime(recipe), of: batchTime(recipe) });
  return true;
}

/** Takes one finished batch out: its recipe, or null. */
export function takeOut(o) {
  const i = (o.jobs ?? []).findIndex((j) => j.left <= 0);
  if (i < 0) return null;
  const [job] = o.jobs.splice(i, 1);
  if (!o.jobs.length) delete o.jobs;
  return byId[job.id];
}

/** Time goes by. Batches are done one after the other. Returns [{o, recipe}] of what got ready. */
export function workOn(world, seconds, rainAt = () => 0) {
  const done = [];
  for (const o of world.placed) {
    if (!o.jobs || haltOf(world, o, rainAt(o))) continue;
    let left = seconds * speedOf(o);
    for (const j of o.jobs) {
      if (j.left <= 0) continue;
      const spent = Math.min(left, j.left);
      j.left -= spent;
      left -= spent;
      if (j.left <= 0) done.push({ o, recipe: byId[j.id] });
      if (left <= 0) break;
    }
  }
  return done;
}

/** What to show over a building with jobs: {ready, share, item}. */
export function heldPicture(o) {
  const done = o.jobs.find((j) => j.left <= 0);
  const j = done ?? o.jobs[0];
  return { ready: !!done, share: 1 - j.left / j.of, item: byId[j.id].makes };
}

/** After loading: drops batches of recipes that no longer exist. */
export function mend(o) {
  if (!o.jobs) return;
  o.jobs = Array.isArray(o.jobs) ? o.jobs.filter((j) => byId[j?.id] && Number.isFinite(j.left)) : [];
  if (!o.jobs.length) delete o.jobs;
}
