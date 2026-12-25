// The seasons. They follow from the day alone, so nothing is saved and every older game fits in.
// No DOM, no canvas.
import { START_HOUR } from './config.js';

export const SEASON_DAYS = 2;
export const SEASONS = [
  { id: 'spring', name: 'Spring', text: 'Spring. The ice breaks up and berries grow again' },
  { id: 'summer', name: 'Summer', text: 'Summer. Long warm days' },
  { id: 'autumn', name: 'Autumn', text: 'Autumn. Fill the stores and stack firewood: winter comes in 2 days' },
  { id: 'winter', name: 'Winter', text: 'Winter. Fires burn faster, no berries grow back, and the river freezes along its banks' },
];
const YEAR = SEASON_DAYS * SEASONS.length;
// [days into the year, how strong]
const FROST = [[0, 0.4], [0.35, 0], [5.5, 0], [6, 0.4], [6.3, 1], [7.6, 1], [8, 0.4]];
const FALL = [[0, 0], [3.8, 0], [4.4, 1], [5.9, 1], [6.3, 0], [8, 0]];
const TURN = 0.4; // of the whole way in a second, at most
const STEPS = 4; // the land is painted anew this often between green and white
export const ICE = 26; // px from the bank that freeze in the depth of winter

const along = (row, at) => {
  const i = Math.max(1, row.findIndex(([d]) => d >= at));
  const [[a, v], [b, w]] = [row[i - 1], row[i]];
  return v + ((w - v) * (at - a)) / (b - a);
};
const steps = (v) => Math.round(v * STEPS) / STEPS;

export class Seasons {
  constructor() {
    this.forced = null; // an index in SEASONS, from the QA Sandbox
    this.reset();
  }

  reset() {
    this.index = null;
    this.frost = 0; // 0 none, 1 the depth of winter
    this.fall = 0; // how far the leaves have turned
  }

  /** Where a moment lies in the year, in days. The first day of a game starts its first spring. */
  static at({ day, hour }) {
    const days = day - 1 + (hour - START_HOUR) / 24;
    return ((days % YEAR) + YEAR) % YEAR;
  }

  /** Moves on. Returns the season that began just now, or null. */
  update(dt, clock) {
    const at = this.forced === null ? Seasons.at(clock) : this.forced * SEASON_DAYS + SEASON_DAYS / 2;
    const [frost, fall] = [along(FROST, at), along(FALL, at)];
    const index = Math.floor(at / SEASON_DAYS);
    const first = this.index === null;
    if (first) Object.assign(this, { frost, fall });
    const most = dt * TURN;
    this.frost += Math.max(-most, Math.min(most, frost - this.frost));
    this.fall += Math.max(-most, Math.min(most, fall - this.fall));
    const turned = !first && index !== this.index;
    this.index = index;
    return turned ? this.now : null;
  }

  get now() { return SEASONS[this.index ?? 0]; }

  /** Days left until the next one. */
  left(clock) { return SEASON_DAYS - (Seasons.at(clock) % SEASON_DAYS); }

  /** What the renderer paints by, in a few steps. */
  get look() { return { frost: steps(this.frost), fall: steps(this.fall) }; }
}

/** The cold winter adds to a climate, 0..1. Deserts stay warm. */
export const winterCold = (frost, hot = 0) => frost * Math.max(0, 1 - hot * 2);
