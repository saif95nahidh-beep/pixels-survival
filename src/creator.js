// The character and starting gear screen, shown before Day 1.
// It edits a draft (look, name, trait, wardrobe) and hands the result to
// game.setCharacter(). The preview draws the very frames the player will use.
import { GARMENTS, SLOTS, STARTING_MATERIALS, TRAITS, Wardrobe, outfitStats } from './garments.js';
import { ITEMS } from './items.js';
import { BEARDS, BODIES, BUILDS, DEFAULT_LOOK, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, cleanLook, composeSurvivor } from './survivor.js';
import { paintRockWall } from './terrainArt.js';

const $ = (id) => document.getElementById(id);
const NAMES = ['Grok', 'Aru', 'Borrin', 'Cala', 'Dunna', 'Eshe', 'Fenn', 'Garo', 'Hesta', 'Iwo', 'Juna', 'Korr', 'Lumi', 'Mako', 'Nara', 'Oska', 'Pell', 'Runa', 'Saru', 'Tavi', 'Ulfa', 'Vek', 'Wren', 'Yara', 'Zeb'];
const VIEWS = ['front', 'right', 'back', 'left'];
const STATS = { warmth: 'Warmth', armor: 'Armor', agility: 'Agility' };
const STATUS = { worn: 'Wearing', made: 'Made', craftable: 'Craftable', short: 'Needs more' };
const BEGIN = { new: 'Begin survival (Day 1)', continue: 'Continue survival', edit: 'Save changes', next: 'Take over the camp' };
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

/** Small element builder. Text is always set as text, never as markup. */
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'on') e.addEventListener('click', v);
    else if (k in e && k !== 'role') e[k] = v;
    else e.setAttribute(k, v);
  }
  if (tag === 'button') e.type = 'button';
  e.append(...children);
  return e;
}

export class Creator {
  constructor(game, sprites) {
    this.game = game;
    this.mat = sprites.art;
    this.isOpen = false;
    this.root = $('creator');
    this.view = 0;
    this.walking = false;
    this.chosen = 'furVest';

    $('cTurnL').addEventListener('click', () => this.turn(-1));
    $('cTurnR').addEventListener('click', () => this.turn(1));
    $('cStage').addEventListener('click', () => this.turn(1));
    $('cWalk').addEventListener('click', () => {
      this.walking = !this.walking;
      $('cWalk').setAttribute('aria-pressed', this.walking);
    });
    $('cDice').append(game.hud.icon('ui_dice'));
    $('cDice').addEventListener('click', () => { $('cName').value = this.randomName(); });
    $('cName').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
    $('cBegin').prepend(game.hud.icon('ui_warm'));
    $('cBegin').addEventListener('click', () => this.finish());
    $('cBack').addEventListener('click', () => this.game.menu?.back());
    for (const b of $('cTabs').children) b.addEventListener('click', () => this.showTab(b.dataset.tab));
  }

  randomName() {
    const others = NAMES.filter((n) => n !== $('cName').value);
    return others[Math.floor(Math.random() * others.length)];
  }

  /** from: a character to start from, or nothing for the default survivor. */
  open(mode, from) {
    this.mode = mode;
    $('cBack').hidden = mode !== 'new'; // everywhere else there is a game that goes on
    this.legacy = from?.legacy;
    this.look = from ? cleanLook(from.look) : { ...DEFAULT_LOOK };
    this.wardrobe = new Wardrobe(from ?? { made: ['fiberTunic', 'barkSandals'], outfit: { torso: 'fiberTunic', feet: 'barkSandals' } }, from?.trait ?? 'hunter');
    $('cName').value = from?.name ?? this.randomName();
    $('cBegin').lastElementChild.textContent = BEGIN[mode];
    this.view = 0;
    this.isOpen = true;
    this.root.hidden = false;
    this.wall ??= paintRockWall().toDataURL();
    this.root.style.setProperty('--wall', `url(${this.wall})`);
    this.game.input.clear();
    this.showTab('look');
    this.refresh();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame((t) => this.animate(t));
  }

  /** Away without a survivor: back to the title screen. */
  close() {
    this.isOpen = false;
    this.root.hidden = true;
    cancelAnimationFrame(this.raf);
  }

  finish() {
    const name = $('cName').value.trim() || this.randomName();
    const { outfit, made, sewn, trait, leftovers } = this.wardrobe;
    this.close();
    document.activeElement?.blur?.();
    this.game.setCharacter({ name, look: this.look, trait, outfit, made, sewn, ...(this.legacy && { legacy: this.legacy }) }, leftovers, this.mode);
  }

  showTab(tab) {
    this.root.dataset.tab = tab;
    for (const b of $('cTabs').children) b.setAttribute('aria-pressed', b.dataset.tab === tab);
  }

  turn(dir) {
    this.view = (this.view + dir + 4) % 4;
  }

  // --- Preview --------------------------------------------------------------

  animate(t) {
    if (!this.isOpen) return;
    this.raf = requestAnimationFrame((n) => this.animate(n));
    const facing = VIEWS[this.view];
    const side = facing === 'left' || facing === 'right';
    const step = Math.floor(t / 190) % 4;
    let pose = side ? 'side' : facing;
    if (this.walking && step % 2 === 0) pose = side ? (step ? 'walk2' : 'walk0') : `${facing}_step${step / 2}`;
    const key = pose + facing + this.version;
    if (key === this.drawn) return;
    this.drawn = key;
    const c = $('cStage').getContext('2d');
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, 96, 104);
    for (let r = 8; r > 0; r--) { // woven mat
      c.fillStyle = ['#5f4526', '#c39a5c', '#94703c', '#b88d50'][r === 8 ? 0 : (r % 3) + 1];
      for (let y = -r * 1.5; y < r * 1.5; y++) {
        const half = Math.round(Math.sqrt(1 - ((y + 0.5) / (r * 1.5)) ** 2) * r * 5.4);
        c.fillRect(48 - half, 90 + Math.round(y), half * 2, 1);
      }
    }
    c.fillStyle = 'rgba(40,24,12,.4)';
    c.fillRect(33, 89, 30, 5);
    c.fillRect(36, 87, 24, 9);
    const f = this.art[pose][0];
    c.save();
    if (facing === 'left') {
      c.translate(96, 0);
      c.scale(-1, 1);
    }
    c.drawImage(f.img, Math.round(48 - f.w / 2), 94 - f.h + f.foot);
    c.restore();
  }

  // --- Controls -------------------------------------------------------------

  refresh() {
    this.art = composeSurvivor(this.look, this.wardrobe.outfit);
    this.version = (this.version ?? 0) + 1;
    // Rebuilding the buttons would drop keyboard focus, so put it back.
    const focus = document.activeElement?.dataset?.key;
    this.drawBodies();
    this.drawOptions();
    this.drawSlots();
    this.drawGarments();
    this.drawDetails();
    this.drawTraits();
    if (focus) this.root.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  key(e, key) {
    e.dataset.key = key;
    return e;
  }

  setLook(change) {
    Object.assign(this.look, change);
    this.refresh();
  }

  drawBodies() {
    const presets = { male: { hair: 0, beard: 1 }, female: { hair: 4, beard: 0 }, custom: {} };
    $('cBodies').replaceChildren(...Object.entries(BODIES).map(([id, b]) => this.key(el('button', {
      className: 'wood9', 'aria-pressed': this.look.body === id,
      on: () => this.look.body === id || this.setLook({ body: id, ...presets[id] }),
    }, this.game.hud.icon(`ui_${id}`), b.name), `body-${id}`)));
    const stats = outfitStats(this.wardrobe.outfit);
    $('cStats').replaceChildren(...Object.entries(STATS).map(([k, name]) => el('span', { 'aria-label': `${name} ${signed(stats[k])}`, title: name }, this.game.hud.icon(`ui_${k}`), signed(stats[k]))));
  }

  /** One row: title, previous, value, next, and swatches if the choices are colours. */
  option(title, key, names, index, pick, colors) {
    const go = (d) => pick((index + d + names.length) % names.length);
    const row = el('div', { className: 'option', role: 'group', 'aria-label': title },
      el('h3', {}, title),
      this.key(el('button', { className: 'step', 'aria-label': `Previous ${title.toLowerCase()}`, on: () => go(-1) }, '◀'), `${key}-prev`),
      el('output', {}, names[index], colors ? '' : el('small', {}, `${index + 1} of ${names.length}`)),
      this.key(el('button', { className: 'step', 'aria-label': `Next ${title.toLowerCase()}`, on: () => go(1) }, '▶'), `${key}-next`));
    if (colors) {
      row.append(el('div', { className: 'swatches' }, ...colors.map((c, i) => {
        const b = el('button', { 'aria-label': names[i], 'aria-pressed': i === index, on: () => pick(i) });
        b.style.setProperty('--c', `rgb(${c.join(',')})`);
        return this.key(b, `${key}-${i}`);
      })));
    }
    return row;
  }

  drawOptions() {
    const { look } = this;
    const listed = (title, key, list, colorAt) => this.option(title, key, list.map((e) => e.name), list.findIndex((e) => e.id === look[key]),
      (i) => this.setLook({ [key]: list[i].id }), colorAt && list.map((e) => e.ramp[colorAt]));
    $('cOptions').replaceChildren(
      listed('Skin tone', 'skin', SKIN_TONES, 2),
      this.option('Hair style', 'hair', HAIR_STYLES, look.hair, (i) => this.setLook({ hair: i })),
      listed('Hair color', 'hairColor', HAIR_COLORS, 2),
      this.option('Beard', 'beard', BEARDS, look.beard, (i) => this.setLook({ beard: i })),
      listed('Body build', 'build', BUILDS),
    );
  }

  drawSlots() {
    const { outfit } = this.wardrobe;
    $('cSlots').replaceChildren(...SLOTS.map((s) => {
      const id = outfit[s.id];
      const fits = Object.keys(GARMENTS).find((g) => GARMENTS[g].slot === s.id);
      const box = el('span', { className: 'box' });
      if (id) box.append(this.game.hud.icon(id));
      else if (s.id === 'torso') box.append(this.game.hud.icon('hideWrap'));
      return this.key(el('button', { className: 'wornSlot', on: () => this.choose(id ?? fits) }, box,
        el('span', {}, el('b', {}, s.name), id ? GARMENTS[id].name : s.empty)), `slot-${s.id}`);
    }));
    $('cMaterials').replaceChildren(el('b', {}, 'Materials left'), ...Object.keys(STARTING_MATERIALS).map((item) => {
      const n = this.wardrobe.left(item);
      return el('span', { 'aria-label': `${ITEMS[item].name}: ${n}`, title: ITEMS[item].name, className: n ? '' : 'none' }, this.game.hud.icon(item), String(n));
    }));
  }

  drawGarments() {
    $('cGarments').replaceChildren(...Object.entries(GARMENTS).filter(([id, g]) => !g.later || this.wardrobe.made.includes(id)).map(([id, g]) => {
      const status = this.wardrobe.status(id);
      return this.key(el('button', { className: `garment ${status}`, 'aria-pressed': this.chosen === id, on: () => this.choose(id) },
        el('span', { className: 'box' }, this.game.hud.icon(id)), el('b', {}, g.name), el('small', {}, STATUS[status])), `garment-${id}`);
    }));
  }

  choose(id) {
    this.chosen = id;
    this.refresh();
  }

  drawDetails() {
    const id = this.chosen;
    const g = GARMENTS[id];
    const w = this.wardrobe;
    const status = w.status(id);
    const act = (fn) => () => {
      fn();
      this.refresh();
    };
    const made = status === 'worn' || status === 'made';
    const main = {
      craftable: ['Craft & wear', () => w.wear(id)],
      made: ['Wear', () => w.wear(id)],
      worn: ['Take off', () => w.takeOff(id)],
      short: ['Craft & wear', () => {}],
    }[status];
    const slotName = SLOTS.find((s) => s.id === g.slot).name;
    $('cDetailsBody').replaceChildren(
      el('div', { className: 'about' }, el('span', { className: 'box' }, this.game.hud.icon(id)),
        el('div', {}, el('h2', {}, g.name), el('small', {}, `${slotName}, tier 1 clothing`))),
      el('p', {}, g.text),
      el('dl', {}, ...Object.entries(STATS).map(([k, name]) => el('div', {}, el('dt', {}, this.game.hud.icon(`ui_${k}`), name),
        el('dd', { className: g[k] > 0 ? 'plus' : g[k] < 0 ? 'minus' : '' }, signed(g[k]))))),
      el('h3', {}, made ? 'Made from' : 'Materials needed'),
      el('div', { className: 'costs' }, ...Object.entries(g.needs).map(([item, n]) => {
        const have = w.left(item);
        const ok = made || have >= n;
        return el('span', { className: ok ? 'ok' : 'short', 'aria-label': made ? `${n} ${ITEMS[item].name}` : `${ITEMS[item].name}: have ${have}, need ${n}` },
          el('span', { className: 'box' }, this.game.hud.icon(item)), made ? `${n}` : `${have} / ${n}`);
      })),
      el('div', { className: 'actions' },
        this.key(el('button', { className: status === 'worn' ? 'wood9' : 'green9', disabled: status === 'short', on: act(main[1]) }, main[0]), 'act-main'),
        ...(made ? [this.key(el('button', { className: 'wood9', on: act(() => w.unmake(id)) }, 'Take apart'), 'act-unmake')] : [])),
    );
  }

  drawTraits() {
    $('cTraitList').replaceChildren(...Object.entries(TRAITS).map(([id, t]) => this.key(el('button', {
      className: 'wood9', 'aria-pressed': this.wardrobe.trait === id,
      on: () => {
        const undone = this.wardrobe.setTrait(id);
        if (undone.length) this.game.hud.toast(`Not enough materials now. Took apart: ${undone.map((g) => GARMENTS[g].name).join(', ')}`);
        this.refresh();
      },
    }, el('b', {}, t.name), el('small', {}, t.short)), `trait-${id}`)));
    $('cTraitText').textContent = TRAITS[this.wardrobe.trait].text;
  }
}
