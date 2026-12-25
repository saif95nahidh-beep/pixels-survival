// What the people of the settlement wear: it follows the age and their work. Only pictures;
// it costs nothing and changes no numbers. No DOM, no canvas.
// Besides {head, torso, legs, feet} there are back and off, for what they carry: see gear.js.
import { ITEMS } from './items.js';

// Everyday clothes, from this age on.
const DAILY = [
  [1, { torso: 'fiberTunic', feet: 'barkSandals' }],
  [2, { torso: 'woolTunic', feet: 'barkSandals' }],
  [3, { torso: 'woolTunic', legs: 'hideTrousers', feet: 'leatherBoots' }],
  [5, { torso: 'explorerCoat', legs: 'hideTrousers', feet: 'leatherBoots' }],
  [6, { torso: 'overalls', feet: 'leatherBoots' }],
  [7, { torso: 'labSuit', feet: 'leatherBoots' }],
];
const WORK = {
  forester: [[0, { back: 'basket' }], [3, { back: 'pack' }], [6, {}]],
  farmer: [[0, { back: 'basket' }], [1, { head: 'strawHat', back: 'basket' }], [4, { head: 'strawHat', torso: 'woolTunic', back: 'basket' }], [6, { head: 'strawHat', torso: 'overalls' }]],
  hunter: [[0, { head: 'wolfHood', back: 'wolfcloak' }], [1, { head: 'bearHood', torso: 'furVest' }], [2, { torso: 'jerkin', back: 'quiver' }], [3, { head: 'clothHood', torso: 'jerkin', back: 'quiver' }], [5, {}]],
  forager: [[0, { back: 'basket' }], [1, { head: 'headwrap', back: 'basket' }], [4, { head: 'clothHood', back: 'pack' }], [6, {}]],
  builder: [[1, { torso: 'apron' }], [3, { torso: 'apron', back: 'pack' }], [6, { head: 'hardHat' }]],
  miner: [[1, { head: 'headwrap', back: 'pack' }], [3, { head: 'ironHelmet', back: 'pack' }], [4, { back: 'pack' }], [6, { head: 'hardHat' }]],
  blacksmith: [[2, { head: 'headwrap', torso: 'apron', feet: 'leatherBoots' }], [3, { torso: 'apron' }], [6, { head: 'hardHat' }]],
  elder: [[0, { torso: 'robe', back: 'eldercloak', off: 'staff' }], [5, { off: 'staff' }]],
  smelter: [[2, { head: 'headwrap', torso: 'apron', feet: 'leatherBoots' }], [3, { torso: 'apron' }], [6, { head: 'hardHat' }]],
  merchant: [[2, { head: 'headwrap', torso: 'robe', back: 'pack' }], [3, { torso: 'robe', back: 'cloak' }], [4, { torso: 'explorerCoat', back: 'cloak', feet: 'leatherBoots' }], [6, {}]],
  engineer: [[3, { torso: 'jerkin', back: 'pack' }], [6, { head: 'hardHat' }]],
  steward: [[4, { torso: 'robe' }], [6, {}]],
  archer: [[4, { head: 'clothHood', torso: 'jerkin', back: 'quiver' }], [6, { back: 'quiver' }]],
  scholar: [[0, { head: 'featherBand', torso: 'shaman' }], [3, { torso: 'robe' }], [5, {}]],
  guard: [
    [0, { off: 'roundshield' }], [2, { head: 'bronzeHelmet', torso: 'furVest', off: 'roundshield' }], [3, { head: 'ironHelmet', torso: 'chainmail', off: 'kiteshield' }],
    [4, { head: 'greatHelm', torso: 'tabard', off: 'heatershield', back: 'cloak' }], [6, { head: 'ironHelmet', torso: 'explorerCoat' }], [7, { head: 'hardHat', torso: 'labSuit' }],
  ],
};
const OLD = 56;
const ELDER = [[0, { torso: 'robe', back: 'eldercloak' }], [5, {}]];
const from = (list, era) => list?.findLast(([e]) => era >= e)?.[1];

/** {head, torso, legs, feet, back, off} for a person of the settlement in this age. */
export function dressFor({ character: { outfit }, job, age = 30 }, era) {
  const daily = from(DAILY, era);
  const work = age >= 13 ? from(WORK[job], era) : null;
  const old = age >= OLD && !job ? { ...from(ELDER, era), ...(era < 5 ? { off: 'staff' } : null) } : null;
  if (!daily) return { ...outfit, ...work, ...old };
  return { head: null, torso: null, legs: null, feet: null, ...daily, ...work, ...old };
}

const SHIELDS = ['heatershield', 'kiteshield', 'roundshield'];
const BOTH_HANDS = new Set(['halberd', 'warhammer', 'rapier']);

/** The shield on the arm: the best one in the bag, beside a weapon that takes one hand. */
export function shieldOf({ slots, held }) {
  const { thrust } = ITEMS[held] ?? {};
  if (!thrust || BOTH_HANDS.has(held)) return null;
  return SHIELDS.find((id) => slots.some((s) => s?.item === id)) ?? null;
}

/** What the player carries on the back, from what is in the bag. slots: see Inventory. */
export function backOf({ slots, held }, era = 0) {
  const has = (id) => slots.some((s) => s?.item === id);
  if (has('bow') || has('crossbow') || has('heavycrossbow')) return 'quiver';
  const arm = shieldOf({ slots, held });
  for (const id of SHIELDS) if (has(id) && held !== id && arm !== id) return id;
  if (slots.filter(Boolean).length < slots.length * 0.55) return null;
  return era < 3 ? 'basket' : 'pack';
}
