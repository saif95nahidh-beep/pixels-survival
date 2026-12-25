// The rules of fire: making it, feeding it, cooking on it, and what it gives off.
// A campfire is a placed object with {state, fuel, roast}. No DOM, no canvas.
export const FUEL = { firewood: 80, bark: 30, twig: 20, pinecone: 16, resin: 45, tallow: 60, plank: 45, fiber: 6, drygrass: 6 }; // seconds of burning
export const MAX_FUEL = 320;
export const HEARTH = { era: 1, needs: { stone: 8, clay: 4 }, fuel: 2, slots: 2, slow: 0.75 }; // stones and a spit round a fire: more wood, more meat, and rain does not reach it
export const RAIN_BURN = 0.8; // extra burning speed in full rain
const BLAZE_ABOVE = 150; // this much fuel burns high

export const STATES = {
  unlit: { name: 'Unlit', art: 'campfire_ring', light: 0, warmth: 0, heat: 0, fear: 0, cook: 0 },
  lit: { name: 'Lit', art: 'campfire', light: 270, warmth: 140, heat: 4, fear: 190, cook: 1 },
  blazing: { name: 'Blazing', art: 'campfire_big', light: 400, warmth: 210, heat: 7, fear: 290, cook: 1.7 },
  ash: { name: 'Burnt ash', art: 'campfire_ash', light: 0, warmth: 0, heat: 0, fear: 0, cook: 0 },
};

export const DRILL = { chance: 0.4, better: 0.15, kit: 0.2, best: 0.85, seconds: 2.6, stamina: 22, warmFor: 20 };
export const SPARK = { pyrite: 0.45, stone: 0.18, seconds: 0.7, stamina: 6, tinderLost: 0.35, flintLost: 0.08 };
export const ROAST = { slots: 3, done: 12, burnt: 45 };

export const newFire = (state = 'unlit', fuel = 60) => ({ state, fuel, roast: [] });
export const isBurning = (o) => o.state === 'lit' || o.state === 'blazing';
export const maxFuel = (o) => MAX_FUEL * (o.hearth ? HEARTH.fuel : 1);
export const roastPlaces = (o) => ROAST.slots * (o.hearth ? HEARTH.slots : 1);
export const fireStats = (o) => STATES[o.state] ?? STATES.unlit;

/** Chance that one go with the hand drill makes an ember. Each miss leaves the board hotter. */
export function drillChance(misses, rain = 0, kit = false) {
  return Math.min(DRILL.best, DRILL.chance + DRILL.better * misses + (kit ? DRILL.kit : 0)) * (1 - rain * 0.5);
}

export function sparkChance(striker, rain = 0) {
  return (SPARK[striker] ?? 0) * (1 - rain * 0.5);
}

/** Lights a fire that has fuel. */
export function light(o) {
  if (o.state !== 'unlit' || o.fuel <= 0) return false;
  o.state = 'lit';
  return true;
}

export function canFeed(o, item) {
  return o.state !== 'ash' && FUEL[item] > 0 && o.fuel + FUEL[item] * 0.5 <= maxFuel(o);
}

export function feed(o, item) {
  if (!canFeed(o, item)) return false;
  o.fuel = Math.min(maxFuel(o), o.fuel + FUEL[item]);
  return true;
}

export const SOAK = { lit: 22, blazing: 45 }; // seconds of a downpour until a fire without a roof goes out

/** Heavy rain or sand on a fire, for dt seconds. Returns 'hiss' half way, 'out' when it dies: the wet wood can be lit again. */
export function soak(o, dt, storm) {
  if (!isBurning(o) || o.hearth || !storm) {
    if (o.soaked) o.soaked = Math.max(0, o.soaked - dt * 2);
    return null;
  }
  const before = o.soaked ?? 0;
  o.soaked = before + dt / SOAK[o.state];
  if (o.soaked < 1) return before < 0.4 && o.soaked >= 0.4 ? 'hiss' : null;
  Object.assign(o, { state: 'unlit', fuel: Math.max(10, Math.round(o.fuel * 0.6)), soaked: 0 });
  return 'out';
}

/** Clears the ash, so the ring can be used again. */
export function rake(o) {
  if (o.state !== 'ash') return false;
  o.state = 'unlit';
  o.fuel = 0;
  return true;
}

/** Burns for dt seconds. Returns the new state if it changed. */
export function burn(o, dt, rain = 0) {
  if (!isBurning(o)) return null;
  const { cook } = fireStats(o);
  for (const r of o.roast) r.t += dt * cook;
  o.fuel = Math.max(0, o.fuel - dt * (o.hearth ? HEARTH.slow : 1 + rain * RAIN_BURN));
  const next = o.fuel === 0 ? 'ash' : o.fuel > BLAZE_ABOVE ? 'blazing' : 'lit';
  if (next === o.state) return null;
  o.state = next;
  return next;
}

export const roastItem = (r) => (r.t >= ROAST.burnt ? 'burntmeat' : r.t >= ROAST.done ? 'cookedmeat' : 'rawmeat');

/** Heat reaching a point: full inside half the warm circle, falling to half at its edge. */
export function heatAt(fires, x, y) {
  let best = 0;
  for (const o of fires) {
    const s = fireStats(o);
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < s.warmth) best = Math.max(best, s.heat * Math.min(1, 1.5 - d / s.warmth));
  }
  return best;
}
