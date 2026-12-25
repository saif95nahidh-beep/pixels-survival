// Controls that more than one panel shows.
import { QUALITY } from './lighting.js';

const LIGHT_STORE = 'pixels-survival-light'; // the choice, apart from the saved game: it belongs to the device

/** The look of an hour and its weather, for the QA Sandbox. */
export const PRESETS = {
  Dawn: { hour: 5.5, rain: 0 },
  Noon: { hour: 12, rain: 0 },
  Dusk: { hour: 18.5, rain: 0 },
  Night: { hour: 1, rain: 0 },
  Storm: { hour: 14, rain: 1 },
  'Lightning Test': { strike: true },
};

export function applyPreset(game, name) {
  const { hour, rain, strike } = PRESETS[name];
  const { weather } = game.survival;
  if (hour !== undefined) game.clock.hour = hour;
  if (rain !== undefined) Object.assign(weather, { forced: rain, forcedSand: 0, rain, sand: 0 });
  if (strike) weather.strike();
}

function button(parent, label, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.dataset.id = label;
  b.addEventListener('click', fn);
  parent.append(b);
  return b;
}

/** Marks the chosen button of a row. Rows are found by their class, so none is held on to once its page is gone. */
function press(row, id) {
  for (const b of row.children) b.setAttribute('aria-pressed', b.dataset.id === id);
}

export function showPresets(parent, game) {
  for (const name of Object.keys(PRESETS)) button(parent, name, () => applyPreset(game, name));
}

/** Low, Medium, High, or Auto: as much as the device keeps up with. Kept on the device. */
export class LightLevels {
  constructor(game) {
    this.game = game;
    let saved = null;
    try { saved = localStorage.getItem(LIGHT_STORE); } catch { /* automatic then */ }
    this.set(saved, false);
  }

  /** name: of a row of QUALITY, or anything else for Auto. */
  set(name, keep = true) {
    const level = QUALITY.findIndex((q) => q.name === name);
    this.chosen = level < 0 ? 'Auto' : name;
    this.game.renderer.lighting.setQuality(level < 0 ? null : level);
    this.game.post.follow(level < 0 ? null : ['high', 'med', 'low'][level]);
    if (keep) try { localStorage.setItem(LIGHT_STORE, this.chosen); } catch { /* it holds for this visit */ }
    this.mark();
  }

  /** Puts the four buttons into an element. */
  show(parent) {
    parent.classList.add('lightRow');
    for (const name of ['Auto', ...QUALITY.map((q) => q.name).reverse()]) button(parent, name, () => this.set(name));
    press(parent, this.chosen);
  }

  mark() {
    for (const row of document.querySelectorAll('.lightRow')) press(row, this.chosen);
  }
}

// --- Touch or keyboard ------------------------------------------------------------------------

const CONTROLS_STORE = 'pixels-survival-controls';
export const CONTROLS = ['Auto', 'Touch', 'Keyboard'];

/** Which controls the page shows. Auto goes by the device; an emulator with a mouse can ask for Touch. Kept on the device. */
export const controls = {
  chosen: 'Auto',
  touch: false,

  /** Once, as soon as there is a page. */
  begin() {
    this.coarse = matchMedia('(hover: none) and (pointer: coarse)');
    this.coarse.addEventListener('change', () => this.apply());
    try { this.chosen = CONTROLS.find((c) => c === localStorage.getItem(CONTROLS_STORE)) ?? 'Auto'; } catch { /* Auto then */ }
    this.apply();
  },

  set(name) {
    this.chosen = name;
    try { localStorage.setItem(CONTROLS_STORE, name); } catch { /* it holds for this visit */ }
    this.apply();
  },

  apply() {
    this.touch = this.chosen === 'Touch' || (this.chosen === 'Auto' && this.coarse.matches);
    document.body.classList.toggle('touch', this.touch);
    for (const row of document.querySelectorAll('.controlRow')) press(row, this.chosen);
  },

  show(parent) {
    parent.classList.add('controlRow');
    for (const name of CONTROLS) button(parent, name, () => this.set(name));
    press(parent, this.chosen);
  },
};
