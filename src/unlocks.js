// What each age brings, sorted for people to read. No DOM.
import { ITEMS } from './items.js';
import { RECIPES } from './recipes.js';

export const KINDS = [['Tools', 'axe'], ['Weapons', 'flintspear'], ['Clothes and armour', 'furVest'], ['Buildings', 'leanto'], ['Goods and food', 'rope']];

/** Which of KINDS a recipe belongs to. */
export function kindOf(r) {
  if (r.wear) return 2;
  const item = ITEMS[r.makes] ?? {};
  if (item.places) return 3;
  if (item.throws || item.thrust || item.shoots || item.guard || ['arrow', 'bolt', 'shot', 'quiver'].includes(r.makes)) return 1;
  return r.cat === 'tools' || item.tool || item.light || item.work ? 0 : 4;
}

/** [{name, icon, recipes}] of an age, without empty rows. Second ways to make a known thing are left out. */
export function unlocksOf(era) {
  const rows = KINDS.map(([name, icon]) => ({ name, icon, recipes: [] }));
  for (const r of RECIPES) if (r.era === era && !r.name) rows[kindOf(r)].recipes.push(r);
  return rows.filter((row) => row.recipes.length);
}

/** The few things that stand for an age on the banner: one or two of each kind, the newest kinds of building first. */
export function highlightsOf(era, n = 6) {
  const rows = unlocksOf(era).filter((row) => row.name !== 'Goods and food');
  const out = [];
  for (let i = 0; out.length < n && rows.some((row) => row.recipes[i]); i++) for (const row of rows) if (row.recipes[i] && out.length < n) out.push(row.recipes[i]);
  return out;
}
