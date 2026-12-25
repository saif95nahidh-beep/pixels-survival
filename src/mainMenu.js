// The title screen: continue, a new game, the slots, the family's story, and the options.
// It is there before the game is: this file loads nothing heavy, and paints a small land of its own
// until the real one (titleScene.js) is ready. What is asked for too early waits until then.
import { SIZE, paintBackdrop } from './titleBackdrop.js';
import { FEATS, daysText } from './feats.js';
import { ERAS } from './recipes.js';
import { firstFree, latest, list, peek, wipe } from './slots.js';
import { TEXT } from './titleText.js';
import { DIFFICULTY } from './vitals.js';
import { controls } from './ui.js';
import * as install from './install.js';

export const VERSION = '1.0';
const LANG_STORE = 'pixels-survival-goals'; // shared with the goals, so both speak one language
const FIRST_SEED = 'ember'; // the land of the very first game: gentle, with a river near the camp
const WORDS = ['amber', 'birch', 'cedar', 'dawn', 'elk', 'fern', 'glade', 'heron', 'iris', 'juniper', 'kestrel', 'lynx', 'moss', 'otter', 'pine', 'raven', 'sage', 'thorn', 'willow', 'wren'];
const FADE = 240; // ms
const SAFE = 500; // ms the button that deletes for good stays shut, so a double tap cannot reach it

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  if (tag === 'button') e.type = 'button';
  e.append(...kids.filter((k) => k !== null));
  return e;
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const frames = (n) => new Promise((done) => { const go = () => (n-- ? requestAnimationFrame(go) : done()); go(); });
const kept = () => { try { return JSON.parse(localStorage.getItem(LANG_STORE)) ?? {}; } catch { return {}; } };
const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? `${n}`;

export class MainMenu {
  constructor() {
    this.game = null;
    this.page = 'main';
    this.wish = null; // what was pressed before the game was there
    this.busy = false; // between two screens
    this.bad = new Set(); // slots that would not load
    this.asking = null; // the slot whose deletion is being confirmed
    this.draft = null; // of a new game
    const { lang } = kept();
    this.lang = TEXT[lang] ? lang : /^ar\b/i.test(navigator.language ?? '') ? 'ar' : 'en';

    controls.begin();
    install.begin();
    // One listener for every button of every page, now and later.
    $('tPage').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-do]');
      if (b && !b.disabled) this.act(b.dataset.do, b.dataset);
    });
    $('tPage').addEventListener('input', (e) => this.slide(e.target));
    addEventListener('keydown', (e) => this.key(e));
    this.show('main');
    this.backdrop();
  }

  get isOpen() { return !$('title').hidden; }

  get words() { return TEXT[this.lang]; }

  era(i) { return this.lang === 'ar' ? this.words.ages[i] : i === 4 ? 'Medieval Age' : ERAS[i]?.name ?? ''; }

  // --- The land behind it --------------------------------------------------------------------

  /** The small land, a few times a second, until the real one has been painted. */
  backdrop() {
    const canvas = $('tBack');
    canvas.width = SIZE.w;
    canvas.height = SIZE.h;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const step = (now) => {
      if (this.game?.titleScene.ready || !this.isOpen) {
        canvas.classList.add('gone');
        return;
      }
      if (now - (this.painted ?? -1e4) > 110) {
        this.painted = now;
        paintBackdrop(ctx, calm.matches ? 0 : now / 1000);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** The game is there. */
  attach(game) {
    this.game = game;
    game.menu = this;
    if (game.questPanel.lang !== this.lang) game.questPanel.set({ lang: this.lang });
    this.note('');
    const { wish } = this;
    this.wish = null;
    if (wish) this.act(...wish);
    else if (this.page !== 'main' && this.page !== 'new') this.show(this.page); // now with pictures
  }

  fail() {
    this.wish = null;
    this.busy = true;
    this.note(this.words.broken, true);
  }

  note(text, bad = false) {
    $('tNote').textContent = text;
    $('tNote').classList.toggle('bad', bad);
  }

  // --- What the buttons do -------------------------------------------------------------------

  act(what, data = {}) {
    if (this.busy) return undefined;
    if (!this.game && ['play', 'begin', 'options'].includes(what)) { // it waits for the game
      this.wish = [what, { ...data }];
      return this.note(this.words.loading);
    }
    const slot = Number(data.slot);
    switch (what) {
      case 'play': return this.play(slot || latest(this.bad)?.slot);
      case 'new': {
        const free = data.slot ? slot : firstFree();
        if (!free) return this.show('slots', this.words.full);
        this.draft = { slot: free, seed: '', difficulty: 'normal', era: 0 };
        return this.show('new');
      }
      case 'dice': $('tSeed').value = this.anySeed(); return undefined;
      case 'hard': this.readDraft(); this.draft.difficulty = data.id; return this.show('new');
      case 'begin': return this.begin();
      case 'ask': this.asking = slot; return this.show('slots');
      case 'keep': this.asking = null; return this.show('slots');
      case 'wipe':
        if (this.asking !== slot || performance.now() < this.safeAt) return undefined;
        this.asking = null;
        this.bad.delete(slot);
        wipe(slot);
        return this.show('slots', this.words.deleted(slot));
      case 'lang': return this.speak(data.id);
      case 'mute': {
        const { audio, hud } = this.game;
        audio.set({ muted: !audio.muted });
        hud.showSound();
        return this.show('options');
      }
      case 'exit': return this.exit();
      default: return this.show(what);
    }
  }

  slide(input) {
    if (!input.dataset.sound || !this.game) return;
    const { audio } = this.game;
    audio.set({ [input.dataset.sound]: Number(input.value) });
    if (input.dataset.sound === 'music') audio.tune?.cue();
    else audio.play('click');
    input.nextElementSibling.textContent = `${Math.round(input.value * 100)}%`;
  }

  speak(lang) {
    this.lang = lang;
    try { localStorage.setItem(LANG_STORE, JSON.stringify({ ...kept(), lang })); } catch { /* for this visit */ }
    this.game?.questPanel.set({ lang });
    this.show(this.page);
  }

  key(e) {
    if (!this.isOpen || this.busy || e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = /^(INPUT|SELECT)$/.test(e.target.tagName);
    if (e.code === 'Escape' && this.page !== 'main') this.act(this.asking ? 'keep' : 'main');
    else if (e.code === 'Enter' && e.target.id === 'tSeed') this.act('begin');
    else if (/^Arrow(Up|Down)$/.test(e.code) && !(typing && e.target.type !== 'range')) {
      const all = [...$('tPage').querySelectorAll('button:not(:disabled), input, select')];
      const at = all.indexOf(document.activeElement);
      all[(at + (e.code === 'ArrowDown' ? 1 : -1) + all.length + (at < 0 && e.code === 'ArrowUp' ? 1 : 0)) % all.length]?.focus();
      e.preventDefault();
    }
  }

  /** Closes the page where a page can do that, and says so where it cannot. */
  exit() {
    const app = globalThis.Capacitor?.Plugins?.App;
    if (app?.exitApp) return app.exitApp();
    globalThis.close();
    return this.note(this.words.closeIt);
  }

  // --- Into a game and out of it ---------------------------------------------------------------

  /** Dark, the change, and light again. What fails leaves the title where it was. */
  async through(change) {
    this.busy = true;
    const fade = $('fade');
    fade.classList.add('on');
    await wait(FADE);
    let done = false;
    try { done = change() !== false; } catch (e) { console.warn('That did not work', e); }
    await frames(2);
    fade.classList.remove('on');
    this.busy = false;
    return done;
  }

  hide() {
    $('title').hidden = true;
    document.body.classList.remove('titled');
    document.activeElement?.blur?.();
  }

  open(note = '') {
    document.body.classList.add('titled');
    $('title').hidden = false;
    this.show('main', note);
  }

  async play(slot) {
    const save = slot ? this.game.saved(slot) : null;
    const done = !!save && await this.through(() => {
      try {
        this.game.enter(slot, save);
      } catch (e) {
        this.game.titleScene.stage();
        throw e;
      }
      this.hide();
    });
    if (done || !slot) return;
    this.bad.add(slot); // it stays as it is, and the next one is offered
    this.show(this.page, this.words.unread(slot), true);
  }

  begin() {
    this.readDraft();
    const { slot, seed, difficulty, era } = this.draft;
    if (peek(slot)) return this.show('slots', this.words.full); // taken since, in another window
    const first = list().every(({ info }) => !info);
    return this.through(() => {
      this.hide();
      this.game.begin({ slot, seed: seed || (first ? FIRST_SEED : this.anySeed()), difficulty, era });
    });
  }

  /** From a game to the title. The game has been saved, or there is none yet. */
  back() {
    if (this.busy) return undefined;
    return this.through(() => {
      this.game.leave();
      this.open();
    });
  }

  anySeed() { return `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${Math.floor(Math.random() * 900) + 100}`; }

  readDraft() {
    if (!$('tSeed')) return;
    this.draft.seed = $('tSeed').value.trim();
    this.draft.era = Number($('tEra').value);
  }

  // --- The pages -------------------------------------------------------------------------------

  show(page, note = '', bad = false) {
    const { words } = this;
    if (page !== 'slots') this.asking = null;
    const again = page === this.page && $('tPage').contains(document.activeElement) ? document.activeElement.dataset : null;
    this.page = page;
    const root = $('title');
    root.dataset.page = page;
    root.lang = this.lang;
    root.dir = this.lang === 'ar' ? 'rtl' : 'ltr';
    $('tPage').replaceChildren(...this[`${page}Page`]());
    this.note(note, bad);
    if (this.game && page !== 'main') this.pictures();

    const saves = list().filter(({ info }) => info);
    $('tVersion').textContent = `${words.version} ${VERSION}`;
    $('tFound').textContent = words.found(saves.length);
    const age = latest(this.bad)?.info.era ?? 0;
    const badge = age < 2 ? 0 : Math.min(3, age - 1);
    for (const [i, img] of [...$('tAges').children].entries()) img.classList.toggle('now', i === badge);

    // The same button keeps the focus; a new page starts with its first one.
    const all = [...$('tPage').querySelectorAll('button:not(:disabled)')];
    const same = again && all.find((b) => b.dataset.do === again.do && b.dataset.id === again.id && b.dataset.slot === again.slot);
    (same || all[0])?.focus({ preventScroll: true });
  }

  /** A wooden button with a picture and a line below its name. */
  wide(what, icon, name, text, { disabled = false, gold = false } = {}) {
    const b = el('button', { className: `tWide${gold ? ' gold' : ''}`, disabled },
      el('img', { src: `assets/ui/title_${icon}.png`, alt: '' }), el('span', {}, el('b', { textContent: name }), text ? el('small', { textContent: text }) : null));
    b.dataset.do = what;
    return b;
  }

  small(what, name, className = 'wood', data = {}) {
    const b = el('button', { className: `tSmall ${className}9`, textContent: name });
    b.dataset.do = what;
    Object.assign(b.dataset, data);
    return b;
  }

  head(name) {
    const b = this.small('main', this.words.back);
    b.classList.add('tBackTo');
    return el('header', { className: 'tHead' }, b, el('h2', { textContent: name }));
  }

  about(info) {
    const { words } = this;
    return [info.name, words.day(info.day), this.era(info.era), words.folk(info.people)].filter(Boolean).join(words.comma);
  }

  mainPage() {
    const { words } = this;
    const last = latest(this.bad);
    return [
      this.wide('play', 'play', words.play, last ? this.about(last.info) : words.none, { disabled: !last, gold: !!last }),
      this.wide('new', 'new', words.fresh, words.freshText),
      this.wide('slots', 'sprout', words.slots, words.slotsText),
      this.wide('family', 'tribe', words.family, words.familyText),
      this.wide('options', 'options', words.options, words.optionsText),
      this.wide('exit', 'exit', words.exit, words.exitText),
      ...(install.canInstall() ? [this.small('install', words.install)] : []),
    ];
  }

  slotsPage() {
    const { words } = this;
    const cards = list().map(({ slot, info }) => {
      const card = el('li', { className: 'tCard' });
      card.dataset.slot = slot;
      const title = el('b', { className: 'tTag', textContent: words.slot(slot) });
      if (!info) {
        card.classList.add('empty');
        card.append(title, el('div', { className: 'tFace' }), el('p', { textContent: words.empty }), el('div', { className: 'tDo' }, this.small('new', words.create, 'wood', { slot })));
        return card;
      }
      const facts = el('dl');
      if (info.damaged) facts.append(el('dt', { textContent: info.newer ? words.newer : words.damaged }));
      else {
        const { at } = info;
        const time = at ? new Date(at).toLocaleString(this.lang === 'ar' ? 'ar-u-nu-latn' : undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : words.older;
        for (const [k, v] of [[words.dayWord, info.day], [words.eraWord, this.era(info.era)], [words.generation, roman(info.generation)], [words.population, info.people], [words.saved, time]]) facts.append(el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })));
      }
      const asking = this.asking === slot;
      const buttons = asking
        ? [this.small('keep', words.keep, 'wood', { slot }), this.small('wipe', words.wipe, 'red', { slot })]
        : [info.damaged ? null : this.small('play', words.load, 'gold', { slot }), this.small('ask', words.remove, 'red', { slot })];
      if (asking) {
        // "Keep it" lies where "Delete" was, and what deletes stays shut for a moment.
        buttons[1].disabled = true;
        this.safeAt = performance.now() + SAFE;
        setTimeout(() => { buttons[1].disabled = false; }, SAFE);
      }
      card.append(title, el('div', { className: 'tFace' }), asking ? el('p', { className: 'tAsk', textContent: words.sure(slot, info.name) }) : el('div', { className: 'tFacts' }, info.name ? el('h3', { textContent: info.name }) : '', facts), el('div', { className: `tDo${asking ? ' asking' : ''}` }, ...buttons.filter(Boolean)));
      return card;
    });
    return [this.head(words.slots), el('ul', { className: 'tCards' }, ...cards)];
  }

  newPage() {
    const { words, draft } = this;
    const levels = el('div', { className: 'tRow three' }, ...Object.keys(DIFFICULTY).map((id) => {
      const b = this.small('hard', words.levels[id], 'wood', { id });
      b.setAttribute('aria-pressed', draft.difficulty === id);
      return b;
    }));
    const seed = el('input', { id: 'tSeed', type: 'text', maxLength: 32, autocomplete: 'off', spellcheck: false, value: draft.seed, placeholder: words.seedAny });
    const era = el('select', { id: 'tEra' }, ...ERAS.map((_, i) => new Option(this.era(i), i, false, i === draft.era)));
    return [
      this.head(words.fresh),
      el('p', { className: 'tHint', textContent: words.into(draft.slot) }),
      el('h3', { textContent: words.difficulty }), levels, el('p', { className: 'tHint', textContent: words.levelText[draft.difficulty] }),
      el('label', { className: 'tField' }, el('span', { textContent: words.seed }), seed, this.small('dice', words.dice)),
      el('label', { className: 'tField' }, el('span', { textContent: words.startEra }), era, el('small', { textContent: words.testOnly })),
      this.wide('begin', 'play', words.begin, words.beginText, { gold: true }),
    ];
  }

  familyPage() {
    const { words } = this;
    const saves = list().filter(({ info }) => info && !info.damaged);
    const feats = new Set(saves.flatMap(({ info }) => info.feats));
    let best = {};
    try { best = JSON.parse(localStorage.getItem('pixels-survival-records')) ?? {}; } catch { /* none yet */ }
    const facts = el('dl', { className: 'tBest' });
    const oldest = Math.max(0, ...saves.map(({ info }) => info.generation));
    for (const [k, v] of [[words.longest, best.days ? (this.lang === 'ar' ? words.day(best.days) : daysText(best.days)) : words.notYet], [words.most, best.people ?? words.notYet], [words.farthest, oldest ? roman(oldest) : words.notYet]]) facts.append(el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })));
    const lines = saves.map(({ slot, info }) => {
      const row = el('li', {}, el('div', { className: 'tFace' }), el('span', {}, el('b', { textContent: info.name || words.slot(slot) }), el('small', { textContent: [`${words.generation} ${roman(info.generation)}`, words.folk(info.people), ...(info.past ? [words.gone(info.past)] : [])].join(words.comma) })));
      row.dataset.slot = slot;
      return row;
    });
    return [
      this.head(words.family), facts,
      el('h3', { textContent: words.lines }), lines.length ? el('ul', { className: 'tLines' }, ...lines) : el('p', { className: 'tHint', textContent: words.noLines }),
      el('h3', { textContent: `${words.feats} ${FEATS.filter((f) => feats.has(f.id)).length}/${FEATS.length}` }),
      el('ul', { className: 'tFeats' }, ...FEATS.map((f) => {
        const li = el('li', { className: feats.has(f.id) ? 'has' : '' }, el('i'), el('span', {}, el('b', { textContent: words.featNames?.[f.id]?.[0] ?? f.name }), el('small', { textContent: words.featNames?.[f.id]?.[1] ?? f.text })));
        li.dataset.icon = f.icon;
        return li;
      })),
    ];
  }

  optionsPage() {
    const { words, game } = this;
    const slider = (sound, name) => {
      const v = game.audio[sound];
      const input = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: v });
      input.dataset.sound = sound;
      return el('label', { className: 'tSlide' }, el('span', { textContent: name }), input, el('output', { textContent: `${Math.round(v * 100)}%` }));
    };
    const named = (row, names) => { for (const b of row.children) b.textContent = names[b.dataset.id] ?? b.dataset.id; return row; };
    const light = el('div', { className: 'tRow four' });
    game.lightLevels.show(light);
    const hands = el('div', { className: 'tRow three' });
    controls.show(hands);
    const langs = el('div', { className: 'tRow two' }, ...[['en', 'English'], ['ar', 'العربية']].map(([id, name]) => {
      const b = this.small('lang', name, 'wood', { id });
      b.lang = id;
      b.setAttribute('aria-pressed', this.lang === id);
      return b;
    }));
    const mute = this.small('mute', game.audio.muted ? words.soundOff : words.soundOn);
    mute.setAttribute('aria-pressed', !game.audio.muted);
    return [
      this.head(words.options),
      slider('music', words.music), slider('volume', words.sfx), el('div', { className: 'tRow' }, mute),
      el('h3', { textContent: words.light }), named(light, words.names),
      el('h3', { textContent: words.controls }), named(hands, words.names), el('p', { className: 'tHint', textContent: words.controlsText }),
      el('h3', { textContent: words.language }), langs, el('p', { className: 'tHint', textContent: words.languageText }),
    ];
  }

  installPage() {
    const { words } = this;
    return [this.head(words.install), el('ol', { className: 'tSteps' }, ...words.installSteps.map((textContent) => el('li', { textContent }))), el('p', { className: 'tHint', textContent: words.installNote })];
  }

  /** Faces and achievement pictures, painted from the game's own art. */
  pictures() {
    for (const e of $('tPage').querySelectorAll('[data-slot] > .tFace')) {
      const info = peek(Number(e.parentElement.dataset.slot));
      if (info?.character) e.replaceChildren(this.game.familyPanel.likeness(info.character));
    }
    for (const li of $('tPage').querySelectorAll('.tFeats li')) li.firstElementChild.replaceChildren(this.game.hud.icon(li.dataset.icon));
  }
}

export const menu = new MainMenu();
