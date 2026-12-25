// Heads-up display: bars, clock, hotbar, buttons, messages.
// It only touches the DOM when a shown value changes.
import { HOTBAR_SLOTS } from './config.js';
import { GARMENTS } from './garments.js';
import { RESEARCH } from './ages.js';
import { ERAS } from './recipes.js';
import { roman } from './people.js';
import { ITEMS, stampOf } from './items.js';
import { highlightsOf } from './unlocks.js';
import { framesOf, makeCanvas } from './sprites.js';

/** The house that stands for each age. */
export const AGE_ICONS = ['leanto', 'house1', 'palisadegate', 'house3', 'castle', 'caravel', 'locomotive', 'house7'];

const $ = (id) => document.getElementById(id);

const PET_ICONS = { dog: 'dogsit', cat: 'cat_sit', owl: 'owl_sit' };

export class Hud {
  constructor(game, sprites) {
    this.game = game;
    this.art = sprites.art;
    this.shown = {};

    for (const el of document.querySelectorAll('[data-icon]')) el.prepend(this.icon(el.dataset.icon));
    $('slots').append(...Array.from({ length: HOTBAR_SLOTS }, (_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot';
      b.addEventListener('click', () => (game.bag.isOpen ? game.bag.tap(game.inventory.slots, i) : game.inventory.selected === i ? game.useHeld() : game.select(i)));
      return b;
    }));
    // A tap acts once; holding it works on along the way.
    $('act').addEventListener('click', () => (game.input.worked ? null : game.act()));
    $('act').addEventListener('pointerdown', () => Object.assign(game.input, { acting: true, worked: false }));
    for (const kind of ['pointerup', 'pointercancel', 'pointerleave']) $('act').addEventListener(kind, () => { game.input.acting = false; });
    $('zoomIn').addEventListener('click', () => game.camera.zoomStep(1));
    $('zoomOut').addEventListener('click', () => game.camera.zoomStep(-1));
    $('sound').addEventListener('click', () => this.toggleSound());
    this.showSound();
    $('respawn').addEventListener('click', () => game.respawn());
  }

  toggleSound() {
    const { audio } = this.game;
    audio.set({ muted: !audio.muted });
    this.showSound();
    this.toast(audio.muted ? 'Sound off' : 'Sound on');
  }

  showSound() {
    const { muted } = this.game.audio;
    $('sound').setAttribute('aria-pressed', !muted);
    $('sound').setAttribute('aria-label', `Sound is ${muted ? 'off' : 'on'} (V)`);
    this.game.gamePanel?.show();
    $('soundWaves').setAttribute('d', muted ? 'M11 5l4 5M15 5l-4 5' : 'M11 5v5M13 3v9');
  }

  /** A crisp copy of one atlas sprite, for use in the page. */
  icon(name) {
    const s = framesOf(this.art, ITEMS[name]?.icon ?? GARMENTS[name]?.icon ?? name)[0];
    const c = makeCanvas(s.w, s.h);
    c.className = 'icon';
    c.setAttribute('aria-hidden', 'true');
    c.getContext('2d').drawImage(s.img, s.sx, s.sy, s.w, s.h, 0, 0, s.w, s.h);
    return c;
  }

  changed(key, value) {
    if (this.shown[key] === value) return false;
    this.shown[key] = value;
    return true;
  }

  update() {
    const { player, clock, inventory } = this.game;
    for (const stat of ['health', 'warmth', 'hunger', 'stamina', 'thirst']) {
      const v = Math.ceil(player[stat]);
      if (!this.changed(stat, v)) continue;
      const bar = $(stat);
      bar.style.setProperty('--v', `${v}%`);
      bar.setAttribute('aria-valuenow', v);
      bar.classList.toggle('low', v <= 25);
    }
    const dry = player.thirst < 99 || this.game.survival.ground.hot > 0.25; // only the desert makes thirsty
    if (this.changed('dry', dry)) $('thirstRow').hidden = !dry;
    if (this.changed('phase', clock.phase)) {
      const icon = { Dawn: 'ui_evening', Day: 'ui_day', Evening: 'ui_evening', Night: 'ui_night' }[clock.phase];
      $('clockIcon').replaceChildren(this.icon(icon));
    }
    if (this.changed('day', clock.day)) $('dayLabel').textContent = `Day ${clock.day} •`;
    const { time } = clock;
    if (this.changed('time', time)) $('timeLabel').textContent = time;
    const { name } = this.game.survival.seasons.now;
    if (this.changed('season', name)) $('seasonLabel').textContent = name;

    const bag = stampOf(inventory.slots, inventory.selected);
    if (this.changed('bag', bag)) {
      this.drawSlots();
      if (this.game.bag.isOpen) this.game.bag.draw();
    }
    const pets = this.game.herd.pets.list.slice(0, 6);
    if (this.changed('pets', pets.map((a) => `${a.id}${a.kind}${Math.round(a.loyal * 24)}`).join())) {
      $('pets').hidden = !pets.length;
      $('pets').replaceChildren(...pets.map((a) => {
        const b = document.createElement('button');
        b.type = 'button';
        const bar = document.createElement('i');
        bar.style.setProperty('--v', `${Math.round(a.loyal * 100)}%`);
        b.className = this.game.herd.pets.obeys(a) ? '' : 'low';
        b.setAttribute('aria-label', `Your ${a.kind}, loyalty ${Math.round(a.loyal * 100)}%`);
        b.append(this.icon(PET_ICONS[a.kind]), bar);
        b.addEventListener('click', () => this.game.openPet(a));
        return b;
      }));
    }
    const { status } = this.game.survival;
    if (this.changed('status', status)) $('status').textContent = status;
    const hint = this.game.actionLabel();
    if (this.changed('hint', hint)) {
      $('hint').hidden = !hint;
      $('hintText').textContent = hint ?? '';
      $('act').classList.toggle('ready', !!hint);
    }
    const { people } = this.game.villagers;
    const { era } = this.game.crafting;
    if (this.changed('generation', people.generation)) $('generation').textContent = `Gen ${roman(people.generation)} •`;
    const cap = this.game.homes?.popCap ?? 0;
    const pop = `Pop ${Math.max(1, people.members.length)}${cap ? `/${cap}` : ''}`;
    if (this.changed('population', pop)) $('population').textContent = pop;
    if (this.changed('era', era)) {
      $('eraBadge').dataset.age = era;
      $('eraName').textContent = ERAS[era].name;
      $('eraIcon').replaceChildren(this.icon(AGE_ICONS[era]));
    }
    const { progress } = this.game;
    if (this.changed('points', progress.points)) $('ages').classList.toggle('news', progress.points > 3 && RESEARCH.some((r) => !progress.bar(r)));
    const lost = player.dead && !this.game.heirPanel.isOpen;
    if (this.changed('dead', lost)) {
      $('death').hidden = !lost;
      const { lead } = people;
      $('deathText').textContent = lead?.age >= lead?.span + this.game.progress.years ? `${player.name} lived a long life of ${Math.floor(lead.age)} years, but there is nobody to follow. Find people, marry and raise children, and the settlement lives on.` : 'Keep warm at night, eat before the hunger bar runs out, and carry water into the desert.';
      $('respawn').textContent = lead?.age >= lead?.span + this.game.progress.years ? 'Someone finds the camp' : 'Return to camp';
      $('deathTitle').textContent = `${player.name} did not survive`;
    }
  }

  drawSlots() {
    const { slots, selected } = this.game.inventory;
    [...$('slots').children].forEach((b, i) => {
      const s = slots[i];
      b.replaceChildren();
      if (s) {
        const n = document.createElement('span');
        n.textContent = s.n;
        b.append(this.icon(s.item), n);
        const { uses, holds } = ITEMS[s.item];
        if (holds || s.used) {
          const share = holds ? (s.water ?? 0) / holds : 1 - s.used / uses;
          const bar = document.createElement('i');
          bar.className = holds ? 'wet' : share < 0.2 ? 'low' : '';
          bar.style.setProperty('--v', `${Math.round(share * 100)}%`);
          b.append(bar);
        }
      }
      b.setAttribute('aria-pressed', i === selected);
      b.setAttribute('aria-label', `Slot ${i + 1}: ${s ? `${s.n} ${ITEMS[s.item].name}` : 'empty'}`);
    });
  }

  /** A red flash at the edges of the screen. */
  hurt() {
    const v = $('vignette');
    v.classList.remove('hurt');
    void v.offsetWidth; // restarts the animation
    v.classList.add('hurt');
  }

  /** A banner across the screen when an age begins. */
  newAge(era) {
    const el = $('newAge');
    const i = ERAS.indexOf(era);
    el.dataset.age = i;
    el.replaceChildren(this.icon(AGE_ICONS[i]), Object.assign(document.createElement('small'), { textContent: 'A new age begins' }), Object.assign(document.createElement('b'), { textContent: era.name }), Object.assign(document.createElement('small'), { textContent: 'You can now make' }), Object.assign(document.createElement('div'), { className: 'brings' }));
    el.lastChild.append(...highlightsOf(i).map((r) => this.icon(r.makes)));
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth; // restarts the animation
    el.style.animation = '';
    clearTimeout(this.ageTimer);
    this.ageTimer = setTimeout(() => { el.hidden = true; }, 4200);
  }

  toast(text, seconds = 1.8) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), seconds * 1000);
  }
}
