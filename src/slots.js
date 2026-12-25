// The places on the device where games are kept, and what can be told of each without loading it.
// No DOM and nothing heavy, so the title screen can show them before the game itself is there.

export const SLOTS = 4;
export const VERSION = 1; // of a saved game
const FIRST = 'pixels-survival-save'; // where the only game was kept before there were slots: that is slot 1 now

/** The key of a slot in the storage. */
export const keyOf = (slot) => (slot === 1 ? FIRST : `${FIRST}-${slot}`);
export const ALL = Array.from({ length: SLOTS }, (_, i) => i + 1);

const read = (slot) => {
  try { return localStorage.getItem(keyOf(slot)); } catch { return null; }
};
const last = new Map(); // slot -> [text, what was found in it]

/** What a saved game says about itself. Everything that older saves do not know has a plain answer. */
export function describe(s) {
  const whole = s && typeof s === 'object' && 'seed' in s && Number.isFinite(s.clock?.day) && Number.isFinite(s.player?.x) && Array.isArray(s.placed) && Array.isArray(s.slots);
  if (!whole) return { damaged: true };
  if (s.version !== VERSION) return { damaged: true, newer: s.version > VERSION };
  const members = Array.isArray(s.people?.people) ? s.people.people.filter((p) => p?.member).length : 0;
  return {
    name: typeof s.character?.name === 'string' ? s.character.name : '',
    character: s.character?.look ? s.character : null,
    day: s.clock.day, hour: Number.isFinite(s.clock.hour) ? s.clock.hour : 8,
    era: Number.isInteger(s.era) ? s.era : 0,
    generation: s.people?.generation ?? 1,
    people: Math.max(1, members),
    at: Number.isFinite(s.at) ? s.at : 0, // 0: saved before the time was written down
    difficulty: s.difficulty ?? 'normal',
    seed: `${s.seed}`,
    feats: Array.isArray(s.records?.feats) ? s.records.feats : [],
    past: Array.isArray(s.people?.gone) ? s.people.gone.length : 0,
    longest: s.records?.longest?.days ?? 0,
  };
}

/** null for an empty slot, {damaged} for one that cannot be read, else describe(). */
export function peek(slot) {
  const text = read(slot);
  if (!text) return null;
  const known = last.get(slot);
  if (known?.[0] === text) return known[1];
  let info;
  try { info = describe(JSON.parse(text)); } catch { info = { damaged: true }; }
  last.set(slot, [text, info]);
  return info;
}

export const list = () => ALL.map((slot) => ({ slot, info: peek(slot) }));

/** The game played last, or null. bad: slots that turned out not to load. */
export function latest(bad = new Set()) {
  return list().filter(({ slot, info }) => info && !info.damaged && !bad.has(slot)).sort((a, b) => b.info.at - a.info.at)[0] ?? null;
}

/** The first empty slot, or null when all of them are taken. */
export const firstFree = () => ALL.find((slot) => !read(slot)) ?? null;

export function wipe(slot) {
  last.delete(slot);
  try { localStorage.removeItem(keyOf(slot)); } catch { /* there was nothing to remove */ }
}
