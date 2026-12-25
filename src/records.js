// What this family has done that is worth telling, and the best of all games on this device.
import { ERAS } from './recipes.js';
import { FEATS, daysText } from './feats.js';
import { roman } from './people.js';

const KEY = 'pixels-survival-records';

export { FEATS, daysText };

export class Records {
  constructor(game) {
    this.game = game;
    try { this.best = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { this.best = {}; }
    this.reset();
  }

  /** at: the day a family that has no records yet is met, for older saves. */
  reset(saved, { era = 0, generation = 1, day = 0 } = {}) {
    this.people = saved?.people ?? 1;
    this.generation = saved?.generation ?? generation;
    this.since = saved?.since ?? (generation > 1 ? day : 0); // the day this generation began
    this.longest = saved?.longest ?? { days: 0, generation, name: '' };
    this.ages = saved?.ages ?? { 0: 0 }; // age -> day it was reached
    if (!saved) for (let i = 1; i <= era; i++) this.ages[i] = null; // reached at a time nobody wrote down
    this.feats = new Set(saved?.feats ?? []);
    this.wait = 0;
  }

  toJSON() {
    const { people, generation, since, longest, ages, feats } = this;
    return { people, generation, since, longest, ages, feats: [...feats] };
  }

  get today() {
    const { clock } = this.game;
    return clock.day - 1 + (clock.hour - 8) / 24;
  }

  update(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const { villagers: { people }, crafting, progress, hud } = this.game;
    const { today } = this;
    this.people = Math.max(this.people, people.members.length);
    if (people.generation !== this.generation) Object.assign(this, { generation: people.generation, since: today });
    const days = Math.max(0, today - this.since);
    if (days > this.longest.days) this.longest = { days, generation: this.generation, name: people.lead?.character.name ?? '' };
    for (let i = 1; i <= crafting.era; i++) if (this.ages[i] === undefined) this.ages[i] = today;
    this.keep();
    for (const f of FEATS) {
      if (this.feats.has(f.id) || !(f.deed ? progress.deeds.has(f.deed) : f.of(this))) continue;
      this.feats.add(f.id);
      hud.toast(`Achievement: ${f.name}. ${f.text}`, 3.6);
      this.game.audio?.play('found');
      return; // one at a time
    }
  }

  /** The best of all games. */
  keep() {
    const { best } = this;
    const was = JSON.stringify(best);
    if (this.longest.days > (best.days ?? 0)) Object.assign(best, { days: Math.round(this.longest.days * 10) / 10 });
    best.people = Math.max(best.people ?? 1, this.people);
    best.ages ??= {};
    for (const [i, day] of Object.entries(this.ages)) if (day !== null && i > 0 && day < (best.ages[i] ?? Infinity)) best.ages[i] = Math.round(day * 100) / 100;
    if (JSON.stringify(best) !== was) try { localStorage.setItem(KEY, JSON.stringify(best)); } catch { /* no room */ }
  }

  /** For the Records page: [{icon, name, now, best}] */
  get rows() {
    const { best } = this;
    const reach = (i) => (this.ages[i] === undefined ? 'Not yet' : this.ages[i] === null ? 'Before records began' : `After ${daysText(this.ages[i])}`);
    return [
      { icon: 'ui_day', name: 'Longest generation', now: this.longest.days ? `${daysText(this.longest.days)}, generation ${roman(this.longest.generation)}${this.longest.name ? `, ${this.longest.name}` : ''}` : 'Just begun', best: best.days ? daysText(best.days) : '' },
      { icon: 'ui_people', name: 'Most people', now: `${this.people}`, best: `${best.people ?? 1}` },
      ...ERAS.map((e, i) => ({ icon: null, era: i, name: i === 4 ? `Fastest to ${e.name}` : e.name, now: reach(i), best: best.ages?.[i] === undefined ? '' : daysText(best.ages[i]) })).slice(1, Math.max(5, this.game.crafting.era + 2)),
    ];
  }
}
