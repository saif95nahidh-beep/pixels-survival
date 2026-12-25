// What the player feels: frost creeping in from the edges, sight going dim from hunger and
// tiredness, and things that fly from the hand into the bag.
import { hash2 } from './noise.js';

const $ = (id) => document.getElementById(id);
const GRAIN = 4; // px of the page to one px of frost
const FLYERS = 7; // at once

/** How strong each feeling is, 0..1, from the bars. */
export const feelings = ({ warmth, hunger, stamina, health = 100, thirst = 100, tired = false }) => ({
  frost: Math.max(0, Math.min(1, (34 - warmth) / 30)),
  faint: Math.max(0, Math.min(1, Math.max((22 - hunger) / 22, (22 - thirst) / 22, tired ? 0.6 : (14 - stamina) / 24))),
  wound: Math.max(0, Math.min(1, (30 - health) / 30)),
});
/** Share of the usual pace that is left when freezing or starving. */
export const gaitOf = ({ warmth, hunger }) => (warmth < 18 ? 0.86 : 1) * (hunger < 8 ? 0.9 : 1);
/** Px to the side of a body that shivers. */
export const shiver = (warmth, time) => (warmth < 24 ? [0, 1, 0, -1][Math.floor(time * 22) % 4] * (Math.sin(time * 1.9) > -0.2 ? 1 : 0) : 0);

/** Crystals that grow from the edges of a small picture inwards. */
function paintFrost(canvas) {
  const w = Math.max(40, Math.ceil(innerWidth / GRAIN));
  const h = Math.max(40, Math.ceil(innerHeight / GRAIN));
  Object.assign(canvas, { width: w, height: h });
  const deep = Math.min(26, Math.min(w, h) * 0.17); // as far as it creeps in
  const c = canvas.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const edge = Math.min(x, w - 1 - x, y, h - 1 - y);
    if (edge > deep) continue;
    const needle = Math.max(hash2(1, x + y, (x - y) >> 4), hash2(4, x - y, (x + y) >> 4)); // thin crystals on both slants
    const k = (0.35 + needle * 0.65) - edge / deep;
    if (k <= 0) continue;
    c.fillStyle = `rgba(${hash2(3, x, y) > 0.7 ? '255,255,255' : '196,224,246'},${Math.min(0.85, k * 1.1).toFixed(2)})`;
    c.fillRect(x, y, 1, 1);
  }
}

export class Feel {
  constructor(game) {
    this.game = game;
    this.shown = {};
    this.flying = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.sized = '';
  }

  update() {
    const { player } = this.game;
    const now = player.dead ? { frost: 0, faint: 0, wound: 0 } : feelings(player);
    this.now = now; // for webglPost.js
    const size = `${innerWidth},${innerHeight}`;
    if (now.frost && this.sized !== size) {
      this.sized = size;
      paintFrost($('frost'));
    }
    for (const [id, v] of Object.entries(now)) {
      const k = Math.round(v * 20) / 20;
      if (this.shown[id] === k) continue;
      this.shown[id] = k;
      $(id).style.opacity = k;
      $(id).hidden = !k;
    }
  }

  /** A picture of an item flies in an arc from a spot in the world to the Bag button. */
  toBag(item, x, y) {
    const { hud, camera } = this.game;
    if (this.flying >= FLYERS || this.calm.matches || document.hidden) return;
    const bag = $('bag').getBoundingClientRect();
    if (!bag.width) return;
    const from = [(x * camera.scale - camera.ox) / camera.dpr, (y * camera.scale - camera.oy) / camera.dpr];
    const to = [bag.left + bag.width / 2, bag.top + bag.height / 2];
    if (from[0] < 0 || from[1] < 0 || from[0] > innerWidth || from[1] > innerHeight) return;
    this.flying++;
    const e = document.createElement('div');
    e.className = 'flyer';
    e.append(hud.icon(item));
    document.body.append(e);
    const steps = 9; // a thrown curve, as whole px
    const high = Math.min(120, 40 + Math.abs(to[0] - from[0]) * 0.12);
    const frames = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const [u, v] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * high];
      return { transform: `translate(${Math.round(u)}px, ${Math.round(v)}px) scale(${(1.15 - t * 0.5).toFixed(2)})`, opacity: i === steps ? 0.2 : 1 };
    });
    const flight = e.animate(frames, { duration: 560 + Math.random() * 120, easing: 'cubic-bezier(.35,0,.7,1)' });
    flight.onfinish = flight.oncancel = () => {
      this.flying--;
      e.remove();
      $('bag').animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], 170);
    };
  }
}
