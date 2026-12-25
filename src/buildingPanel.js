// The part of the panel of a building that is about building it: who works on it and how long it
// takes, or what the next level brings and costs. FirePanel (panels.js) shows it below what the
// building is used for.
import { bedsOf, clockText, defOf, healthOf, isWorkedOn, keepsOf, levelOf, statsOf, typeOf } from './buildings.js';
import { lookOf } from './ageBuildings.js';
import { ITEMS } from './items.js';
import { isHomeType } from './homes.js';
import { jobName } from './people.js';
import { skillOf } from './skills.js';
import { structureOptions } from './structures.js';
import { shared, storeText } from './storage.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

/** [name, value in words] of everything a level is good for. */
const ROWS = [
  ['Strength', (s) => s.hp], ['Storage', (s) => s.capacity && `${s.capacity} places`], ['Shelter', (s) => s.shelter], ['Beds', (s) => s.beds],
  ['Rest', (s) => s.health && `+${s.health} health`], ['Work speed', (s) => s.speed && `${Math.round(s.speed * 100)}%`], ['Wolves keep off', (s) => s.fear && `${Math.round(s.fear / 10)} m`],
];

export class BuildingPanel {
  constructor(game) {
    this.game = game;
    this.choosing = false; // is the list of people open?
    this.chosen = null; // who shall do the next upgrade
    this.shown = '';
  }

  open() {
    this.choosing = false;
    this.chosen = null;
    this.shown = '';
    this.part = null; // which part of the menu of a home is open: 'folk', 'better', 'stores' or none
  }

  /** The title of the panel. */
  titleOf(o) { return `${ITEMS[typeOf(o)].name} • Lv.${levelOf(o)}`; }

  /** Everyone who could build here: builders by role first, then the most skilled. */
  get folk() { return this.game.civilization.getAvailableBuilders(); }

  draw(o) {
    const box = $('buildView');
    const def = o && defOf(o);
    box.hidden = !def;
    if (!def) return void (this.shown = '');
    const { buildings, sandbox } = this.game;
    const work = isWorkedOn(o);
    const plan = work ? null : buildings.upgradeOf(o);
    const status = work ? buildings.statusOf(o) : null;
    const home = !work && isHomeType(o.type) && !!this.game.homes;
    const key = JSON.stringify([home && [this.part, this.homeKey(o)], o.id, o.type, o.level, o.state, this.choosing, this.chosen, sandbox?.open, Math.round(healthOf(o) * 100), work ? [o.assignedNpcs, status] : [plan?.why, plan?.parts.map((p) => p.have)], this.folk.map(({ p, busy }) => [p.id, p.job, busy?.id])]);
    if (key !== this.shown) {
      this.shown = key;
      const focus = document.activeElement?.dataset?.key;
      box.replaceChildren(...(work ? this.working(o, status) : home ? this.home(o, plan) : this.preview(o, plan)));
      if (focus) box.querySelector(`[data-key="${focus}"]`)?.focus();
    }
    if (work) this.tick(o); // the clock runs without building everything anew
  }

  tick(o) {
    const clock = $('buildClock');
    if (!clock) return;
    const share = Math.floor(o.buildProgress * 100);
    clock.textContent = clockText(this.game.buildings.timeLeft(o));
    $('buildShare').textContent = `${share}%`;
    $('buildBar').style.setProperty('--v', `${share}%`);
  }

  button(key, name, run, more = {}, ...kids) {
    const b = el('button', { type: 'button', className: name, ...more }, ...kids);
    b.dataset.key = key;
    b.addEventListener('click', run);
    return b;
  }

  // --- A home ---

  homeKey(o) {
    const { homes, player, survival } = this.game;
    return [homes.people.members.map((p) => [p.id, p.home]), homes.linked(o).map((b) => [b.id, b.slots.filter(Boolean).length, shared(b)]), this.restOf(o)?.off, player.hunger < 15, survival.animals.list.length];
  }

  restOf(o) { return structureOptions(this.game, o).find((x) => x.id === 'rest'); }

  /** Rest, residents, upgrade and stores in one row; what is pressed opens below it. */
  home(o, plan) {
    const { homes, hud } = this.game;
    const rest = this.restOf(o);
    const near = homes.linked(o);
    const part = (id, icon, name, note) => {
      const b = this.button(`part-${id}`, 'wood homeAct', () => { this.part = this.part === id ? null : id; this.choosing = false; this.draw(o); }, {}, hud.icon(icon), el('b', { textContent: name }), el('small', { textContent: note }));
      b.setAttribute('aria-expanded', this.part === id);
      return b;
    };
    const row = el('div', { className: 'homeActs' },
      this.button('rest', 'wood homeAct', () => {
        const now = this.restOf(o);
        if (now.off) hud.toast(now.off);
        else now.run();
        this.draw(o);
      }, { title: rest.off || rest.note }, hud.icon('ui_night'), el('b', { textContent: 'Rest' }), el('small', { textContent: rest.off ? 'Not now' : rest.label.replace('Rest ', '') })),
      part('folk', 'ui_people', 'Residents', `${homes.residents(o).length} of ${bedsOf(o)}`),
      part('better', 'hammer', 'Upgrade', plan ? (plan.why ? `To Lv.${plan.next.level}` : 'Ready') : 'Best level'),
      part('stores', 'timberchest', 'Stores', near.length ? `${near.length} close by` : 'None near'));
    const below = this.part === 'folk' ? this.folkOf(o) : this.part === 'better' ? this.preview(o, plan) : this.part === 'stores' ? this.storesOf(o, near) : healthOf(o) < 1 ? this.preview(o, null).slice(1, 2) : [];
    return [row, el('p', { className: 'buildNote', textContent: `${homes.about(o)}.` }), ...below];
  }

  /** Everyone, those who live here first. A press moves them in or out. */
  folkOf(o) {
    const { homes, hud, crafting } = this.game;
    const { leadId, members } = homes.people;
    const rows = [...members].sort((a, b) => (b.home === o.id) - (a.home === o.id) || a.id - b.id).map((p) => {
      const on = p.home === o.id;
      const other = homes.homeOf(p);
      const b = this.button(`folk-${p.id}`, 'wood buildHand', () => {
        if (on) homes.evict(p);
        else {
          const why = homes.assign(p, o);
          if (why) hud.toast(why);
        }
        this.draw(o);
      }, {}, this.game.familyPanel.face(p), el('span', {}, el('b', { textContent: p.id === leadId ? 'You' : p.character.name }),
        el('small', { textContent: on ? `Lives here${p.job ? `, ${jobName(p.job, crafting.era).toLowerCase()}` : ''}` : other ? `In the ${ITEMS[other.type].name.toLowerCase()}` : 'No bed yet' })), el('i', { textContent: on ? '✓' : '' }));
      b.setAttribute('aria-pressed', on);
      return b;
    });
    return [el('div', { className: 'buildHands' }, ...rows), el('p', { className: 'buildNote', textContent: 'Partners and small children move together if there is room.' })];
  }

  storesOf(o, near) {
    const { hud, bag, world } = this.game;
    if (!near.length) return [el('p', { className: 'buildNote', textContent: 'Put a basket, a chest or a granary near this house, and you can open it from here.' })];
    return [el('div', { className: 'buildHands' }, ...near.slice(0, 8).map((b) => this.button(`store-${b.id}`, 'wood buildHand', () => bag.toggle(true, b, o), {}, hud.icon(b.type), el('span', {},
      el('b', { textContent: ITEMS[b.type].name }), el('small', { textContent: [`${b.slots.filter(Boolean).length} of ${b.slots.length} places`, storeText(b.type, keepsOf(world, b))].filter(Boolean).join(', ') })), el('i'))))];
  }

  // --- While work goes on ---

  working(o, { paused, why, names }) {
    const bar = el('div', { className: 'buildBar', id: 'buildBar' }, el('b', { id: 'buildShare' }));
    const head = el('div', { className: 'buildHead' }, this.game.hud.icon('hammer'), el('span', { textContent: o.state === 'upgrading' ? `Upgrade to ${ITEMS[o.upgradeTargetId].name.toLowerCase()}, Lv.${levelOf(o) + 1}` : 'Under construction' }), el('b', { id: 'buildClock' }));
    const text = paused ? `Paused: ${why === 'No Builder' ? 'assign a builder' : why.replace(/^Stand/, 'stand')}` : `At work: ${names.join(', ')}`;
    const out = [head, bar, el('p', { className: paused ? 'buildNote warn' : 'buildNote', textContent: text }), this.assign(o)];
    if (this.choosing) out.push(this.people(o));
    if (this.game.sandbox?.open || this.game.buildings.qa.instant) out.push(this.button('instant', 'wood', () => this.game.buildings.finish(o), { textContent: 'QA: Instant Build/Upgrade' }));
    return out;
  }

  /** The button that opens the list of people. */
  assign(o) {
    const { people } = this.game.buildings;
    const ids = isWorkedOn(o) ? o.assignedNpcs : [this.chosen ?? this.folk.find(({ p, busy }) => p.job === 'builder' && !busy)?.p.id ?? people.leadId];
    const crew = ids.map((id) => people.byId(id)).filter(Boolean);
    const face = crew[0] ? this.game.familyPanel.face(crew[0]) : this.game.hud.icon('ui_people');
    return this.button('assign', 'wood buildAssign', () => { this.choosing = !this.choosing; this.draw(o); }, { ariaExpanded: this.choosing },
      face, el('span', {}, el('b', { textContent: 'Assign Builder' }), el('small', { textContent: crew.length ? crew.map((p) => this.nameOf(p)).join(', ') : 'Nobody yet' })));
  }

  nameOf(p) {
    if (p.id === this.game.buildings.people.leadId) return 'You';
    return p.job === 'builder' ? `${p.character.name} (Builder)` : p.character.name;
  }

  people(o) {
    const { buildings, civilization, crafting } = this.game;
    const work = isWorkedOn(o);
    const { leadId, lead } = buildings.people;
    const rows = [{ p: lead, busy: buildings.siteOf(leadId) }, ...this.folk].sort((a, b) => (b.p.job === 'builder' && b.p.id !== leadId) - (a.p.job === 'builder' && a.p.id !== leadId));
    const list = rows.map(({ p, busy }) => {
      const on = work ? o.assignedNpcs.includes(p.id) : this.chosen === p.id;
      const mine = p.id === leadId;
      const note = busy && busy !== o ? `Builds: ${ITEMS[typeOf(busy)].name.toLowerCase()}` : buildings.excuse(p) ? `Now ${buildings.excuse(p)}` : mine ? 'Stand beside it to build' : p.job ? jobName(p.job, crafting.era) : 'At home';
      const b = this.button(`npc-${p.id}`, `wood buildHand${p.job === 'builder' && !mine ? ' builder' : ''}`, () => {
        if (!work) this.chosen = on ? null : p.id;
        else if (on) {
          civilization.unassignVillager(p.id);
          o.byHand = true; // nobody else steps in by themselves
        } else if (!civilization.assignVillagerToBuild(p.id, o.id)) this.game.hud.toast('Four builders are enough for one site');
        this.draw(o);
      }, {}, this.game.familyPanel.face(p), el('span', {}, el('b', { textContent: mine ? 'You' : p.character.name }), el('small', { textContent: `${note}. Skill ${Math.round(skillOf(p, 'builder'))}` })), el('i', { textContent: on ? '✓' : '' }));
      b.setAttribute('aria-pressed', on);
      return b;
    });
    if (rows.length < 2) list.push(el('p', { className: 'buildNote', textContent: 'Bring survivors home, then they can build for you.' }));
    return el('div', { className: 'buildHands' }, ...list);
  }

  // --- What comes next ---

  preview(o, plan) {
    const { game } = this;
    const now = statsOf(o);
    const { era } = game.crafting;
    const picture = (type) => game.hud.icon(lookOf(type, era));
    const health = healthOf(o);
    const mend = health < 1 ? [this.button('mend', 'wood', () => {
      if (!game.inventory.take('firewood', 3)) return void game.hud.toast('Needs 3 firewood');
      game.buildings.mend(o);
      game.audio.play('hammer', o);
      this.draw(o);
    }, { textContent: `Mend it: ${Math.round(health * 100)}% left. Uses 3 firewood` })] : [];
    const stats = (next) => el('dl', { className: 'buildStats' }, ...ROWS.flatMap(([name, of]) => {
      const [a, b] = [of(now), next && of(next)];
      if (!a && !b) return [];
      const dd = el('dd', {}, `${a || 'None'}`);
      if (next && a !== b) dd.append(el('span', { textContent: ' → ', ariaLabel: ' to ' }), el('b', { textContent: `${b || 'None'}` }));
      return [el('dt', { textContent: name }), dd];
    }));
    if (!plan) return [stats(null), ...mend, el('p', { className: 'buildNote', textContent: defOf(o).maxLevel > 1 ? 'This is the highest level.' : 'This building has only one level.' })];
    const { next, parts, rule, met, why } = plan;
    const up = this.button('upgrade', `wood buildUp${why ? '' : ' ready'}`, () => {
      const bad = game.buildings.triggerUpgrade(o.id, this.chosen);
      if (bad) return void game.hud.toast(bad);
      this.choosing = false;
      game.audio.play('hammer', o);
      this.draw(o);
    }, { disabled: !!why }, el('b', { textContent: `Upgrade (${clockText(next.upgrade.seconds)})` }), el('small', { textContent: why || 'Everything is ready' }));
    return [
      el('div', { className: 'buildSteps' }, el('figure', {}, picture(typeOf(o)), el('figcaption', { textContent: `Lv.${levelOf(o)}` })), el('i', { ariaHidden: 'true', textContent: '➜' }), el('figure', {}, picture(next.type), el('figcaption', { textContent: `${next.name} (Lv.${next.level})` }))),
      stats(next), ...mend,
      el('ul', { className: 'buildCost' }, ...parts.map(({ item, need, have }) => {
        const ok = have >= need;
        return el('li', { className: ok ? 'ok' : 'short' }, game.hud.icon(item), el('span', { textContent: ITEMS[item].name }), el('b', { textContent: `${Math.min(have, 999)}/${need} ${ok ? '✓' : '✗'}` }));
      })),
      el('div', { className: 'buildActs' }, this.assign(o), up),
      ...(this.choosing ? [this.people(o)] : []),
      el('p', { className: met ? 'buildNote' : 'buildNote warn', textContent: `Required: ${rule}${met ? ' ✓' : ''}` }),
    ];
  }
}
