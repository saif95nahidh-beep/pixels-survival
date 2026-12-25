// What one sees of the guided goals: a small pill under the clock with the goal of the moment,
// a drawer with all chapters, and the place the arrow on the small map points at.
import { typeOf } from './buildings.js';
import { TILE } from './config.js';
import { ITEMS } from './items.js';
import { OBJECTS } from './objects.js';
import { recipeName } from './crafting.js';
import { ERAS } from './recipes.js';
import { CHAPTERS, stepsOf } from './quests.js';

const KEY = 'pixels-survival-goals'; // how the pill and the language were left on this device
const LOOK = 1.5; // seconds between two looks for the place of a goal
const CLOSE = 90; // px: near enough to need no arrow
const WORDS = {
  en: { goals: 'Goals', chapter: 'Chapter', age: 'Age', ended: 'Chapter complete', later: 'Opens after the chapter before it', all: 'All chapters complete', points: 'points', plan: 'Plan', steps: 'steps', way: ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'], other: 'عربي' },
  ar: { goals: 'الأهداف', chapter: 'الفصل', age: 'العصر', ended: 'اكتمل الفصل', later: 'يُفتح بعد إكمال الفصل السابق', all: 'اكتملت كل الفصول', points: 'نقاط', plan: 'مخطط', steps: 'خطوة', way: ['شرقًا', 'جنوب شرق', 'جنوبًا', 'جنوب غرب', 'غربًا', 'شمال غرب', 'شمالًا', 'شمال شرق'], other: 'English' },
};
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const nearest = (list, { x, y }) => list.reduce((best, o) => (!best || Math.hypot(o.x - x, o.y - y) < Math.hypot(best.x - x, best.y - y) ? o : best), null);

/** The nearest bank: goes down the distance to the river, a few long strides at a time. */
export function riverFrom(gen, x, y) {
  for (let k = 0; k < 6; k++) {
    const d = gen.riverDistance(x, y);
    if (d < 40) return { x, y };
    if (!Number.isFinite(d)) return null;
    let best = null;
    for (let a = 0; a < 24; a++) {
      const p = { x: x + Math.cos((a / 24) * 6.2832) * d, y: y + Math.sin((a / 24) * 6.2832) * d };
      p.d = gen.riverDistance(p.x, p.y);
      if (!best || p.d < best.d) best = p;
    }
    [x, y] = [best.x, best.y];
  }
  return { x, y };
}

/** Where a goal takes place. */
const WHERE = {
  fire: ({ world, player }) => nearest(world.fires, player) ?? world.gen.camp,
  camp: ({ world }) => world.gen.camp,
  home: ({ villagers, world }) => (villagers.home?.type ? villagers.home : world.gen.camp),
  river: ({ world, player }) => riverFrom(world.gen, player.x, player.y),
  smoke: ({ places, player }) => places.around(player.x, player.y, 12000, 'lost')[0] ?? null,
  trader: ({ trader, villagers, world }) => (trader.state === 'here' || trader.state === 'coming' ? trader : WHERE.home({ villagers, world })),
  folk: ({ villagers, player }) => nearest(villagers.people.members.filter((p) => p.id !== villagers.people.leadId), player),
  forge: ({ world, player, villagers }) => nearest(world.placed.filter((o) => OBJECTS[o.type].station === 'forge'), player) ?? WHERE.home({ villagers, world }),
};

export class QuestPanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.tab = 0;
    this.target = null; // for the small map: {x, y}
    this.wait = this.look = 0;
    let kept = {};
    try { kept = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* the usual then */ }
    this.small = kept.small === true;
    this.lang = WORDS[kept.lang] ? kept.lang : /^ar\b/i.test(navigator.language ?? '') ? 'ar' : 'en';
    $('questHead').addEventListener('click', () => this.toggle());
    $('questFold').addEventListener('click', () => this.set({ small: !this.small }));
    $('goalsClose').addEventListener('click', () => this.toggle(false));
    $('goalsLang').addEventListener('click', () => this.set({ lang: this.lang === 'en' ? 'ar' : 'en' }));
    $('goalsTabs').append(...[...CHAPTERS, { icon: 'ui_research' }].map((c, i) => {
      const b = el('button', { type: 'button', className: 'wood' }, game.hud.icon(c.icon), el('span'));
      b.addEventListener('click', () => { this.tab = i; this.refresh(); });
      return b;
    }));
  }

  get words() { return WORDS[this.lang]; }

  say(t) { return this.lang === 'ar' ? t.ar ?? t.text ?? t.name : t.text ?? t.name; }

  set(props) {
    Object.assign(this, props);
    try { localStorage.setItem(KEY, JSON.stringify({ small: this.small, lang: this.lang })); } catch { /* until the page closes */ }
    this.refresh();
  }

  toggle(open = !this.isOpen) {
    if (open === this.isOpen) return;
    if (open) {
      this.game.closePanels(this);
      const { chapter } = this.game.quests;
      this.tab = chapter ? CHAPTERS.indexOf(chapter) : CHAPTERS.length;
      $('goalsPanel').style.setProperty('--goalsTop', `${Math.round($('quests').getBoundingClientRect().bottom) + 6}px`);
    }
    this.isOpen = open;
    $('goalsPanel').hidden = !open;
    $('questHead').setAttribute('aria-expanded', open);
    this.refresh();
  }

  refresh() {
    this.shown = this.listed = '';
    this.wait = this.look = 0;
    this.update(0);
  }

  update(dt) {
    if ((this.look -= dt) <= 0) {
      this.look = LOOK;
      this.target = this.find();
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.3;
    this.pill();
    if (this.isOpen) this.list();
  }

  /** The place of the goal of the moment, unless the player is there. */
  find() {
    const { quests, player, survival } = this.game;
    const { active } = quests;
    if (!active || survival.inCave || !player.character) return null;
    const at = WHERE[active.part.at ?? active.step.at]?.(this.game);
    return at && Math.hypot(at.x - player.x, at.y - player.y) > CLOSE ? { x: at.x, y: at.y } : null;
  }

  /** The goal of the moment: {icon, text, count, of}. After the chapters it comes from the current age. */
  get now() {
    const { quests, progress, crafting } = this.game;
    const { active } = quests;
    const site = active && this.game.buildings.list.find((o) => active.part.of?.includes(`put:${typeOf(o)}`));
    if (site) return { icon: active.step.icon, text: this.say(active.part), count: `${Math.floor(site.buildProgress * 100)}%` };
    if (active) return { icon: active.step.icon, text: this.say(active.part), count: active.part.n > 1 ? `${active.have}/${active.part.n}` : '' };
    const next = stepsOf(progress, crafting.era).find((s) => !s.done);
    return next ? { icon: next.icon, text: next.text, count: this.placed(next.goal) } : null;
  }

  placed(g) { return g.placed?.[1] > 1 ? `${Math.min(this.game.progress.count(g), g.placed[1])}/${g.placed[1]}` : ''; }

  pill() {
    const { now } = this;
    const key = JSON.stringify([now, this.small]);
    if (key === this.shown) return;
    this.shown = key;
    $('quests').hidden = !now;
    if (!now) return;
    $('quests').classList.toggle('small', this.small);
    $('questIcon').replaceChildren(this.game.hud.icon(now.icon));
    $('questNow').textContent = now.text;
    $('questCount').textContent = now.count;
    $('questCount').hidden = !now.count;
    $('questHead').setAttribute('aria-label', `${this.words.goals}: ${now.text} ${now.count}`);
    $('questFold').textContent = this.small ? '▸' : '◂';
    $('questFold').setAttribute('aria-label', this.small ? 'Show the goal' : 'Fold the goal');
    $('questFold').setAttribute('aria-expanded', !this.small);
  }

  // --- The drawer ----------------------------------------------------------------------

  list() {
    const { quests, progress, crafting, hud } = this.game;
    const { words } = this;
    const chapter = CHAPTERS[this.tab];
    const open = quests.chapter ? CHAPTERS.indexOf(quests.chapter) : CHAPTERS.length;
    const way = this.target && this.way(this.target);
    const key = JSON.stringify([this.tab, this.lang, [...quests.done], chapter ? chapter.steps.map((s) => s.parts.map((p) => quests.count(p))) : [crafting.era, stepsOf(progress, crafting.era).map((s) => [s.done, this.placed(s.goal)])], way]);
    if (key === this.listed) return;
    this.listed = key;
    $('goalsPanel').dir = this.lang === 'ar' ? 'rtl' : 'ltr';
    $('goalsTitle').textContent = words.goals;
    $('goalsLang').textContent = words.other;
    [...$('goalsTabs').children].forEach((b, i) => {
      const c = CHAPTERS[i];
      b.setAttribute('aria-pressed', i === this.tab);
      b.setAttribute('aria-label', c ? `${words.chapter} ${i + 1}: ${c.name}` : words.age);
      b.classList.toggle('shut', !!c && i > open);
      const n = c?.steps.filter((s) => quests.done.has(s.id)).length;
      b.lastChild.textContent = !c ? words.age : n === c.steps.length ? '✓' : `${n}/${c.steps.length}`;
    });
    $('goalsNote').textContent = !chapter ? (open === CHAPTERS.length ? words.all : ERAS[crafting.era].name) : `${words.chapter} ${this.tab + 1}: ${this.lang === 'ar' ? chapter.ar : chapter.name}${this.tab > open ? `. ${words.later}` : ''}`;
    $('goalsList').replaceChildren(...(chapter ? chapter.steps.map((s) => this.step(s, this.tab === open, way)) : stepsOf(progress, crafting.era).map((s) => el('li', { className: s.done ? 'done' : '' }, el('i', { textContent: s.done ? '✓' : '○' }), hud.icon(s.icon), el('span', { textContent: s.text }), el('b', { textContent: s.done ? '' : this.placed(s.goal) })))));
  }

  step(s, open, way) {
    const { quests, hud } = this.game;
    const done = quests.done.has(s.id);
    const now = open && quests.active?.step === s;
    const li = el('li', { className: done ? 'done' : now ? 'now' : '' }, el('i', { textContent: done ? '✓' : now ? '●' : '○' }), hud.icon(s.icon), el('span', { textContent: this.say(s) }));
    const gifts = el('span', { className: 'gifts' });
    if (!done) gifts.append(...this.gifts({ ...s.gives, plan: null }).slice(0, 3));
    li.append(gifts);
    if (open && !done && (s.parts.length > 1 || now)) {
      li.append(el('ul', {}, ...s.parts.map((p) => {
        const have = quests.count(p);
        return el('li', { className: have >= p.n ? 'done' : '' }, el('span', { textContent: this.say(p) }), el('b', { textContent: have >= p.n ? '✓' : `${have}/${p.n}` }));
      })));
    }
    if (now && way) li.append(el('small', { textContent: way }));
    return li;
  }

  /** "40 steps west", in tens. */
  way({ x, y }) {
    const { player } = this.game;
    const [dx, dy] = [x - player.x, y - player.y];
    const side = this.words.way[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    return `${Math.max(5, Math.round(Math.hypot(dx, dy) / TILE / 5) * 5)} ${this.words.steps} ${side}`;
  }

  // --- Rewards ----------------------------------------------------------------------------

  gifts({ points, items = {}, plan }) {
    const { hud } = this.game;
    return [
      ...(points ? [el('span', { title: `${points} ${this.words.points}` }, hud.icon('ui_research'), `+${points}`)] : []),
      ...Object.entries(items).map(([item, n]) => el('span', { title: ITEMS[item].name }, hud.icon(item), `+${n}`)),
      ...(plan ? [el('span', {}, hud.icon(plan.makes), `${this.words.plan}: ${recipeName(plan)}`)] : []),
    ];
  }

  /** The last step of a chapter: the card says so too, and stays longer. */
  close(was, next) {
    const { words } = this;
    const name = (c) => (this.lang === 'ar' ? c.ar : c.name);
    $('questReward').append(el('b', { dir: 'auto', textContent: `${words.ended}: ${name(was)}` }), ...(next ? [] : [el('b', { dir: 'auto', textContent: words.all })]));
    this.hide(7000);
  }

  hide(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { $('questReward').hidden = true; }, ms);
  }

  /** A step is done: a small green card under the pill for a moment. */
  cheer(step, reward) {
    const card = $('questReward');
    card.replaceChildren(el('b', { textContent: `✓ ${this.say(step)}`, dir: 'auto' }), ...this.gifts(reward));
    card.hidden = false;
    this.hide(4200);
    const pill = $('quests');
    pill.classList.remove('step');
    void pill.offsetWidth; // restarts the animation
    pill.classList.add('step');
    this.game.player.cheer?.();
    this.game.audio?.play('found');
    if (this.isOpen && this.game.quests.chapter) this.tab = CHAPTERS.indexOf(this.game.quests.chapter);
    this.refresh();
  }
}
