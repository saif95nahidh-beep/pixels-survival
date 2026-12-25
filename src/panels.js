// The panel of a campfire or building. It reads the game's state and calls its methods.
import { BuildingPanel } from './buildingPanel.js';
import { defOf } from './buildings.js';
import { fireStats, maxFuel } from './fire.js';
import { SPECIES } from './animals.js';
import { isHomeType } from './homes.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

export class FirePanel {
  constructor(game) {
    this.game = game;
    this.fire = null;
    this.building = new BuildingPanel(game);
    $('fireClose').addEventListener('click', () => this.close());
  }

  /** fire: a campfire, any building, or {pet}. */
  open(fire) {
    this.game.closePanels(this);
    this.fire = fire;
    this.shown = '';
    this.building.open();
    $('firePanel').hidden = false;
    this.update();
  }

  close() {
    this.fire = null;
    $('firePanel').hidden = true;
  }

  /** Little signs of how the animals fare: a picture, a word, and a bar where there is something to measure. */
  chips(list) {
    const key = list.map((c) => `${c.icon}${c.text}${Math.round((c.share ?? 0) * 50)}`).join();
    if (key === this.chipsShown) return;
    this.chipsShown = key;
    $('fireChips').hidden = !list.length;
    $('fireChips').replaceChildren(...list.map((c) => {
      const e = el('span', { className: c.low ? 'chip low' : 'chip' }, this.game.hud.icon(c.icon), el('b', { textContent: c.text }));
      if (c.share !== undefined) {
        const bar = el('i');
        bar.style.setProperty('--v', `${Math.round(c.share * 100)}%`);
        e.append(bar);
      }
      return e;
    }));
  }

  update() {
    const { fire, game } = this;
    if (!fire) return;
    const { player, world, survival, hud, herd } = game;
    const at = fire.pet ?? fire;
    const there = fire.pet ? herd.list.includes(fire.pet) : world.placed.includes(fire);
    if (player.dead || !there || Math.hypot(at.x - player.x, at.y - player.y) > (fire.pet ? 420 : 90 + OBJECTS[fire.type].solid)) {
      this.close();
      return;
    }
    const burns = fire.type === 'campfire';
    $('fireTitle').textContent = fire.pet ? `Your ${SPECIES[fire.pet.kind].name}` : fire.hearth ? 'Cooking hearth' : fire.flock ? 'Paddock' : defOf(fire) ? this.building.titleOf(fire) : OBJECTS[fire.type].name ?? ITEMS[fire.type].name;
    $('fireFuel').hidden = !burns;
    $('fireFuel').style.setProperty('--v', `${(fire.fuel / maxFuel(fire)) * 100}%`);
    const head = burns ? `${fireStats(fire).name}${fire.state === 'ash' ? '' : `, wood for ${Math.ceil(fire.fuel)}s`}` : '';
    if ($('fireState').textContent !== head) $('fireState').textContent = head;
    $('firePanel').classList.toggle('building', !fire.pet && !!defOf(fire));
    this.building.draw(fire.pet ? null : fire);
    this.chips(survival.statusFor(fire));
    const options = survival.optionsFor(fire).filter((o) => o.id !== 'rest' || !isHomeType(fire.type)); // a home has that in its own menu
    const key = options.map((o) => `${o.id}|${o.label}|${o.note}|${o.off}`).join();
    if (key === this.shown) return;
    this.shown = key;
    const focused = document.activeElement?.dataset.id;
    $('fireOptions').replaceChildren(...options.map((o) => {
      const b = el('button', { type: 'button', className: 'wood option-row', disabled: !!o.off },
        hud.icon(o.icon), el('span', {}, el('b', { textContent: o.label }), el('small', { textContent: o.off || o.note })));
      b.dataset.id = o.id;
      b.addEventListener('click', () => {
        // Look the option up again: what it was built from may have changed since.
        const now = survival.optionsFor(fire).find((p) => p.id === o.id);
        if (now && !now.off) now.run();
        if (this.fire) this.update();
      });
      return b;
    }));
    if (focused) $('fireOptions').querySelector(`[data-id="${focused}"]`)?.focus();
  }
}
