// How the Crafting Table sorts what it can make: four tabs, each with a few groups.
// Buildings are listed twice: by what they are for, and by age with those of later ages locked. No DOM.
import { ITEMS } from './items.js';
import { CATEGORIES, categoryOf } from './buildings.js';
import { ERAS } from './recipes.js';
import { tabOf } from './storage.js';

export const CRAFT_TABS = [
  { id: 'tools', name: 'Tools', icon: 'pickaxe', groups: ['Tools', 'Fire and light', 'Materials', 'Clothes and armour', 'Food and drink'] },
  { id: 'weapons', name: 'Weapons', icon: 'bow', groups: ['Close by', 'From afar', 'Shields', 'Traps'] },
  { id: 'structures', name: 'Structures', icon: 'timberchest', groups: Object.values(CATEGORIES).map((c) => c.name) },
  { id: 'eras', name: 'By Age', icon: 'keep', groups: ERAS.map((e) => e.name) },
];
const KINDS = Object.keys(CATEGORIES);

/** The place of a building in the list by age: [group, rank of its category], or null for anything else. */
export function placeByAge(r) {
  const type = ITEMS[r.makes]?.places;
  return !r.wear && type && !['snare', 'deadfall'].includes(type) ? [ERAS[r.era].name, KINDS.indexOf(categoryOf(type))] : null;
}

/** The category of a building in words, or ''. */
export const kindOf = (r) => (placeByAge(r) ? CATEGORIES[categoryOf(ITEMS[r.makes].places)].name : '');

/** [tab, group] of a recipe. */
export function placeInMenu(r) {
  if (['collar', 'spikedcollar', 'meattreat', 'featherlure'].includes(r.makes)) return ['structures', 'Production'];
  if (r.wear) return ['tools', 'Clothes and armour'];
  const item = ITEMS[r.makes];
  if (['snare', 'deadfall'].includes(r.makes)) return ['weapons', 'Traps'];
  if (item.places) return ['structures', kindOf(r)];
  const tab = tabOf(r.makes);
  if (tab === 'weapons') return ['weapons', item.guard ? 'Shields' : item.shoots || !item.thrust ? 'From afar' : 'Close by'];
  if (tab === 'foods') return ['tools', 'Food and drink'];
  if (tab === 'others') return ['tools', 'Materials'];
  return ['tools', r.cat === 'fire' ? 'Fire and light' : 'Tools'];
}
