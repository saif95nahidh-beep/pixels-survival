// The crafting screen. With bare hands it offers a campfire and a Crafting Table; at a Crafting
// Table everything, under four tabs; at any other station what that station makes. The rules are
// in crafting.js: this shows them and passes on the presses.
import { recipeName, thing } from './crafting.js';
import { CRAFT_TABS, kindOf, placeByAge, placeInMenu } from './craftTabs.js';
import { GARMENTS } from './garments.js';
import { ITEMS, stampOf } from './items.js';
import { ERAS, HANDS, RECIPES, STATIONS } from './recipes.js';
import { structureOptions } from './structures.js';

const LOOK = 10; // frames between two looks at the bag and the surroundings
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
const secs = (n) => `${n.toFixed(1)}s`;
const WHERE = new Map(RECIPES.map((r) => [r, placeInMenu(r)]));
const AGES = new Map(RECIPES.map((r) => [r, placeByAge(r)]));

export class CraftPanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.mode = 'hand'; // 'hand', 'table', 'station', or 'browse': all recipes, away from a table
    this.station = []; // in 'station': the stations whose recipes are listed
    this.tab = 'tools';
    this.group = null; // one group of the tab, or null for all
    this.times = 1; // how many to make at once
    this.placing = true; // put up what was made by hand right away
    this.chosen = RECIPES.find((r) => r.id === 'campfire');
    this.cards = new Map();
    this.frame = 0;

    $('craft').addEventListener('click', () => this.toggle());
    $('craftClose').addEventListener('click', () => this.toggle(false));
    $('craftCats').append(...CRAFT_TABS.map((t) => {
      const b = el('button', { type: 'button', title: t.name }, game.hud.icon(t.icon), el('span', { textContent: t.name }));
      b.dataset.cat = t.id;
      b.addEventListener('click', () => this.show(t.id));
      return b;
    }));
    $('craftNext').addEventListener('click', () => this.browse(game.crafting.milestone));
    $('craftSwitch').addEventListener('click', () => this.open(this.mode === 'hand' ? 'browse' : 'hand'));
    $('craftDown').addEventListener('click', () => this.takeDown());
    $('craftEquip').addEventListener('click', () => this.equip());
    $('craftPlace').addEventListener('click', () => {
      this.placing = !this.placing;
      this.refresh();
    });
    $('craftLess').addEventListener('click', () => this.count(this.times - 1));
    $('craftMore').addEventListener('click', () => this.count(this.times + 1));
    $('craftMax').addEventListener('click', () => this.count(99));
    $('craftHold').addEventListener('click', () => this.press());
  }

  // --- Opening -------------------------------------------------------------------------------

  /** station: the ids of a station's work, or nothing: then what stands around decides. */
  toggle(open = !this.isOpen, station = null) {
    if (!open) {
      if (this.isOpen) this.game.crafting.stop();
      this.isOpen = false;
      $('craftPanel').hidden = true;
      $('craft').setAttribute('aria-expanded', false);
      return;
    }
    const { crafting } = this.game;
    if (station) return void this.open('station', [station].flat());
    if (crafting.table) return void this.open('table');
    const near = [...crafting.stations()].filter((s) => s !== 'fire' && RECIPES.some((r) => r.at === s));
    this.open(near.length ? 'station' : 'hand', near);
  }

  open(mode, station = []) {
    const { game } = this;
    game.closePanels(this);
    game.crafting.stop();
    Object.assign(this, { mode, station, isOpen: true, group: null });
    $('craftPanel').hidden = false;
    $('craftFrame').className = mode;
    $('craft').setAttribute('aria-expanded', true);
    this.build();
    if (!this.list.includes(this.chosen)) this.choose(this.list.find((r) => game.crafting.status(r).ok) ?? this.list[0]);
    else this.choose(this.chosen);
  }

  /** Opens the list of everything at one recipe, wherever one stands. */
  browse(recipe) {
    if (this.groupOf(recipe) === undefined) [this.tab] = WHERE.get(recipe);
    this.chosen = recipe;
    this.open(this.game.crafting.table ? 'table' : 'browse');
  }

  show(tab = this.tab, group = null) {
    Object.assign(this, { tab, group });
    $('craftGrid').scrollTop = 0;
    this.build();
    if (!this.list.includes(this.chosen)) this.choose(this.list.find((r) => this.game.crafting.status(r).ok) ?? this.list[0]);
  }

  // --- The list --------------------------------------------------------------------------------

  /** The group a recipe is listed in under the open tab, or undefined. */
  groupOf(r) {
    if (this.tab === 'eras') return AGES.get(r)?.[0];
    const [tab, group] = WHERE.get(r);
    return tab === this.tab ? group : undefined;
  }

  /** What is listed: known things, the newest first, then a look at the next age. */
  get list() {
    const { era } = this.game.crafting;
    if (this.mode === 'hand') return RECIPES.filter((r) => HANDS.includes(r.id));
    const rank = (r) => (r.era > era ? 100 + r.era : era - r.era);
    const { groups } = CRAFT_TABS.find((t) => t.id === this.tab);
    const ages = this.tab === 'eras' && this.mode !== 'station'; // all of them, to see what is still to come
    const place = this.mode === 'station' ? () => 0 : (r) => groups.indexOf(this.groupOf(r)) * 10 + (ages ? AGES.get(r)[1] : 0);
    return RECIPES.filter((r) => (ages || r.era <= era + 1 || r === this.chosen) && (this.mode === 'station' ? this.station.includes(r.at)
      : this.groupOf(r) !== undefined && (!this.group || this.groupOf(r) === this.group)))
      .sort((a, b) => place(a) - place(b) || rank(a) - rank(b));
  }

  card(r) {
    const { hud, crafting } = this.game;
    const known = crafting.knows(r);
    const needs = Object.entries(r.needs).map(([item, n]) => {
      const e = el('span', { title: thing(item).name }, hud.icon(item), el('b', { textContent: n }));
      e.dataset.item = item;
      return e;
    });
    const pick = el('button', { type: 'button', className: 'pick' },
      el('span', { className: 'cell' }, hud.icon(r.makes), el('i', { className: known ? 'tick' : 'lock' }), el('em', { textContent: r.amount > 1 ? `x${r.amount}` : '' })),
      el('b', { textContent: recipeName(r) }),
      known ? el('span', { className: 'parts' }, ...needs) : el('small', { textContent: `Unlocks in the ${ERAS[r.era].name}` }));
    pick.addEventListener('click', () => this.choose(r));
    const make = el('button', { type: 'button', className: 'make', textContent: 'Craft', hidden: !known });
    make.addEventListener('click', () => {
      if (this.chosen !== r) this.choose(r);
      this.press();
    });
    const b = el('div', { className: `recipe${known ? '' : ' locked'}` }, pick, make);
    b.dataset.id = r.id;
    this.cards.set(r, { b, pick, make, needs: known ? needs : [] });
    return b;
  }

  build() {
    const { crafting, hud, world } = this.game;
    this.builtFor = crafting.era + crafting.plans.size * 100;
    this.cards.clear();
    const { mode, list } = this;
    const listed = mode === 'table' || mode === 'browse';
    const nodes = [];
    let last = null;
    for (const r of list) {
      const group = this.tab === 'eras' ? `${this.groupOf(r)}: ${kindOf(r)}${r.era > crafting.era ? ' 🔒' : ''}` : this.groupOf(r);
      if (listed && group !== last) nodes.push(el('h4', { textContent: last = group }));
      nodes.push(this.card(r));
    }
    if (mode === 'hand') {
      const { player } = this.game;
      const cold = world.fires.find((o) => o.state !== 'lit' && Math.hypot(o.x - player.x, o.y - player.y) < 150);
      if (cold) {
        const b = el('div', { className: 'recipe', id: 'craftLight' }, el('button', { type: 'button', className: 'pick' }, el('span', { className: 'cell' }, hud.icon('ui_campfire')), el('b', { textContent: 'Light the fire' }), el('small', { textContent: 'Tinder, kindling and a spark' })),
          el('button', { type: 'button', className: 'make', textContent: 'Light' }));
        b.addEventListener('click', () => {
          this.toggle(false);
          this.game.firePanel.open(cold);
        });
        nodes.push(b);
      }
    }
    $('craftGrid').replaceChildren(...(nodes.length ? nodes : [el('p', { textContent: 'Nothing here in this age yet.' })]));
    for (const b of $('craftCats').children) b.setAttribute('aria-pressed', b.dataset.cat === this.tab);
    this.chips(listed);
    const [head, more] = { hand: ['Hand Crafting', '(Basic)'], table: ['Crafting Table', '• Station Recipes'], browse: ['All Recipes', '• Crafting Table'], station: [this.stationName, '• Station Recipes'] }[mode];
    $('craftTitle').replaceChildren(head, el('span', { textContent: ` ${more}` }));
    const next = crafting.milestone;
    $('craftNext').hidden = !next || !listed;
    if (next) $('craftNext').textContent = `Make ${/^[aeiou]/i.test(recipeName(next)) ? 'an' : 'a'} ${recipeName(next).toLowerCase()} to reach the ${ERAS[crafting.era + 1].name}`;
    $('craftNote').textContent = { hand: 'Everything else is made at a Crafting Table. Put one down and use it.', browse: 'Stand next to a Crafting Table to make these.', station: 'Made here, without a Crafting Table.', table: `Your age: ${ERAS[crafting.era].name}` }[mode];
    $('craftSwitch').hidden = mode === 'table';
    $('craftSwitch').textContent = mode === 'hand' ? 'See all recipes' : 'Craft by hand';
    $('craftDown').hidden = mode !== 'table';
    this.refresh();
  }

  get stationName() {
    const name = STATIONS[this.station[0]]?.name.replace(/^an? /, '') ?? 'Station';
    return name[0].toUpperCase() + name.slice(1);
  }

  /** The groups of the open tab that have something in them. */
  chips(listed) {
    const { era } = this.game.crafting;
    const { groups } = CRAFT_TABS.find((t) => t.id === this.tab);
    const full = groups.filter((g) => RECIPES.some((r) => (this.tab === 'eras' || r.era <= era + 1) && this.groupOf(r) === g));
    $('craftKinds').hidden = !listed || full.length < 2;
    $('craftKinds').replaceChildren(...[null, ...full].map((g) => {
      const b = el('button', { type: 'button', textContent: g ?? 'All' });
      b.setAttribute('aria-pressed', g === this.group);
      b.addEventListener('click', () => this.show(this.tab, g));
      return b;
    }));
  }

  choose(recipe) {
    if (this.chosen !== recipe) this.game.crafting.stop();
    this.chosen = recipe;
    this.times = 1;
    $('craftDetails').scrollTop = 0;
    this.refresh();
    this.cards.get(recipe)?.b.scrollIntoView({ block: 'nearest' });
  }

  // --- Keeping up -------------------------------------------------------------------------------

  /** Draws it all again at the next look. */
  refresh() {
    this.stamp = null;
    this.frame = 0;
    this.update();
  }

  /** Every frame. Looks around now and then, and redraws only when something changed. */
  update() {
    if (!this.isOpen) return;
    const { crafting, inventory, player } = this.game;
    if (player.dead) return void this.toggle(false);
    if (this.builtFor !== crafting.era + crafting.plans.size * 100) return void this.build();
    const { job } = crafting;
    const share = job ? Math.round(crafting.progress * 100) : 0;
    if (share !== this.shown) $('craftFrame').style.setProperty('--v', `${this.shown = share}%`);
    if (job !== this.jobShown || job?.made !== this.madeShown) this.stamp = null;
    if (this.stamp !== null && ++this.frame % LOOK) return;
    const near = crafting.stations();
    const shelves = crafting.shelves();
    let stamp = stampOf(inventory.slots, near.size);
    for (const o of shelves) stamp = stampOf(o.slots, stamp);
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.jobShown = job;
    this.madeShown = job?.made;
    for (const [r, { b, pick, make, needs }] of this.cards) {
      const s = crafting.status(r, near, shelves);
      b.classList.toggle('ready', s.ok);
      b.classList.toggle('made', s.made);
      b.classList.toggle('chosen', r === this.chosen);
      pick.setAttribute('aria-pressed', r === this.chosen);
      pick.setAttribute('aria-label', `${recipeName(r)}: ${s.ok ? 'can be crafted' : s.why}`);
      const busy = job?.recipe === r;
      make.classList.toggle('busy', busy);
      make.setAttribute('aria-disabled', !s.ok && !busy);
      make.setAttribute('aria-label', `${busy ? 'Stop making' : 'Craft'} ${recipeName(r)}`);
      make.textContent = busy ? 'Stop' : s.made ? 'Made' : 'Craft';
      for (const e of needs) {
        const n = r.needs[e.dataset.item];
        const ok = crafting.have(e.dataset.item, shelves) >= n;
        e.className = ok ? 'ok' : 'short';
        e.lastChild.textContent = ok ? `x${n}` : `${crafting.have(e.dataset.item, shelves)}/${n}`;
      }
    }
    this.details(near, shelves);
  }

  details(near, shelves) {
    const { crafting, inventory, hud, player } = this.game;
    const r = this.chosen;
    const { job } = crafting;
    const s = crafting.status(r, near, shelves);
    const garment = r.wear ? GARMENTS[r.makes] : null;
    const most = s.known ? Math.max(1, crafting.fits(r, shelves)) : 1;
    const times = job ? job.made + job.left : (this.times = Math.min(this.times, most));
    $('craftArt').replaceChildren(hud.icon(r.makes));
    $('craftName').textContent = recipeName(r) + (r.amount > 1 ? ` x${r.amount}` : '');
    $('craftTier').textContent = `Tier: ${ERAS[r.era].name}${kindOf(r) ? `, ${kindOf(r).toLowerCase()}` : ''}`;
    $('craftText').textContent = r.text;
    $('craftStats').replaceChildren(...(garment ? ['warmth', 'armor', 'agility'].filter((k) => garment[k]).map((k) => el('span', { title: k }, hud.icon(`ui_${k}`), signed(garment[k]))) : []));
    $('craftNeeds').replaceChildren(...Object.entries(r.needs).map(([item, one]) => {
      const have = crafting.have(item, shelves);
      const n = one * (job ? job.left : times);
      const e = el('div', { className: have >= n ? 'ok' : 'short' }, hud.icon(item), el('span', { textContent: `${thing(item).name} x${n}` }), el('b', { textContent: `(${Math.min(have, 999)}/${n}) ${have >= n ? '✓' : '✗'}` }));
      e.setAttribute('aria-label', `${thing(item).name}: have ${have}, need ${n}`);
      return e;
    }));
    const at = r.bench ? 'workbench' : r.at;
    $('craftAt').hidden = !at || !s.known;
    if (at) {
      $('craftAt').className = s.station ? 'ok' : 'short';
      $('craftAt').replaceChildren(hud.icon(STATIONS[at].icon), s.station ? `At ${STATIONS[at].name}` : `Needs ${STATIONS[at].name} close by`);
    }
    const one = crafting.seconds(r, near);
    $('craftTime').textContent = `Craft Time: ${secs(one * times)}`;
    $('craftTime').title = shelves.length ? 'What lies in the baskets and chests around counts too' : '';
    $('craftBatch').hidden = !!garment || !s.known;
    $('craftTimes').textContent = times;
    $('craftLess').disabled = !!job || times <= 1;
    $('craftMore').disabled = $('craftMax').disabled = !!job || times >= most;
    const b = $('craftHold');
    b.setAttribute('aria-disabled', !s.ok && !job);
    b.classList.toggle('busy', !!job);
    $('craftHoldText').textContent = job ? (times > 1 ? `${job.made + 1} of ${times}` : 'Making it...') : s.made ? 'Already made' : !s.known ? 'Locked' : `CRAFT (x${times})`;
    $('craftHoldNote').textContent = job ? 'Tap to stop' : s.ok ? '' : s.made ? 'You own one' : s.why;
    const owned = garment ? s.made : inventory.count(r.makes) > 0;
    const worn = garment && player.character?.outfit?.[garment.slot] === r.makes;
    $('craftEquip').hidden = !owned;
    $('craftEquip').textContent = garment ? (worn ? 'Take off' : 'Wear') : ITEMS[r.makes].places ? `Place it (${inventory.count(r.makes)})` : `To hotbar (${inventory.count(r.makes)})`;
    $('craftPlace').hidden = this.mode !== 'hand';
    $('craftPlace').setAttribute('aria-pressed', this.placing);
  }

  // --- Presses --------------------------------------------------------------------------------------

  count(n) {
    const { crafting } = this.game;
    this.times = Math.max(1, Math.min(n, crafting.fits(this.chosen), 99));
    this.refresh();
  }

  /** Begins the work, or stops it. */
  press() {
    const { crafting, hud } = this.game;
    if (crafting.job) crafting.stop();
    else {
      const why = crafting.start(this.chosen, this.times);
      if (why) hud.toast(why);
    }
    this.refresh();
  }

  equip() {
    const { player } = this.game;
    const r = this.chosen;
    if (r.wear) player.wear(r.makes);
    else this.hold(r);
    if (this.isOpen) this.refresh();
  }

  /** Into the hand. What is to be placed closes the panel, so the ground can be seen. */
  hold(r) {
    const { inventory, hud } = this.game;
    const slot = inventory.equip(r.makes) + 1;
    if (!ITEMS[r.makes].places) return void hud.toast(`${thing(r.makes).name} is in slot ${slot}`);
    this.toggle(false);
    hud.toast(`Choose a place for the ${thing(r.makes).name.toLowerCase()}`, 2.6);
  }

  takeDown() {
    const { crafting } = this.game;
    const { table } = crafting;
    if (!table) return;
    crafting.stop();
    structureOptions(this.game, table).find((o) => o.id === 'down').run();
    this.toggle(false);
  }

  /** Something was finished: a flash on it, and on the whole screen for a new age. */
  celebrate(recipe, era) {
    for (const [node, name, on] of [[$('craftArt'), 'pop', true], [$('craftFrame'), 'dawn', !!era]]) {
      node.classList.remove(name);
      void node.offsetWidth; // restarts the animation
      node.classList.toggle(name, on);
    }
    const { job } = this.game.crafting;
    if (this.isOpen && this.mode === 'hand' && this.placing && !(job?.left > 1)) this.hold(recipe);
  }
}
