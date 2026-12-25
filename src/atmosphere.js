// Smoke, embers, mist and fireflies. Nothing here has a state of its own: every
// particle's place follows from the time and its number, so none need to be kept.
import { isBurning } from './fire.js';
import { hash2 } from './noise.js';
import { CORE } from './worldGen.js';
import { PALETTE, createPixelCanvas, rgb } from './palette.js';

const SMOKE = { lit: 9, blazing: 15, ash: 4 }; // puffs
const EMBERS = { lit: 8, blazing: 20 };
const FLY_HOMES = { bush: 0.4, berrybush: 0.6, reeds: 0.55, fern: 0.12 }; // chance that fireflies live there
const MIST = { w: 300, h: 44, stepX: 330, stepY: 150 };
const rgba = (c, a) => `rgba(${c.join(',')},${a.toFixed(3)})`;
const GREY = [['#5b5a63', '#77767d'], ['#8a8890', '#a8a5a6']].map((pair) => pair.map(rgb)); // under side, lit side
const FIRE = [PALETTE.fireCore, PALETTE.fireMid, PALETTE.fireEdge].map(rgb);
const FLY = [rgb('#ffe08a'), rgb('#f2b84a')];

const seen = (o, view, up = 0) => o.x > view.x0 - 60 && o.x < view.x1 + 60 && o.y > view.y0 - 20 && o.y < view.y1 + up;
const place = (o) => (o.x * 31 + o.y * 17) | 0;

/** Puffs that swell, drift with the wind and thin out. Drawn before the darkness, so night dims them. */
export function drawSmoke(r, fires, view, time, amount = 1) {
  for (const o of fires) {
    const puffs = Math.ceil((SMOKE[o.state] ?? 0) * amount);
    if (!puffs || !seen(o, view, 190)) continue;
    const ash = o.state === 'ash';
    const rise = ash ? 46 : o.state === 'blazing' ? 150 : 105;
    const from = ash ? 6 : o.state === 'blazing' ? 60 : 42;
    for (let layer = 0; layer < 2; layer++) {
      for (let k = layer; k < puffs; k += 2) {
        const life = time * (0.16 + layer * 0.05) + k / puffs + hash2(place(o), k, 1) * 0.1;
        const t = life - Math.floor(life);
        const size = (ash ? 2 : 4) + Math.round(t * (ash ? 4 : 11 + layer * 3));
        const wind = Math.sin(time * 0.3 + o.x) * 10 + 9;
        const x = Math.round(o.x + Math.sin(t * 6 + k * 1.7) * (2 + t * 8) + wind * t * t * 2);
        const y = Math.round(o.y - from - t * rise);
        const alpha = (ash ? 0.2 : 0.3) * Math.min(1, t * 7) * (1 - t) ** 1.3;
        const [under, top] = GREY[layer];
        r.rect(x - (size >> 1), y - (size >> 1), size, size, rgba(under, alpha));
        r.rect(x - (size >> 1) - 1, y - (size >> 1) - 1, Math.ceil(size * 0.6), Math.ceil(size * 0.5), rgba(top, alpha));
      }
    }
  }
}

/** Glowing specks that rise from flames and cool from yellow to red. */
function embers(r, x0, y0, n, reach, time, seed) {
  for (let k = 0; k < n; k++) {
    const life = time * (0.35 + hash2(seed, k, 2) * 0.3) + hash2(seed, k, 3);
    const t = life - Math.floor(life);
    const turn = Math.floor(life);
    const side = hash2(seed + k, turn, 4) - 0.5;
    const x = Math.round(x0 + side * reach * 0.24 + Math.sin(t * 9 + k * 2) * (1 + t * 7) + t * t * 14);
    const y = Math.round(y0 - t * reach * (0.6 + hash2(seed + k, turn, 5) * 0.4));
    if (t > 0.6 && Math.sin(time * 22 + k * 3) < -0.2) continue; // going out
    const size = t < 0.35 && k % 3 === 0 ? 2 : 1;
    r.rect(x, y, size, size, rgba(FIRE[t < 0.25 ? 0 : t < 0.6 ? 1 : 2], 1 - t * 0.6));
  }
}

export function drawEmbers(r, fires, view, time, amount = 1, sparks = []) {
  for (const s of sparks) embers(r, s.x, s.y, Math.ceil(s.n * amount), 44, time, place(s));
  for (const o of fires) {
    if (!isBurning(o) || !seen(o, view, 150)) continue;
    const big = o.state === 'blazing';
    embers(r, o.x, o.y - (big ? 40 : 26), Math.ceil(EMBERS[o.state] * amount), big ? 130 : 80, time, place(o));
  }
}

export function drawTorchEmbers(r, x, y, time, amount = 1) {
  embers(r, x, y, Math.ceil(4 * amount), 34, time, 7);
}

let mistArt = null;

/** Three long, flat clouds with stepped edges. */
function buildMist() {
  return [0, 1, 2].map((v) => createPixelCanvas(MIST.w, MIST.h, (c) => {
    for (const [ring, alpha] of [[1, 0.3], [0.78, 0.35], [0.52, 0.4]]) {
      c.fillStyle = `rgba(168,186,206,${alpha})`;
      for (let y = 0; y < MIST.h; y += 2) {
        let half = 0;
        for (let k = 0; k < 4; k++) { // the widest of four overlapping lobes decides each row
          const cy = MIST.h * (0.3 + hash2(v, k, 1) * 0.4);
          const ry = MIST.h * (0.2 + hash2(v, k, 2) * 0.3) * ring;
          const d = Math.abs(y - cy) / ry;
          if (d < 1) half = Math.max(half, Math.sqrt(1 - d * d) * MIST.w * (0.24 + hash2(v, k, 3) * 0.24) * ring);
        }
        const wave = Math.round(Math.sin(y * 0.5 + v * 2) * 8);
        if (half) c.fillRect(Math.round(MIST.w / 2 - half + wave), y, Math.round(half * 2), 2);
      }
    }
  }));
}

/** Bands of mist drifting slowly over the land, thickest by the water and gone around fires. */
export function drawMist(r, gen, lights, view, time, strength, amount = 1) {
  if (strength < 0.02) return;
  mistArt ??= buildMist();
  const drift = time * 7;
  for (let j = Math.floor((view.y0 - MIST.h) / MIST.stepY); j <= Math.floor(view.y1 / MIST.stepY); j++) {
    const speed = drift * (0.7 + hash2(21, j, 0) * 0.6);
    for (let i = Math.floor((view.x0 - speed - MIST.w) / MIST.stepX); i <= Math.floor((view.x1 - speed) / MIST.stepX); i++) {
      if (hash2(22, i, j) > 0.3 + 0.5 * amount) continue;
      const x = Math.round(i * MIST.stepX + speed);
      const y = Math.round(j * MIST.stepY + hash2(23, i, j) * 70);
      const cx = x + MIST.w / 2;
      const cy = y + MIST.h / 2;
      const water = Math.max(0, 1 - Math.max(0, gen.riverDistance(cx, cy)) / 260);
      let alpha = strength * (0.16 + 0.2 * water) * (0.75 + 0.25 * Math.sin(time * 0.2 + i * 2 + j));
      for (const l of lights) { // warm air clears it
        const gap = Math.hypot(Math.max(0, Math.abs(cx - l.x) - MIST.w * 0.4), cy - l.y);
        alpha *= Math.max(0, Math.min(1, gap / (l.radius * 0.7) - 0.25));
      }
      if (alpha > 0.01) r.image(mistArt[Math.floor(hash2(24, i, j) * 3)], 0, 0, MIST.w, MIST.h, x, y, false, alpha);
    }
  }
}

/** Warm lights that wander around bushes and reeds, blinking in their own time. */
export function drawFireflies(r, world, view, time, strength, amount = 1) {
  if (strength < 0.05) return;
  world.eachObject(view.x0 - 40, view.y0 - 40, view.x1 + 40, view.y1 + 80, (o, picked) => {
    if (o.lift || !FLY_HOMES[o.type]) return;
    const id = place(o);
    if (hash2(id, 1, 31) > FLY_HOMES[o.type] * amount) return;
    const n = 1 + Math.floor(hash2(id, 2, 31) * 3);
    for (let k = 0; k < n; k++) {
      const a = hash2(id, k, 32) * 6.28;
      const glow = Math.sin(time * (0.8 + hash2(id, k, 33) * 0.7) + a * 3) * 1.3 * strength;
      if (glow < 0.15) continue;
      const x = Math.round(o.x + Math.sin(time * 0.37 + a) * 30 + Math.sin(time * 0.9 + a * 2) * 9);
      const y = Math.round(o.y - 24 + Math.cos(time * 0.29 + a * 1.7) * 18 + Math.sin(time * 1.1 + a) * 5);
      const v = Math.min(1, glow);
      r.rect(x - 3, y - 2, 8, 6, rgba(FLY[1], v * 0.1));
      r.rect(x - 2, y - 3, 6, 8, rgba(FLY[1], v * 0.1));
      r.rect(x - 1, y - 1, 4, 4, rgba(FLY[1], v * 0.3));
      r.rect(x, y, 2, 2, rgba(FLY[0], v));
    }
  });
}

const AIR = 128; // px: each square of this size has particles of its own biome
const CORE_OF = Object.fromEntries(Object.entries(CORE).flatMap(([core, kinds]) => kinds.map((k) => [k, core])));
const LEAF = { forest: ['#7ea84a', '#5f8a3a', '#b98a3c'], woodland: ['#a9c05a', '#d98a2c', '#7ea84a'] };
const zones = { gen: null, at: new Map() };

/** The biome in the middle of a square, remembered. */
function zoneOf(gen, i, j) {
  if (zones.gen !== gen) Object.assign(zones, { gen, at: new Map() });
  const key = i * 65536 + j;
  let z = zones.at.get(key);
  if (z === undefined) {
    z = gen.biomeAt((i + 0.5) * AIR, (j + 0.5) * AIR);
    if (zones.at.size > 3000) zones.at.clear();
    zones.at.set(key, z);
  }
  return z;
}

/** A thread of moving air: it draws itself along the wind, curls at the tip and is gone. */
function windStreak(r, x0, y0, life, dir, gust, lit) {
  const t = (life - Math.floor(life)) / 0.42;
  if (t > 1 || gust < 0.35) return;
  const n = 26;
  const head = Math.floor(t * n * 1.8);
  for (let k = Math.max(0, head - 15); k < Math.min(n, head); k++) {
    const curl = Math.max(0, k - 17) / 9;
    const x = Math.round(x0 + dir * (k * 3.2 - curl * curl * 24));
    const y = Math.round(y0 + Math.sin(k * 0.19 + x0) * 6 - Math.sin(curl * 2.6) * 11);
    const alpha = 0.42 * lit * Math.sin(((head - k) / 15) * Math.PI) * gust;
    if (alpha > 0.03) r.rect(x, y, 3, 1, `rgba(226,240,232,${alpha.toFixed(2)})`);
  }
}

const WINGS = [['#f0a63a', '#b5611f'], ['#f6e08a', '#c79a34'], ['#eef0f4', '#a9b4c8'], ['#7fb6ea', '#3f74b8']];

/** Flutters about one spot on a crooked round. */
function butterfly(r, x0, y0, time, own) {
  const s = time * 0.5 + own * 40;
  const x = Math.round(x0 + 64 + Math.sin(s * 0.9) * 46 + Math.sin(s * 2.3) * 14);
  const y = Math.round(y0 + 64 + Math.cos(s * 0.7) * 34 + Math.sin(s * 5.1) * 5);
  const [light, dark] = WINGS[Math.floor(own * 97) % 4];
  const open = Math.sin(time * 17 + own * 9) > 0;
  r.rect(x, y, 1, 3, '#1e1815');
  for (const side of [-1, 1]) {
    r.rect(side < 0 ? x - (open ? 3 : 1) : x + 1, y - 1, open ? 3 : 1, 2, light);
    r.rect(side < 0 ? x - (open ? 2 : 1) : x + 1, y + 1, open ? 2 : 1, 2, dark);
  }
}

/**
 * What hangs in the air of each biome: falling leaves in forests, pollen over plains, mist in
 * valleys, dust and shimmering heat in deserts, and snow. rain: how strong the weather is; over
 * snow it falls as more snow.
 */
export function drawAir(r, gen, view, time, { night = 0, rain = 0, amount = 1, nature = null }) {
  const day = 1 - Math.min(1, night * 1.5);
  const lit = 1 - 0.6 * Math.min(1, night); // these are drawn over the darkness
  for (let j = Math.floor(view.y0 / AIR) - 1; j <= Math.floor(view.y1 / AIR); j++) {
    for (let i = Math.floor(view.x0 / AIR) - 1; i <= Math.floor(view.x1 / AIR); i++) {
      const zone = zoneOf(gen, i, j);
      const core = CORE_OF[zone];
      const [x0, y0] = [i * AIR, j * AIR];
      const h = (k, n) => hash2(81 + k, i * 7 + n, j);
      const gust = nature?.gust(x0, y0) ?? 0.5;
      const dir = nature?.breeze.dir ?? 1;
      if (h(9, 1) < 0.42 * amount && Math.abs(dir) > 0.5) windStreak(r, x0 + h(9, 2) * AIR, y0 + h(9, 3) * AIR, time * 0.17 + h(9, 4), Math.sign(dir), gust, lit);
      if (core === 'snow') {
        const n = Math.round((9 + rain * 18) * amount);
        for (let k = 0; k < n; k++) {
          const life = time * (0.14 + h(k, 1) * 0.08 + rain * 0.1) + h(k, 2);
          const t = life - Math.floor(life);
          const x = Math.round(x0 + h(k, 3) * AIR + Math.sin(life * 9 + k) * 9 + t * (26 + rain * 60));
          const y = Math.round(y0 + h(k, 4 + Math.floor(life) % 5) * AIR - 90 + t * 110);
          const size = k % 6 === 0 ? 3 : 2;
          r.rect(x, y, size, size, `rgba(${k % 3 ? '255,255,255' : '176,200,228'},${(0.95 * lit * Math.min(1, t * 6, (1 - t) * 6)).toFixed(2)})`);
        }
      } else if (core === 'desert') {
        for (let k = 0; k < 4 * amount; k++) { // dust runs low over the ground, in gusts
          const life = time * (0.3 + h(k, 1) * 0.2) + h(k, 2);
          const t = life - Math.floor(life);
          const gust = Math.max(0, Math.sin(time * 0.5 - x0 * 0.002 + j));
          const x = Math.round(x0 + h(k, 3) * AIR + t * 120);
          const y = Math.round(y0 + h(k, 4) * AIR + Math.sin(life * 8) * 3);
          r.rect(x, y, 2 + (k % 3) * 2, 1, `rgba(248,226,176,${(0.75 * lit * gust * Math.sin(t * Math.PI)).toFixed(2)})`);
        }
        if (day > 0.3 && zone === 'desert') { // the hot air wavers: thin lines that slide to and fro
          for (let k = 0; k < 3 * amount; k++) {
            const wave = Math.sin(time * 1.7 + h(k, 6) * 6.3);
            if (wave < 0) continue;
            const y = Math.round(y0 + h(k, 7) * AIR - time * 5 % 16);
            const x = Math.round(x0 + h(k, 8) * 70 + Math.sin(time * 3 + y) * 4);
            r.rect(x, y, 26 + k * 9, 1, `rgba(255,244,214,${(0.2 * wave * day).toFixed(3)})`);
            r.rect(x + 7, y + 2, 16 + k * 6, 1, `rgba(150,86,44,${(0.12 * wave * day).toFixed(3)})`);
          }
        }
      } else if (core === 'forest') {
        if (day > 0.3) { // motes that light up where the sun comes through
          for (let k = 0; k < 2 * amount; k++) {
            const life = time * (0.05 + h(k + 2, 1) * 0.04) + h(k + 2, 2);
            const t = life - Math.floor(life);
            const x = Math.round(x0 + h(k + 2, 3) * AIR + Math.sin(life * 14) * 8 + t * 30 * dir);
            const y = Math.round(y0 + h(k + 2, 4) * AIR - t * 18);
            r.rect(x, y, 1 + (k & 1), 1 + (k & 1), `rgba(255,238,170,${(0.7 * Math.sin(t * Math.PI) * day).toFixed(2)})`);
          }
          if (h(5, 1) < 0.1 * amount && rain < 0.2) butterfly(r, x0, y0, time, h(5, 2));
        }
        if (h(0, 9) > 0.7 * amount) continue;
        const life = time * (0.1 + h(1, 1) * 0.05) + h(1, 2);
        const t = life - Math.floor(life);
        const x = Math.round(x0 + h(1, 3) * AIR + Math.sin(life * 16) * 13 + t * (24 + 50 * gust) * dir);
        const y = Math.round(y0 + h(1, 4) * AIR - 70 + t * 100);
        const colors = LEAF[zone];
        const [cr, cg, cb] = rgb(colors[Math.floor(h(1, 5) * colors.length)]);
        const alpha = (0.9 * lit * Math.min(1, t * 5, (1 - t) * 5)).toFixed(2);
        const turn = Math.sin(life * 22) > 0;
        r.rect(x, y, turn ? 3 : 2, turn ? 1 : 2, `rgba(${cr},${cg},${cb},${alpha})`);
      } else if (core === 'plains' && day > 0.1 && rain < 0.4) {
        if (h(5, 1) < 0.14 * amount) butterfly(r, x0, y0, time, h(5, 2));
        for (let k = 0; k < 3 * amount; k++) {
          const life = time * (0.06 + h(k, 1) * 0.05) + h(k, 2);
          const t = life - Math.floor(life);
          const x = Math.round(x0 + h(k, 3) * AIR + t * (40 + 60 * gust) * dir + Math.sin(life * 12 + k) * 6);
          const y = Math.round(y0 + h(k, 4) * AIR - t * 26 + Math.sin(life * 19) * 4);
          const glow = Math.sin(t * Math.PI) * day;
          r.rect(x, y, 2, 2, `rgba(255,244,176,${(0.9 * glow).toFixed(2)})`);
          if (k === 0) r.rect(x - 2, y - 2, 6, 6, `rgba(255,236,150,${(0.22 * glow).toFixed(2)})`);
        }
      } else if (zone === 'valley' && h(0, 9) < 0.34 * amount) { // mist creeps along the valley floor
        mistArt ??= buildMist();
        const x = Math.round(x0 - 90 + Math.sin(time * 0.05 + h(0, 1) * 6) * 60);
        const alpha = (0.13 + 0.1 * rain) * (0.7 + 0.3 * Math.sin(time * 0.17 + i * 2 + j));
        r.image(mistArt[Math.floor(h(0, 2) * 3)], 0, 0, MIST.w, MIST.h, x, Math.round(y0 + h(0, 3) * 80), false, alpha);
      }
    }
  }
}
