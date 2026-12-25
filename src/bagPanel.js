// The bag, with whatever store is open above it: four tabs, sorting, moving everything at once, and a
// small note on what the mouse or a finger points at.
import { HOTBAR_SLOTS, STACK_MAX } from './config.js';
import { infoOf, placeOf } from './itemInfo.js';
import { ITEMS, moveStack } from './items.js';
import { OBJECTS } from './objects.js';
import { keepsOf } from './buildings.js';
import { CARRY, TABS, accepts, loadOf, moveAll, storeOf, storeText, tabOf, tidy } from './storage.js';

const SHOWN = 20; // slots the grid shows at least, as long as there are empty ones
const NEAR = 230; // px a store may be away to put things into it without opening it
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

export class BagPanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.chest = null; // an open store
    this.from = null; // the slot picked up first: {list, i}
    this.tab = 'tools';
    this.sure = null; // the building that is thrown away at the next press
    $('bag').addEventListener('click', () => this.toggle());
    $('bagClose').addEventListener('click', () => this.toggle(false));
    $('bagSort').addEventListener('click', () => this.act(() => {
      game.inventory.sort();
      game.quests.note('sort');
      if (this.chest) tidy(this.chest.slots, STACK_MAX);
    }));
    $('bagPut').addEventListener('click', () => this.act(() => this.putAll()));
    $('bagTake').addEventListener('click', () => this.act(() => this.takeAll()));
    $('bagSplit').addEventListener('click', () => this.act(() => game.inventory.split(this.from.i) || game.hud.toast('No empty slot for the other half')));
    $('bagUse').addEventListener('click', () => this.act(() => {
      const { inventory } = game;
      const { item } = inventory.slots[this.from.i];
      if (ITEMS[item].places) { // into the hand, and out of the way
        inventory.equip(item);
        this.toggle(false);
        return;
      }
      const was = inventory.selected;
      inventory.selected = this.from.i;
      game.useHeld();
      inventory.selected = was;
    }, true));
    $('bagDrop').addEventListener('click', () => this.discard());
    $('bagTabs').append(...TABS.map((t) => {
      const b = el('button', { type: 'button', title: t.name }, game.hud.icon(t.icon), el('span', { textContent: t.name }), el('small'));
      b.dataset.tab = t.id;
      b.addEventListener('click', () => {
        game.quests.note('tab');
        this.tab = t.id;
        this.act(() => {});
      });
      return b;
    }));
    // The hotbar at the bottom of the screen explains itself too.
    [...$('slots').children].forEach((b, i) => this.explains(b, () => game.inventory.slots[i]));
  }

  /** Does something with the picked slot, then lets go of it unless told to keep it. */
  act(fn, keep = false) {
    fn();
    if (!keep) this.from = null;
    this.sure = null;
    this.draw();
  }

  /** chest: a placed object with slots, to move things in and out of. */
  toggle(open = !this.isOpen, chest = null, via = null) {
    if (open) this.game.closePanels(this);
    this.isOpen = open;
    this.chest = open ? chest : null;
    this.via = this.chest ? via : null; // the house it was opened from, which also counts as being there
    this.from = null;
    this.sure = null;
    $('bagPanel').hidden = !open;
    $('bagPanel').classList.toggle('store', !!this.chest);
    $('bag').setAttribute('aria-expanded', open);
    this.hideTip();
    if (open) this.draw();
    else for (const b of $('slots').children) b.classList.remove('picked');
  }

  /** Walking away from a store closes it. */
  update() {
    const { chest, game } = this;
    if (!chest) return;
    const { player, world } = game;
    const by = (o) => !!o && world.placed.includes(o) && Math.hypot(o.x - player.x, o.y - player.y) <= 90 + OBJECTS[o.type].solid;
    if (player.dead || !world.placed.includes(chest) || !(by(chest) || by(this.via))) this.toggle(false);
    else if (this.isOpen && (this.wait = (this.wait ?? 0) + 1) % 45 === 0 && JSON.stringify(chest.slots.map((s) => s && [s.item, s.n])) !== this.seen) this.draw(); // others use it too
  }

  /** What was picked goes: onto the ground, or for good if it would stand up as a building. */
  discard() {
    const { game } = this;
    if (!this.from) return;
    const { list, i } = this.from;
    const { item, n, ...state } = list[i];
    if (ITEMS[item].places) {
      if (this.sure !== list[i]) {
        this.sure = list[i];
        this.draw();
        return;
      }
      game.hud.toast(`Threw away ${n} x ${ITEMS[item].name.toLowerCase()}`);
    } else Object.assign(game.world.place(item, game.player.x + 26, game.player.y + 14, n), state);
    list[i] = null;
    this.act(() => {});
  }

  // --- Moving things ---------------------------------------------------------------------

  /** Is an item shown under the chosen tab? */
  shows(item) { return tabOf(item) === this.tab; }

  /** The stores near the player that things could go into. */
  get stores() {
    const { world, player } = this.game;
    return world.placed.filter((o) => o.slots && Math.hypot(o.x - player.x, o.y - player.y) < NEAR + OBJECTS[o.type].solid);
  }

  /** Everything in the bag that belongs there goes into the open store, or into those nearby. The hotbar stays. */
  putAll() {
    const { inventory, hud } = this.game;
    const stores = this.chest ? [this.chest] : this.stores.sort((a, b) => storeOf(b.type).keeps - storeOf(a.type).keeps);
    // Without an open store each thing goes only where the same already lies, or where it belongs.
    let n = 0;
    for (const o of stores) n += moveAll(inventory.slots, o.slots, STACK_MAX, { type: o.type, first: HOTBAR_SLOTS });
    hud.toast(n ? `Put ${n} things away` : this.chest ? storeOf(this.chest.type).why ?? 'Nothing to put away, or no room' : 'Nothing to put away');
    if (n) this.game.audio.play('place', this.game.player);
  }

  takeAll() {
    const { inventory, hud, audio, player } = this.game;
    if (!this.chest) return;
    let n = 0;
    this.chest.slots.forEach((s, i, list) => {
      if (!s) return;
      const { item, n: all, ...state } = s;
      const left = inventory.add(item, all, state);
      n += all - left;
      if (left) s.n = left;
      else list[i] = null;
    });
    hud.toast(n ? `Took ${n} things` : 'Nothing to take, or your bag is full');
    if (n) audio.play('pick', player);
  }

  /** One stack straight to the other side. */
  send(list, i) {
    const { inventory, hud } = this.game;
    const s = list[i];
    if (list === this.chest.slots) {
      const { item, n, ...state } = s;
      const left = inventory.add(item, n, state);
      if (left) s.n = left;
      else list[i] = null;
      if (left === n) hud.toast('Your bag is full');
    } else if (!accepts(this.chest.type, s.item)) hud.toast(storeOf(this.chest.type).why);
    else {
      const one = [s];
      if (!moveAll(one, this.chest.slots, STACK_MAX)) hud.toast('No room in there');
      list[i] = one[0];
    }
  }

  tap(list, i, quick = false) {
    const { from, chest, game } = this;
    if (chest && list[i] && (quick || (from?.list === list && from.i === i))) {
      this.send(list, i);
      this.from = null;
    } else if (!from) {
      this.from = list[i] ? { list, i } : null;
      if (list[i]) this.tab = tabOf(list[i].item);
    }
    else {
      const into = (to, s) => !s || to !== chest?.slots || accepts(chest.type, s.item);
      if (into(list, from.list[from.i]) && into(from.list, list[i])) moveStack(from.list, from.i, list, i);
      else game.hud.toast(storeOf(chest.type).why);
      this.from = null;
    }
    this.sure = null;
    this.hideTip();
    this.draw();
  }

  // --- The note ----------------------------------------------------------------------------

  /** Pointing at a slot shows what is in it. get() -> the stack; chest: the store it lies in. */
  explains(b, get, chest = null) {
    b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.tip(b, get(), chest));
    b.addEventListener('pointerleave', () => this.hideTip());
    b.addEventListener('focus', () => b.matches(':focus-visible') && this.tip(b, get(), chest));
    b.addEventListener('blur', () => this.hideTip());
  }

  lines(s, chest) {
    return infoOf(s, placeOf(chest, this.game.survival.seasons.frost, chest ? keepsOf(this.game.world, chest) : 1)).map(({ text, tone }) => el('li', { textContent: text, className: tone ?? '' }));
  }

  tip(b, s, chest) {
    const t = $('itemTip');
    if (!s) return this.hideTip();
    t.replaceChildren(el('b', {}, el('span', { textContent: ITEMS[s.item].name }), ` x${s.n}`), el('ul', {}, ...this.lines(s, chest)));
    t.hidden = false;
    const at = b.getBoundingClientRect();
    const { width, height } = t.getBoundingClientRect();
    t.style.left = `${Math.round(Math.max(6, Math.min(innerWidth - width - 6, at.left + at.width / 2 - width / 2)))}px`;
    t.style.top = `${Math.round(at.top - height - 6 > 4 ? at.top - height - 6 : at.bottom + 6)}px`;
    return undefined;
  }

  hideTip() { $('itemTip').hidden = true; }

  // --- Drawing -------------------------------------------------------------------------------

  /** The button of slot i of a list. */
  cell(list, i, where, chest = null) {
    const s = list[i];
    const b = el('button', { type: 'button', className: 'slot' });
    if (s) {
      const { uses, holds } = ITEMS[s.item];
      b.append(this.game.hud.icon(s.item), el('span', { textContent: s.n }));
      const share = uses ? 1 - (s.used ?? 0) / uses : holds ? (s.water ?? 0) / holds : null;
      if (share !== null) {
        const bar = el('i', { className: holds ? 'wet' : share < 0.2 ? 'low' : '' });
        bar.style.setProperty('--v', `${Math.round(share * 100)}%`);
        b.append(bar);
      }
      if (!chest && i < HOTBAR_SLOTS) b.append(el('u', { textContent: (i + 1) % 10 }));
      if (s.age > 0.7) b.classList.add('stale');
      if (!this.shows(s.item)) b.classList.add('dim');
    }
    b.setAttribute('aria-pressed', this.from?.list === list && this.from.i === i);
    b.setAttribute('aria-label', `${where} slot ${i + 1}: ${s ? `${s.n} ${ITEMS[s.item].name}` : 'empty'}`);
    b.addEventListener('click', (e) => this.tap(list, i, e.shiftKey));
    this.explains(b, () => list[i], chest);
    return b;
  }

  /** The slots of the grid: everything of this tab, then empty places of the bag to put things into. */
  get grid() {
    const own = this.game.inventory.slots;
    const out = [];
    own.forEach((s, i) => { if (s && this.shows(s.item)) out.push(i); });
    const want = Math.max(SHOWN, Math.ceil((out.length + 1) / 10) * 10);
    for (let i = HOTBAR_SLOTS; i < own.length && out.length < want; i++) if (!own[i]) out.push(i);
    return out;
  }

  meter(node, list, name = '') {
    const used = list.reduce((n, s) => n + (s ? 1 : 0), 0);
    node.textContent = `${name}${used} / ${list.length}`;
    node.style.setProperty('--v', `${(used / list.length) * 100}%`);
    node.classList.toggle('full', used === list.length);
  }

  draw() {
    const { chest } = this;
    const own = this.game.inventory.slots;
    if (this.from && !this.from.list[this.from.i]) this.from = null;
    const grid = this.grid;
    $('bagSlots').replaceChildren(...grid.map((i) => this.cell(own, i, i < HOTBAR_SLOTS ? 'Hotbar' : 'Bag')));
    const tab = TABS.find((t) => t.id === this.tab);
    $('bagNone').hidden = own.some((s) => s && this.shows(s.item));
    $('bagNone').textContent = `No ${tab.name.toLowerCase()} in your bag${tab.id === 'others' ? '' : ' yet'}.`.replace('No others', 'Nothing else');
    this.meter($('bagRoom'), own, 'Slots ');
    const kg = Math.round(loadOf(own));
    $('bagKg').textContent = `WEIGHT: ${Math.max(kg, own.some(Boolean) ? 1 : 0)} / ${CARRY} kg`;
    $('bagLoad').setAttribute('aria-valuenow', kg);
    $('bagLoad').classList.toggle('full', kg > CARRY);
    $('bagLoad').style.setProperty('--v', `${Math.min(100, (kg / CARRY) * 100)}%`);
    for (const b of $('bagTabs').children) {
      const n = own.reduce((sum, s) => sum + (s && tabOf(s.item) === b.dataset.tab ? 1 : 0), 0);
      b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
      b.lastChild.textContent = n;
      b.setAttribute('aria-label', `${b.title}, ${n} stacks`);
    }
    $('bagChest').hidden = !chest;
    if (chest) {
      this.seen = JSON.stringify(chest.slots.map((s) => s && [s.item, s.n]));
      $('chestTitle').textContent = ITEMS[chest.type].name;
      $('chestText').textContent = storeText(chest.type, keepsOf(this.game.world, chest));
      this.meter($('chestRoom'), chest.slots);
      $('chestSlots').replaceChildren(...chest.slots.map((_, i) => this.cell(chest.slots, i, ITEMS[chest.type].name, chest)));
    }
    $('bagPut').hidden = !chest && !this.stores.length;
    const picked = this.from?.list[this.from.i];
    const item = ITEMS[picked?.item];
    const mine = this.from?.list === own;
    [...$('slots').children].forEach((b, i) => b.classList.toggle('picked', this.isOpen && mine && this.from.i === i));
    $('bagText').replaceChildren(...(item ? [el('b', { textContent: `${item.name} x${picked.n}` }), el('ul', {}, ...this.lines(picked, mine ? null : chest))]
      : [chest ? 'Tap a stack twice to send it across, or tap where it should go.' : 'Tap a stack to see what it does, then tap where it should go, also in the hotbar.']));
    $('bagUse').disabled = !(mine && (item?.food || item?.heal || item?.places));
    $('bagUse').textContent = item?.places ? 'Place' : 'Use';
    $('bagSplit').disabled = !(mine && picked?.n > 1);
    $('bagDrop').disabled = !item;
    $('bagDrop').textContent = this.sure && this.sure === picked ? 'Sure?' : 'Discard';
  }
}
