// What a tooltip says about a stack: short lines, the most useful first. No DOM.
import { SEEDS, bestIn } from './farm.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { KEEPS, daysLeft, storeOf, storeText } from './storage.js';

const signed = (n) => `${n > 0 ? '+' : ''}${n}`;
const span = (d) => (d < 1 ? `${Math.max(1, Math.round(d * 24))} hours` : `${Math.round(d * 10) / 10} days`);

/** s: a stack. where: {keeps, frost} of the place it lies in. -> [{text, tone: 'good' | 'bad' | undefined}] */
export function infoOf(s, { keeps = 1, frost = 0 } = {}) {
  const i = ITEMS[s.item];
  const out = [];
  const line = (text, tone) => out.push({ text, tone });
  if (i.food) line(`${signed(i.food)} hunger`, 'good');
  if (i.water ?? i.drink) line(`${signed(i.water ?? i.drink)} thirst`, 'good');
  if (i.heal) line(`${signed(i.heal)} health`, 'good');
  if (i.warm) line(`${signed(i.warm)} warmth`, 'good');
  if (i.cheers) line(`${signed(i.cheers)} stamina`, 'good');
  if (i.risky) line('May make you ill when raw', 'bad');
  if (KEEPS[s.item]) {
    const left = daysLeft(s, keeps, frost);
    line(`Goes bad in ${span(left)} here`, left < 1 ? 'bad' : undefined);
  } else if (i.food) line('Preserved', 'good');
  if (i.uses) {
    const left = i.uses - (s.used ?? 0);
    line(`Durability: ${Math.ceil((left / i.uses) * 100)}%`, left < i.uses * 0.2 ? 'bad' : undefined);
  }
  if (i.holds) line(`Water ${s.water ?? 0} / ${i.holds} tiles`, s.water ? 'good' : 'bad');
  const area = i.hoes ?? i.reaps ?? i.pours;
  if (area) line(`Works on ${area[0]} x ${area[1]} tiles`);
  if (i.tool) line(`${i.tool.kind === 'axe' ? 'Fells' : 'Mines'} at level ${i.tool.level}${i.tool.level > 2 ? `, ${[20, 40, 75][i.tool.level - 3]}% chance of one more` : ''}`);
  if (i.work) line(`Crafting takes ${Math.round((1 - i.work) * 100)}% less time`);
  const hit = i.shoots?.damage ?? i.thrust ?? i.throws?.damage;
  if (hit) line(`${hit} damage${i.shoots ? `, uses ${ITEMS[i.shoots.ammo].name.toLowerCase()}` : ''}`);
  if (i.saves) line(`Saves one arrow in ${Math.round(1 / i.saves)}`, 'good');
  if (i.guard) line(`${signed(i.guard)} armour in the hand, or beside a one-handed weapon`);
  if (i.light) line('Gives light');
  if (i.warmth) line('Keeps some cold off', 'good');
  if (SEEDS[s.item]) line(`Grows best in ${bestIn(SEEDS[s.item])}`);
  if (i.feeds) line('Crops grow a third faster');
  if (i.places) {
    const { store } = OBJECTS[i.places] ?? {};
    if (store) line(`${store} places${storeText(i.places) ? `, ${storeText(i.places)}` : ''}`);
    else line('Hold it to place it');
  }
  return out;
}

export const placeOf = (chest, frost, keeps = chest ? storeOf(chest.type).keeps : 1) => ({ keeps, frost });
