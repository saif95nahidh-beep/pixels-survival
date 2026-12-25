// The Ages screen: how far the settlement has come, the goals of each age, and the research tree.
import { BRANCHES, GOALS, RESEARCH } from './ages.js';
import { FEATS } from './records.js';
import { unlocksOf } from './unlocks.js';
import { recipeName } from './crafting.js';
import { AGE_ICONS } from './hud.js';
import { ERAS } from './recipes.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

export class AgesPanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.tab = 'goals';
    this.era = 0;
    $('ages').addEventListener('click', () => this.toggle());
    $('eraBadge').addEventListener('click', () => this.toggle());
    $('agesClose').addEventListener('click', () => this.toggle(false));
    for (const b of $('agesTabs').children) b.addEventListener('click', () => {
      this.tab = b.dataset.tab;
      this.shown = '';
      this.update();
    });
  }

  toggle(open = !this.isOpen, tab = this.tab) {
    if (open) this.game.closePanels(this);
    this.isOpen = open;
    this.tab = tab;
    this.era = this.game.crafting.era;
    $('agesPanel').hidden = !open;
    $('ages').setAttribute('aria-expanded', open);
    this.shown = '';
    this.update();
  }

  /** Redraws only when something it shows has changed. */
  update() {
    if (!this.isOpen) return;
    const { progress, crafting, hud } = this.game;
    const key = [this.tab, this.era, crafting.era, progress.points, progress.known.size, progress.done.size, this.counts(), this.tab === 'goals' && JSON.stringify(this.game.civilization.way && [this.game.civilization.way.skills.map((s) => s.done), this.game.civilization.way.blueprint.concat(this.game.civilization.way.materials).map((r) => r.have)]), this.tab === 'records' && JSON.stringify([this.game.records.rows, this.game.records.feats.size])].join();
    if (key === this.shown) return;
    this.shown = key;
    for (const b of $('agesTabs').children) b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
    $('agesPoints').replaceChildren(hud.icon('ui_research'), el('b', { textContent: progress.points }), el('small', { textContent: 'research points' }));
    const at = $('agesBody').scrollTop;
    $('agesBody').replaceChildren(...(this.tab === 'goals' ? this.goals() : this.tab === 'records' ? this.records() : this.research()));
    $('agesBody').scrollTop = at;
  }

  counts() {
    return GOALS[this.era].map((g) => (g.placed ? this.game.progress.count(g) : 0)).join('.');
  }

  goals() {
    const { progress, crafting, hud, craftPanel } = this.game;
    const line = el('div', { className: 'ageLine' }, ...ERAS.map((e, i) => {
      const b = el('button', { type: 'button' }, hud.icon(AGE_ICONS[i]), el('span', { textContent: e.short }));
      b.dataset.age = i;
      b.classList.toggle('locked', i > crafting.era);
      b.classList.toggle('now', i === crafting.era);
      b.setAttribute('aria-pressed', i === this.era);
      b.addEventListener('click', () => {
        this.era = i;
        this.update();
      });
      return b;
    }));
    const { era } = this;
    const list = progress.goalsOf(era);
    const rows = list.map((g) => {
      const have = g.placed ? `${Math.min(progress.count(g), g.placed[1])} of ${g.placed[1]}` : '';
      const text = g.key ? `Make ${/^[aeiou]/i.test(recipeName(g.recipe)) ? 'an' : 'a'} ${recipeName(g.recipe).toLowerCase()}` : g.text;
      const note = g.done ? 'Done' : g.key ? `Begins the ${ERAS[era + 1].name}` : `${have ? `${have}. ` : ''}Gives ${4 + era} research points`;
      const row = el(g.key ? 'button' : 'div', { className: `goal${g.key ? ' key' : ''}${g.done ? ' done' : ''}` }, hud.icon(g.icon), el('span', {}, el('b', { textContent: text }), el('small', { textContent: note })), el('i', { textContent: g.done ? '✓' : '' }));
      if (g.key) {
        row.type = 'button';
        row.addEventListener('click', () => {
          craftPanel.browse(g.recipe);
        });
      }
      return row;
    });
    const mark = (r) => {
      const known = progress.made.has(r.id);
      const b = el('button', { type: 'button', title: recipeName(r) }, hud.icon(r.makes), el('small', { textContent: recipeName(r) }));
      b.classList.toggle('new', !known);
      b.addEventListener('click', () => {
        craftPanel.browse(r);
      });
      return b;
    };
    return [line, el('h3', { textContent: ERAS[era].name }), el('div', { className: 'goalList' }, ...rows), ...(era === crafting.era ? this.way() : []),
      el('h4', { textContent: era > crafting.era ? 'This age will bring' : 'This age brought' }),
      ...unlocksOf(era).map((row) => el('div', { className: 'ageKind' }, el('b', {}, hud.icon(row.icon), row.name), el('div', { className: 'ageThings' }, ...row.recipes.map(mark))))];
  }

  /** What it still takes to begin the next age. */
  way() {
    const { civilization, hud, craftPanel } = this.game;
    const { way } = civilization;
    if (!way) return [];
    const line = (icon, text, done, count = '') => el('li', { className: done ? 'done' : '' }, el('i', { textContent: done ? '✓' : '○' }), hud.icon(icon), el('span', { textContent: text }), el('b', { textContent: count }));
    const part = (title, rows) => (rows.length ? [el('div', { className: 'wayPart' }, el('h5', { textContent: title }), el('ul', {}, ...rows))] : []);
    const stuff = (r) => line(r.item, r.name, r.done, `${Math.min(r.have, 999)}/${r.need}`);
    const go = el('button', { type: 'button', className: `wood${way.ready ? ' ready' : ''}`, textContent: `${way.ready ? 'Ready: make' : 'Look at'} the ${way.title.toLowerCase()}` });
    go.addEventListener('click', () => craftPanel.browse(way.recipe));
    return [el('h4', { textContent: `The way into the next age: ${way.name}` }), el('div', { className: 'way' },
      ...part('Technology', way.skills.map((s) => line(s.icon, s.text, s.done))), ...part('Blueprint', way.blueprint.map(stuff)), ...part(`Materials: ${way.title.toLowerCase()}`, way.materials.map(stuff))), go];
  }

  records() {
    const { records, hud } = this.game;
    const row = ({ icon, era, name, now, best }) => el('div', { className: 'goal' }, hud.icon(icon ?? AGE_ICONS[era]), el('span', {}, el('b', { textContent: name }), el('small', { textContent: now })), el('small', { className: 'best', textContent: best ? `Best ${best}` : '' }));
    const feat = (f) => {
      const done = records.feats.has(f.id);
      return el('div', { className: `goal${done ? ' done' : ' shut'}` }, hud.icon(f.icon), el('span', {}, el('b', { textContent: f.name }), el('small', { textContent: f.text })), el('i', { textContent: done ? '✓' : '' }));
    };
    return [el('h4', { textContent: 'This family' }), el('div', { className: 'goalList' }, ...records.rows.map(row)),
      el('h4', { textContent: `Achievements, ${records.feats.size} of ${FEATS.length}` }), el('div', { className: 'goalList' }, ...FEATS.map(feat)),
      el('p', { textContent: 'Best counts every game played on this device.' })];
  }

  research() {
    const { progress, hud } = this.game;
    const columns = BRANCHES.map((b) => el('div', { className: 'branch' }, el('h4', {}, hud.icon(b.icon), b.name), ...RESEARCH.filter((r) => r.branch === b.id).map((r) => {
      const bar = progress.bar(r, ERAS[r.era].name);
      const known = progress.has(r.id);
      const card = el('button', { type: 'button', className: `node${known ? ' known' : bar ? ' shut' : ' open'}` },
        hud.icon(r.icon), el('span', {}, el('b', { textContent: r.name }), el('small', { textContent: r.text }), el('em', { textContent: known ? 'Known' : bar && !bar.startsWith('Needs') ? bar : `${r.cost} points` })));
      card.dataset.id = r.id;
      card.setAttribute('aria-disabled', !!bar);
      card.addEventListener('click', () => {
        if (!progress.learn(r.id)) hud.toast(bar === 'Known' ? 'You know this already' : `${bar}, you have ${progress.points}`.replace(/^((?!Needs).*), you have .*/, '$1'));
        this.update();
      });
      return card;
    })));
    return [el('p', { textContent: 'You earn points by reaching goals, by making something for the first time, and through scholars.' }), el('div', { className: 'tree' }, ...columns)];
  }
}
