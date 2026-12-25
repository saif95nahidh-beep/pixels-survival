// Health, warmth, hunger, stamina and illness, as plain numbers. No DOM, no canvas.
import { DAY_SECONDS } from './config.js';

const worse = (rate, hard) => (rate < 0 ? rate * hard : rate);
const clamp = (v, hi = 100) => Math.max(0, Math.min(hi, v));

export const STAMINA = { run: 9, rest: 11, walk: 5, tiredUntil: 25, sickCap: 60 };
export const ILLNESS = { chance: 0.45, seconds: 90 }; // raw meat

export const FRESH = { health: 100, warmth: 80, hunger: 85, stamina: 100, sick: 0, tired: false, thirst: 100 };
export const THIRST = { lasts: 170, drink: 34, mild: 3 }; // seconds a full bar lasts in the desert sun; gained per second at water, and in mild lands

/**
 * Warmth gained or lost per second.
 * night and rain run 0..1; heat is what reaches the player from a fire; chill is the
 * share of the cold that gets through clothes and trait. cold and hot are the climate, 0..1.
 */
export function warmthRate({ night = 0, rain = 0, cave = false, wading = false, torch = false, heat = 0, chill = 1, cold = 0, hot = 0 }) {
  if (heat > 0) return heat;
  let rate = 0;
  if (cave) rate -= 0.3;
  else {
    rate -= 0.38 * night + 0.5 * rain;
    rate -= 0.75 * cold + 0.3 * hot * night;
    if (night < 0.3 && rain < 0.1) rate += 0.8 * (1 - cold) + 0.4 * hot;
  }
  if (wading) rate -= 1.2;
  if (torch) rate += 0.25;
  return rate < 0 ? rate * chill : rate;
}

/** Thirst gained or lost per second: only the desert dries one out. water: there is some within reach. */
export function thirstRate({ hot = 0, night = 0, water = false, running = false, shade = false }) {
  if (water) return THIRST.drink;
  if (hot < 0.25) return THIRST.mild;
  return -(100 / THIRST.lasts) * hot * (1 - 0.75 * night) * (running ? 1.6 : 1) * (shade ? 0.4 : 1);
}

/** How fast hunger, thirst and cold wear a survivor down, and how much they hurt. */
export const DIFFICULTY = { gentle: 0.6, normal: 1, harsh: 1.4 };

/** Moves the four vitals forward by dt seconds. `body` is changed in place. */
export function stepVitals(body, dt, { running = false, moving = false, working = false, hard = 1, ...surroundings }) {
  const sick = body.sick > 0;
  body.sick = Math.max(0, body.sick - dt);
  body.hunger = clamp(body.hunger - (100 / (DAY_SECONDS * 1.1)) * (sick ? 2 : 1) * (1 + 0.4 * (surroundings.cold ?? 0)) * hard * dt);
  body.thirst = clamp((body.thirst ?? 100) + worse(thirstRate({ ...surroundings, running }), hard) * dt);
  const dry = body.thirst === 0;
  body.warmth = clamp(body.warmth + worse(warmthRate(surroundings), hard) * dt);

  let stamina = 0;
  if (running) stamina = -STAMINA.run;
  else if (!working) stamina = (moving ? STAMINA.walk : STAMINA.rest) * (sick || body.hunger === 0 || body.warmth === 0 || dry ? 0.5 : 1);
  body.stamina = clamp(body.stamina + stamina * dt, sick ? STAMINA.sickCap : 100);
  if (body.stamina === 0) body.tired = true;
  else if (body.stamina >= STAMINA.tiredUntil) body.tired = false;

  let health = 0;
  if (body.hunger === 0) health -= 0.7;
  if (body.warmth === 0) health -= 1;
  if (dry) health -= 0.9;
  if (sick) health -= 0.3;
  else if (body.hunger > 40 && body.warmth > 40 && body.thirst > 20) health += 0.4;
  body.health = clamp(body.health + worse(health, hard) * dt);
}

/** Eats one item. Returns true if it made the eater ill. */
export function eat(body, item, rng = Math.random) {
  body.hunger = clamp(body.hunger + (item.food ?? 0));
  body.thirst = clamp((body.thirst ?? 100) + (item.water ?? item.drink ?? 0));
  if (item.warm) body.warmth = clamp((body.warmth ?? 0) + item.warm);
  if (!item.risky || rng() >= ILLNESS.chance) return false;
  body.sick = ILLNESS.seconds;
  return true;
}
