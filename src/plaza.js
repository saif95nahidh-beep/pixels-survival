// The campfire plaza: a fire with logs round it that the people of the village keep burning. Its
// wood is o.fuel, in seconds; without any it gives no light and no warmth. No DOM, no canvas.
import { ITEMS } from './items.js';
import { covered } from './production.js';
import { Stock } from './stock.js';

export const PLAZA = { most: 900, low: 150, wet: 1.8 }; // seconds of wood it holds; the people add some below `low`; how much faster rain eats it
const WOOD = { firewood: 90, bark: 30, twig: 20, drygrass: 12 };

/** Does it burn, or work at all? True for everything that needs no wood. */
export const isLit = (o) => !(o.fuel <= 0);

export function mendPlaza(o) {
  if (o.type === 'plaza') o.fuel = Number.isFinite(o.fuel) ? Math.max(0, Math.min(PLAZA.most, o.fuel)) : 0;
}

/** Seconds go by. rain: 0..1 on the open ground there. */
export function burnPlazas(world, seconds, rainAt = () => 0) {
  for (const o of world.placed) {
    if (o.type === 'plaza' && o.fuel > 0) o.fuel = Math.max(0, o.fuel - seconds * (covered(world, o.x, o.y) ? 1 : 1 + (PLAZA.wet - 1) * rainAt(o)));
  }
}

/** The people bring wood from the stores while there is some to spare. */
export function keepPlazas(world, home) {
  let stock = null;
  for (const o of world.placed) {
    if (o.type !== 'plaza' || o.fuel > PLAZA.low || Math.hypot(o.x - home.x, o.y - home.y) > 620) continue;
    stock ??= new Stock(world, home);
    if (stock.count('firewood') > 4 && stock.take('firewood', 1)) o.fuel += WOOD.firewood;
  }
}

/** What the panel offers at a plaza. */
export function plazaOptions({ inventory, hud }, o, add) {
  const item = Object.keys(WOOD).find((i) => inventory.count(i));
  const left = Math.ceil(o.fuel);
  add('wood', item ?? 'firewood', item ? `Add ${ITEMS[item].name.toLowerCase()}` : 'Add wood', o.fuel > 0 ? `Burns for ${left}s more. The people feed it from the stores` : 'It has gone out',
    o.fuel > PLAZA.most - 90 ? `It burns well, for ${left}s` : item ? '' : 'You carry nothing that burns', () => {
      if (!inventory.take(item, 1)) return;
      o.fuel = Math.min(PLAZA.most, o.fuel + WOOD[item]);
      hud.toast('The fire flares up', 1.6);
    });
}
