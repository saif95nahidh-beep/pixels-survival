// Time passes for everything there is to eat: in the bag, in the stores and on the ground.
import { keepsOf } from './buildings.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { KEEPS, goOff } from './storage.js';

export class Larder {
  constructor(game) {
    this.game = game;
    this.due = 0;
  }

  /** Days go by for all food there is. */
  pass(days) {
    this.due += days;
    if (this.due < 0.004) return; // every three seconds or so
    const { world, inventory, survival, hud, herd } = this.game; // no mice where there is a cat
    const { frost } = survival.seasons;
    const now = this.due;
    this.due = 0;
    const mine = goOff(inventory.slots, now, { frost });
    let far = 0;
    for (const o of [...world.placed]) {
      if (o.slots) {
        if (goOff(o.slots, now, { keeps: keepsOf(world, o) * (herd?.pets.mouser(o.x, o.y) ? 1.25 : 1), frost })) far++;
        continue;
      }
      const { item } = OBJECTS[o.type];
      if (!KEEPS[item]) continue; // a pile on the ground
      const pile = [{ item, n: o.n ?? 1, age: o.age }];
      goOff(pile, now, { frost });
      if (pile[0]?.item === item) Object.assign(o, { n: pile[0].n, age: pile[0].age });
      else world.remove(o);
    }
    if (mine) hud?.toast(`${Object.entries(mine).map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`).join(', ')} went bad in your bag`, 3);
    else if (far && !this.warned) hud?.toast('Some food in your stores went bad. Dry it, smoke it, or keep it in a cool place', 4);
    if (far) this.warned = true;
  }
}
