// Keeps one game on the device, and packs it into a file to take along. Storage can be missing or
// full; the game runs without it. No DOM, so all of it runs in Node.
import { hydrate } from './buildings.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { VERSION, keyOf } from './slots.js';

const FORMAT = 'pixels-survival'; // written into every exported file
const LONGEST = 12e6; // characters of a file that are read at most

/** Everything worth keeping, as plain data. */
function pack({ difficulty, world, player, clock, inventory, survival, crafting, villagers, progress, herd, map, minimap, raids, places, records, quests, trader }) {
  return {
    version: VERSION,
    at: Date.now(), // when it was saved; missing in saves from before there were slots, like the difficulty
    difficulty,
    seed: world.gen.seedText,
    gen: world.gen.version, // the land this world was made with; missing in older saves
    removed: [...world.removed],
    placed: world.placed,
    soil: world.soil,
    pits: world.pits, // missing in saves from before there were shovels
    regrow: [...world.regrow],
    nextId: world.nextId,
    player: { x: player.x, y: player.y, health: player.health, warmth: player.warmth, hunger: player.hunger, stamina: player.stamina, sick: player.sick, thirst: player.thirst },
    marks: [...world.marks],
    era: crafting.era,
    plans: [...crafting.plans],
    raids,
    records,
    places,
    quests,
    trader, // missing in saves from before traders walked the land, like the loyalty of pets
    people: villagers.people,
    progress,
    herd,
    seen: [...map.seen],
    minimap,
    torchLeft: survival.torchLeft,
    character: player.character, // null until the character screen is finished; missing in Phase 1 saves
    clock: { day: clock.day, hour: clock.hour },
    slots: inventory.slots,
    selected: inventory.selected,
  };
}

/** Is there a game that can be kept? Not on the title screen, and not before a new survivor is ready. */
const inPlay = (game) => !game.onTitle && !(game.creator?.isOpen && game.creator.mode !== 'next' && game.creator.mode !== 'edit');

/** Writes the game to its slot on the device. False when the storage is missing or full. */
export function saveGame(game) {
  if (!inPlay(game)) return false;
  try {
    localStorage.setItem(keyOf(game.slot ?? 1), JSON.stringify(pack(game)));
    return true;
  } catch {
    return false; // play on without saving
  }
}

/** The game in a slot, or null. Whatever an older game does not know yet gets its default here or in Game.restore(). */
export function loadGame(slot = 1) {
  try {
    const text = localStorage.getItem(keyOf(slot));
    const { save } = readSave(text);
    if (save) return save;
    const s = JSON.parse(text); // an odd one: it may still do
    return s?.version === VERSION ? s : null;
  } catch {
    return null;
  }
}

// --- Files ------------------------------------------------------------------------------------

/** The text of a file with the whole game in it. */
export const exportGame = (game, now = new Date()) => JSON.stringify({ format: FORMAT, exported: now.toISOString(), save: pack(game) });

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const known = (list, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(list, id);
const numbers = (o, ...keys) => isObject(o) && keys.every((k) => Number.isFinite(o[k]));
const pairs = (v) => v === undefined || (Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2));
const maybe = (v, test) => v === undefined || v === null || test(v);
const stack = (s) => (isObject(s) && known(ITEMS, s.item) && Number.isInteger(s.n) && s.n > 0 ? s : null);

/** Reads the text of an exported file. Returns {save} or {error}: a sentence for the player. */
export function readSave(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'There is nothing in it.' };
  if (text.length > LONGEST) return { error: 'This file is too big to be a saved game.' };
  let s;
  try {
    s = JSON.parse(text);
  } catch {
    return { error: 'This is not a saved game, or a part of it is missing.' };
  }
  if (s?.format === FORMAT) s = s.save;
  if (!isObject(s) || !('seed' in s) || !('version' in s)) return { error: 'This is not a game of Pixels Survival.' };
  if (s.version !== VERSION) return { error: 'This game was saved by a newer version. Update the game first.' };
  const whole = (typeof s.seed === 'string' || Number.isFinite(s.seed))
    && numbers(s.player, 'x', 'y', 'health', 'hunger', 'warmth', 'stamina') && numbers(s.clock, 'day', 'hour') && Number.isFinite(s.nextId)
    && Array.isArray(s.removed) && Array.isArray(s.placed) && s.placed.every((o) => numbers(o, 'x', 'y') && typeof o.type === 'string')
    && Array.isArray(s.slots) && pairs(s.marks) && pairs(s.regrow)
    && maybe(s.era, Number.isInteger) && maybe(s.plans, Array.isArray) && maybe(s.seen, Array.isArray) && maybe(s.soil, Array.isArray) && maybe(s.pits, Array.isArray)
    && maybe(s.character, (c) => typeof c.name === 'string' && isObject(c.look))
    && ['people', 'progress', 'places', 'records', 'quests', 'minimap', 'herd', 'trader'].every((k) => maybe(s[k], (v) => typeof v === 'object'));
  if (!whole) return { error: 'This saved game is damaged, so it was left alone.' };
  s.placed = s.placed.filter((o) => known(OBJECTS, o.type));
  for (const o of s.placed) if (o.slots) o.slots = Array.isArray(o.slots) ? o.slots.map(stack) : [];
  s.placed.forEach(hydrate);
  s.slots = s.slots.map(stack);
  if (!(s.selected >= 0 && s.selected < 10)) s.selected = 0;
  return { save: s };
}
