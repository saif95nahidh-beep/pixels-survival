// Homes that are lived in show it: light in the windows after dark, a soft glow before the house, and
// smoke from the chimney while someone cooks or keeps warm.
import { lookOf } from './ageBuildings.js';
import { hash2 } from './noise.js';
import { OBJECTS } from './objects.js';

/** By picture: windows as [x, y, w, h] and the chimney as [x, y], in px from the foot of the building. */
const LOOKS = {
  leanto: { door: [-8, 0, 30], panes: [[18, -31, 5, 4]], smoke: [4, -88] },
  longhouse: { door: [-7, 0, 34], panes: [[-7, -20, 7, 7], [35, -25, 6, 6]], smoke: [-14, -92] },
  keep: { door: [0, 0, 40], panes: [[-26, -78, 3, 7], [22, -80, 3, 7], [21, -23, 3, 6], [34, -27, 3, 6], [49, -31, 3, 6], [-54, -34, 3, 6]], smoke: [0, -106] },
  bakery: { door: [-3, 0, 34], panes: [[-6, -50, 6, 5]], smoke: [39, -83] },
  house1: { panes: [[-4, -21, 9, 14]], smoke: [0, -106] },
  house3: { panes: [[34, -59, 13, 12]], smoke: [-44, -130] },
  house4: { panes: [[-62, -66, 9, 11], [-39, -62, 9, 11], [-8, -63, 8, 10], [45, -63, 13, 12], [-36, -17, 7, 8], [-8, -18, 8, 8], [15, -17, 7, 8]], smoke: [-32, -139] },
  castle: { panes: [[-13, -127, 4, 9]], smoke: null },
  tower: { panes: [[-30, -37, 4, 8], [1, -41, 4, 8]], smoke: null },
  watchtower: { panes: [[-20, -68, 5, 11], [15, -69, 5, 11]], smoke: null },
  sentrytower: { panes: [[-3, -93, 5, 3]], smoke: null },
  greenhouse: { panes: [[-4, -36, 8, 10]], smoke: null },
};
LOOKS.house6 = LOOKS.house7 = LOOKS.house4;
const COOKS = [[6, 8.5], [12, 13.5], [17.5, 23]]; // hours

export class HomeArt {
  constructor(game) { this.game = game; }

  seen(o, v) { return o.x > v.x0 - 130 && o.x < v.x1 + 130 && o.y > v.y0 - 20 && o.y < v.y1 + 170; }

  look(o) { return LOOKS[lookOf(o.type, this.game.crafting.era)]; }

  /** Windows that are lit now. Fewer in the dead of night, and none where nobody lives. */
  lit(o) {
    const { clock, homes } = this.game;
    const look = this.look(o);
    if (!look || clock.night < 0.3 || !homes.lived(o)) return [];
    const late = clock.hour >= 23 || clock.hour < 5;
    return look.panes.filter((_, i) => !late || i === 0 || hash2(71, i, Math.round(o.x)) < 0.3);
  }

  /** Smoke rises from here: shaped like fires, see drawSmoke(). */
  smokes(view) {
    const { clock, homes, survival, world } = this.game;
    const { hour } = clock;
    const cooks = COOKS.some(([a, b]) => hour >= a && hour < b) || clock.night > 0.5 || survival.seasons.frost > 0.4;
    const out = [];
    if (cooks) {
      for (const o of homes.list) {
        const at = this.seen(o, view) && this.look(o)?.smoke;
        if (at && homes.lived(o)) out.push({ x: o.x + at[0], y: o.y + at[1] + 40, state: 'lit' });
      }
    }
    for (const o of world.placed) if (o.type === 'plaza' && o.fuel > 0 && this.seen(o, view)) out.push({ x: o.x, y: o.y, state: 'lit' });
    return out;
  }

  attach(renderer) {
    renderer.smokes = (view) => this.smokes(view);
    renderer.unlit = (o) => !(o.fuel === undefined || o.fuel > 0) || (this.look(o) !== undefined && !OBJECTS[o.type].station && !!this.game.homes.byId(o.id) && !this.game.homes.lived(o));
    renderer.addSource((view, add) => {
      for (const o of this.game.homes.list) {
        if (!this.seen(o, view)) continue;
        const panes = this.lit(o);
        if (!panes.length) continue;
        add({
          footY: o.y + 0.5, x: o.x, alpha: 1, box: { x0: o.x - 80, y0: o.y - 140, x1: o.x + 80, y1: o.y },
          draw: (r) => {
            panes.forEach(([x, y, w, h], i) => {
              const warm = hash2(72, Math.floor(r.time * 3), i) < 0.12 ? '#f4a93f' : '#ffc95e'; // a candle stirs
              r.rect(o.x + x, o.y + y, w, h, warm);
              r.rect(o.x + x + 1, o.y + y + 1, Math.max(1, w - 3), Math.max(1, h >> 1), '#ffe79c');
              if (w < 7) return;
              r.rect(o.x + x + (w >> 1), o.y + y, 1, h, '#6d4426');
              r.rect(o.x + x, o.y + y + (h >> 1), w, 1, '#6d4426');
            });
          },
        });
      }
    });
    renderer.addLight((view, add) => {
      for (const o of this.game.homes.list) {
        if (!this.seen(o, view)) continue;
        const panes = this.lit(o);
        if (!panes.length) continue;
        const [x, y] = [0, 1].map((k) => panes.reduce((n, p) => n + p[k] + p[k + 2] / 2, 0) / panes.length);
        add(Math.round(o.x + x), Math.round(o.y + y), 60 + Math.min(4, panes.length) * 14, 0.8, 'window');
        const { door } = this.look(o);
        if (door) add(Math.round(o.x + door[0]), o.y + door[1] - 6, door[2] * 2, 0.85, 'door');
      }
    });
  }
}
