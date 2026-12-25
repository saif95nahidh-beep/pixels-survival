// Where things are kept: what each store holds, who may take from it, and how long food lasts in
// it. A stack is {item, n, age, used, water}: age 0..1 is how far food has gone off, used how
// worn a tool is, water how full a vessel is; all three may be missing. No DOM, no canvas.
import { ITEMS } from './items.js';

export const TABS = [
  { id: 'tools', name: 'Tools', icon: 'axe' },
  { id: 'weapons', name: 'Weapons', icon: 'flintspear' },
  { id: 'foods', name: 'Foods', icon: 'ui_berries' },
  { id: 'others', name: 'Others', icon: 'ui_ingots' },
];

export const CARRY = 120; // kg one carries with ease
const KG = {
  firewood: 0.8, plank: 0.6, stone: 0.8, clay: 0.6, sandstone: 0.9, copperore: 1, tinore: 1, ironore: 1, coal: 0.6, brick: 0.7, copper: 1, tin: 1, bronze: 1, ironingot: 1, steel: 1,
  flint: 0.3, pyrite: 0.4, bone: 0.3, pelt: 0.4, bark: 0.2, twig: 0.1, drygrass: 0.05, fiber: 0.05, feather: 0.01, coin: 0.01, bronzecoin: 0.01, silvercoin: 0.01, goldcoin: 0.02, arrow: 0.05, bolt: 0.05, shot: 0.02, seeds: 0.02, nails: 0.05, pumpkin: 1.5, bridge: 12, dynamite: 0.3,
};
/** What one of an item weighs, in kg. */
export function kgOf(id) {
  const i = ITEMS[id] ?? {};
  return KG[id] ?? (id.endsWith('seed') ? 0.02 : i.places ? 8 : tabOf(id) === 'weapons' ? 1.6 : tabOf(id) === 'tools' ? 1.2 : tabOf(id) === 'foods' ? 0.3 : 0.2);
}

/** What a list of stacks weighs. */
export function loadOf(slots) {
  let kg = 0;
  for (let i = 0; i < slots.length; i++) if (slots[i]) kg += kgOf(slots[i].item) * slots[i].n;
  return kg;
}

const CROP = new Set(['wheat', 'carrot', 'cabbage', 'pumpkin', 'flax', 'hay', 'drygrass', 'compost', 'manure', 'rot', 'seeds', 'carrotseed', 'cabbageseed', 'pumpkinseed', 'flaxseed', 'berryseed', 'flour']);
const TOOL = new Set(['handdrill', 'boneneedle', 'compass', 'map', 'spyglass', 'tablet', 'drone', 'whistle', 'petwhistle', 'dynamite']);
const tags = new Map();

const HANDY = new Set(['flintknife', 'castmold', 'unlitTorch', 'medkit', ...TOOL]); // tools, though something else could be said of them
const AMMO = new Set(['arrow', 'bolt', 'shot', 'quiver']);
const tabs = new Map();

/** The one tab of the bag an item lies under: the id of one of TABS. */
export function tabOf(id) {
  let tab = tabs.get(id);
  if (tab) return tab;
  const i = ITEMS[id] ?? {};
  if (HANDY.has(id) || i.tool || i.reaps || i.hoes || i.digs || i.holds || i.work || i.fishes || i.light) tab = 'tools';
  else if (AMMO.has(id) || i.throws?.damage > 1 || i.thrust || i.shoots || i.guard) tab = 'weapons';
  else if (i.food || i.heal || i.drink || i.fills) tab = 'foods';
  else tab = 'others';
  tabs.set(id, tab);
  return tab;
}

/** What a store goes by, as a Set. A carrot is a crop and food. */
export function tabsOf(id) {
  let set = tags.get(id);
  if (set) return set;
  const i = ITEMS[id] ?? {};
  set = new Set();
  if (i.tool || i.reaps || i.hoes || i.digs || i.holds || i.work || i.fishes || TOOL.has(id)) set.add('tools');
  if (CROP.has(id)) set.add('crops');
  if (i.food || i.heal || i.drink || i.fills) set.add('food');
  if (!i.tool && (i.places || i.throws?.damage > 1 || i.thrust || i.shoots || i.guard || i.light || AMMO.has(id) || id === 'unlitTorch')) set.add('gear');
  if (!set.size) set.add('materials');
  tags.set(id, set);
  return set;
}

/**
 *   keeps   how many times as long as in a bag food lasts    takes   the tabs it is made for; see tabsOf; missing: everything
 *   locked  the settlement leaves it alone until you say otherwise
 */
export const STORES = {
  basket: { keeps: 1.3 },
  pitcache: { keeps: 2.5, takes: ['food', 'crops'], why: 'The cool earth is for food and crops' },
  amphorarack: { keeps: 4, takes: ['food', 'crops'], why: 'The jars are for food and crops' },
  chest: { keeps: 1.3 },
  ironcrate: { keeps: 1, takes: ['tools', 'materials', 'gear'], locked: true, why: 'The crate is for tools, gear and materials' },
  granary: { keeps: 6, takes: ['food', 'crops'], why: 'The granary is for food and crops' },
  stonevault: { keeps: 5, locked: true },
  barn: { keeps: 3 },
  feedtrough: { keeps: 2, only: ['hay', 'drygrass', 'wheat', 'carrot', 'cabbage', 'pumpkin', 'apple', 'acorn', 'seeds', 'rot'], why: 'Only feed goes into a trough' },
};
const PLAIN = { keeps: 1 };
export const storeOf = (type) => STORES[type] ?? PLAIN;

/** Does this belong in there? */
export function accepts(type, item) {
  const { takes, only } = storeOf(type);
  return only ? only.includes(item) : !takes || takes.some((t) => tabsOf(item).has(t));
}

/** May the people of the settlement use it? */
export const shared = (o) => o.type !== 'feedtrough' && (o.shared ?? !storeOf(o.type).locked);

/** One line on what is special about a store. */
export function storeText(type, keeps = storeOf(type).keeps) {
  const { takes, only, locked } = storeOf(type);
  return [
    keeps > 1 && `food keeps ${keeps}x as long`, only ? 'only feed' : takes && `only ${takes.join(', ')}`, locked && 'locked to others',
  ].filter(Boolean).join(', ');
}

// --- Stacks -----------------------------------------------------------------------

/** k more of the same come onto stack s: ages mix, and the more worn tool stays on top. */
export function blend(s, k, { age = 0, used = 0, water = 0 } = {}) {
  const mixed = ((s.age ?? 0) * s.n + age * k) / (s.n + k);
  s.n += k;
  if (mixed > 0.0001) s.age = mixed;
  else delete s.age;
  if (used > (s.used ?? 0)) s.used = used;
  if (water > (s.water ?? 0)) s.water = water;
}

/** Moves everything that belongs there, and passes test(item), from one list into a store. Returns how many. */
export function moveAll(from, to, max, { type = null, test = () => true, first = 0 } = {}) {
  let moved = 0;
  for (let i = first; i < from.length; i++) {
    const s = from[i];
    if (!s || !test(s.item) || (type && !accepts(type, s.item))) continue;
    for (const t of to) {
      if (t?.item !== s.item || !s.n) continue;
      const k = Math.min(s.n, max - t.n);
      if (k <= 0) continue;
      blend(t, k, s);
      s.n -= k;
      moved += k;
    }
    const free = s.n ? to.indexOf(null) : -1;
    if (free >= 0) {
      to[free] = s;
      moved += s.n;
      from[i] = null;
    } else if (!s.n) from[i] = null;
  }
  return moved;
}

/** Joins and orders a list by tab, then by kind. */
export function tidy(list, max) {
  const order = Object.keys(ITEMS);
  const tab = (id) => TABS.findIndex((t) => t.id === tabOf(id));
  const rest = list.filter(Boolean).sort((a, b) => tab(a.item) - tab(b.item) || order.indexOf(a.item) - order.indexOf(b.item) || b.n - a.n);
  const out = [];
  for (const s of rest) {
    const last = out.at(-1);
    if (last?.item === s.item && last.n < max) {
      const k = Math.min(s.n, max - last.n);
      blend(last, k, s);
      s.n -= k;
    }
    if (s.n) out.push(s);
  }
  list.forEach((_, i) => { list[i] = out[i] ?? null; });
}

// --- Going off ---------------------------------------------------------------------

/** Days food lasts in a bag. What is not listed, dried, smoked, salted or milled, keeps for good. */
export const KEEPS = {
  rawmeat: 2, fish: 1.5, milk: 2.5, stew: 3, stewpot: 5, feast: 4, pie: 4, roastpig: 4, fruitskewer: 4, redberry: 4, blueberry: 4, cherry: 4, mushroom: 4, cookedmeat: 5, burntmeat: 6,
  egg: 6, bread: 6, apple: 7, pear: 7, cranberry: 8, cactusfruit: 8, herb: 9, cabbage: 9, carrot: 11, dates: 14, pumpkin: 18,
};
const WASTE = 0.25; // share of a stack that goes bad at a time
const COLD = 0.6; // how much a winter slows it

/** Days until the first of a stack goes bad in this place, or Infinity. */
export const daysLeft = (s, keeps = 1, frost = 0) => (KEEPS[s.item] ? ((1 - (s.age ?? 0)) * KEEPS[s.item] * keeps) / (1 - COLD * frost) : Infinity);

/** Time passes for a list of stacks. Returns {item: how many went bad}, or null. */
export function goOff(list, days, { keeps = 1, frost = 0 } = {}) {
  let lost = null;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const life = s && KEEPS[s.item];
    if (!life) continue;
    s.age = (s.age ?? 0) + ((days * (1 - COLD * frost)) / (life * keeps));
    while (s.age >= 1 && s.n > 0) {
      const n = Math.ceil(s.n * WASTE);
      s.n -= n;
      s.age -= WASTE;
      (lost ??= {})[s.item] = (lost[s.item] ?? 0) + n;
      if (!s.n) list[i] = null;
    }
  }
  if (lost) { // what is left of it is good for the compost
    let n = Math.ceil(Object.values(lost).reduce((a, b) => a + b, 0) / 2);
    const heap = list.find((s) => s?.item === 'rot' && s.n < 99);
    if (heap) heap.n = Math.min(99, heap.n + n);
    else if (list.includes(null)) list[list.indexOf(null)] = { item: 'rot', n: Math.min(99, n) };
    else n = 0;
  }
  return lost;
}
