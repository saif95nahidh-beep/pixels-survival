// What people carry on their bodies: things on the back, a shield or staff in the other hand, and
// what hangs from the belt. Painted into the frames by survivor.js, so it moves and turns with the body.
//
//   outfit.back   quiver, basket, pack, cloak, wolfcloak, eldercloak, roundshield or kiteshield
//   outfit.off    roundshield, kiteshield, heatershield or staff
//
// Coordinates are those of the head, see survivor.js: the shoulders are at y = 23, the belt at 42.
import { CLOTH, LINE, inEllipse, noise, shade } from './cloth.js';

const CLOAKS = { cloak: CLOTH.scarlet, wolfcloak: CLOTH.wolf, eldercloak: CLOTH.jerkin };
const WAIST_UP = /^(quiver|basket|pack)$/;
const middle = (fig) => (fig.view === 'side' ? 9 : 16);

/** behind: what the body covers; then again for what lies over it. */
export function paintGear(fig, pose, { back, off }, behind) {
  const over = fig.view === 'back';
  if (back) {
    if (CLOAKS[back]) cloak(fig, CLOAKS[back], behind);
    else if (behind !== over || (!behind && fig.view === 'front')) BACK[back]?.(fig, behind);
    if (!behind && fig.view !== 'back' && WAIST_UP.test(back)) straps(fig, back);
  }
  if (off === 'staff') {
    if (behind === over) staff(fig, pose);
  } else if (off && behind === (fig.view !== 'front')) {
    const [x, y] = fig.view === 'front' ? [4, 40] : fig.view === 'back' ? [28, 40] : at(pose, pose.far ?? [9, -34]);
    shield(fig, off, x - (fig.view === 'side' ? fig.hx : 0), y - (fig.view === 'side' ? fig.hy : 0) - 2, fig.view === 'back' ? 7 : 8.5);
  }
}

/** Where a hand is, in the coordinates of the body. */
const at = (pose, [x, y]) => [Math.round(x + pose.w / 2), Math.round(y + pose.h - 2)];

function straps(fig, back) {
  if (fig.view === 'side') {
    for (let k = 0; k < 12; k++) fig.head(6 + Math.round(Math.sin(k / 3.6) * 5), 23 + k, shade(CLOTH.leather, k % 4 ? 0.6 : 0.35));
    return;
  }
  if (back === 'quiver') { // one belt across the chest
    for (let k = 0; k < 17; k++) for (const w of [0, 1]) fig.head(23 - k + w, 24 + k, shade(CLOTH.leather, w ? 0.35 : 0.7));
    return;
  }
  for (const side of [-1, 1]) for (let y = 23; y < 35; y++) for (const w of [0, 1]) fig.head(16 + side * 6 + w, y, shade(CLOTH.leather, w ? 0.3 : y % 5 ? 0.65 : 0.9));
}

function arrows(fig, x, y) {
  for (const [dx, dy] of [[-2, 0], [0, -3], [2, -1], [3, 1]]) {
    for (let k = 0; k < 7; k++) fig.head(x + dx, y + dy + k, shade(CLOTH.rope, 0.5));
    for (const [a, b] of [[-1, 0], [1, 0], [0, 0], [-1, 1], [1, 1], [0, -1]]) fig.head(x + dx + a, y + dy + b, a > 0 ? [186, 176, 160] : dx ? [236, 230, 214] : [196, 70, 52]);
  }
}

const BACK = {
  quiver(fig) {
    if (fig.view === 'front') return arrows(fig, 27, 15);
    if (fig.view === 'side') {
      arrows(fig, -1, 14);
      return fig.mass((v, x, y) => y > 19 && y < 41 && Math.abs(x + 1 + (y - 20) * 0.06) < 3.6, CLOTH.leather, { seed: 41, grain: 0.2 });
    }
    arrows(fig, 23, 14);
    fig.mass((v, x, y) => y > 18 && y < 43 && Math.abs(x - 23 + (y - 19) * 0.42) < 4, CLOTH.leather, { seed: 41, grain: 0.2 });
    for (let k = 0; k < 8; k++) for (const y of [22, 38]) fig.head(Math.round(19.5 - (y - 19) * 0.42) + k, y, shade(CLOTH.rope, 0.7));
    return undefined;
  },
  basket(fig) {
    if (fig.view === 'front') return undefined;
    const [cx, w] = fig.view === 'side' ? [-3, 6.5] : [16, 10];
    const test = (v, x, y) => y > 20 && y < 43 && Math.abs(x - cx) < w - Math.max(0, y - 34) * 0.35;
    fig.mass(test, CLOTH.wicker, { seed: 42, grain: 0.12 });
    for (let y = 21; y < 43; y++) for (let x = cx - 12; x < cx + 13; x++) if (test(fig.view, x, y)) fig.head(x, y, shade(CLOTH.wicker, (y < 24 ? 0.85 : 0.6 + (((x >> 1) + (y >> 1)) & 1 ? 0.16 : -0.2)) - Math.abs(x - cx) * 0.02 - (y - 21) * 0.008));
    return undefined;
  },
  pack(fig) {
    const roll = (v, x, y) => (v === 'side' ? inEllipse(x, y, -3, 20, 4.4, 4.2) : Math.abs(x - 16) < 12 && Math.abs(y - 20) < 3.6);
    if (fig.view === 'front') return undefined;
    const [cx, w] = fig.view === 'side' ? [-3, 6] : [16, 9.5];
    fig.mass((v, x, y) => y > 22 && y < 43 && Math.abs(x - cx) < w && (y < 41 || Math.abs(x - cx) < w - 2), CLOTH.leather, { seed: 43, grain: 0.18 });
    fig.mass(roll, CLOTH.linen, { seed: 44, grain: 0.15, dark: 0.22 });
    if (fig.view === 'back') {
      for (const x of [10, 22]) for (let y = 17; y < 35; y++) fig.head(x, y, y === 33 ? [226, 184, 84] : shade(CLOTH.leather, 0.15));
      for (let x = 11; x < 22; x++) { fig.head(x, 32, shade(CLOTH.leather, 0.1)); fig.head(x, 24, shade(CLOTH.leather, 0.95)); }
    }
    return undefined;
  },
  roundshield(fig) { if (fig.view !== 'front') shield(fig, 'roundshield', fig.view === 'side' ? -2 : 16, 33, fig.view === 'side' ? 10 : 11, fig.view === 'side'); },
  heatershield(fig) { if (fig.view !== 'front') shield(fig, 'heatershield', fig.view === 'side' ? -2 : 16, 33, fig.view === 'side' ? 10 : 11, fig.view === 'side'); },
  kiteshield(fig) { if (fig.view !== 'front') shield(fig, 'kiteshield', fig.view === 'side' ? -2 : 16, 33, fig.view === 'side' ? 10 : 11, fig.view === 'side'); },
};

/** A shield with its middle at (cx, cy). thin: seen from its edge. */
function shield(fig, kind, cx, cy, r, thin = false) {
  const kite = kind !== 'roundshield';
  const heater = kind === 'heatershield';
  const rx = thin ? 3 : r;
  const inside = (x, y, less = 0) => {
    const [a, b] = [(x - cx) / Math.max(1, rx - less), (y - cy) / (r - less)];
    return kite ? b > -1 && b < 1.5 && Math.abs(a) < (b < 0.2 ? 0.92 : 0.92 * Math.sqrt(Math.max(0, 1 - ((b - 0.2) / 1.3) ** 2))) : a * a + b * b < 1;
  };
  for (let y = Math.floor(cy - r) - 1; y < cy + r * 1.6; y++) {
    for (let x = Math.floor(cx - r) - 1; x <= cx + r + 1; x++) {
      if (!inside(x, y)) { if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) fig.head(x, y, LINE); continue; }
      const lit = 0.62 - (x - cx) * 0.025 - (y - cy) * 0.025;
      let c;
      if (!inside(x, y, 2)) c = shade(kite ? CLOTH.steel : CLOTH.soot, lit + 0.1); // the rim
      else if (heater) c = Math.abs(x - cx) < 1 || Math.abs(y - cy) < 1 ? shade(CLOTH.steel, lit + 0.25) : shade((x < cx) === (y < cy) ? CLOTH.linen : CLOTH.wool, lit - ((x < cx) === (y < cy) ? 0.2 : 0));
      else if (kite) c = Math.abs(x - cx) < 1.5 || Math.abs(y - cy + 1) < 1.5 ? shade(CLOTH.bronze, lit + 0.2) : shade(CLOTH.scarlet, lit);
      else c = (x - cx + 40) % 4 < 1 ? shade(CLOTH.wicker, 0.12) : shade(CLOTH.wicker, lit - 0.1 + noise(x, y >> 2, 45) * 0.2);
      if (!kite && !thin && Math.hypot(x - cx, y - cy) < 3.2) c = shade(CLOTH.steel, lit + 0.25 - Math.hypot(x - cx + 1, y - cy + 1) * 0.12);
      fig.head(x, y, c);
    }
  }
}

function cloak(fig, ramp, behind) {
  const fur = ramp === CLOTH.wolf;
  const hem = (x) => 60 + Math.round(noise(x >> 1, 3, 46) * (fur ? 7 : 4));
  const opts = { seed: 46, grain: fur ? 0.45 : 0.16, y1: 66, locks: fur ? 0.12 : 0.05 };
  if (behind && fig.view !== 'back') {
    fig.mass((v, x, y) => y > 20 && y < hem(x) && (v === 'side' ? x < 7 && x > -1 - (y - 20) * 0.13 : Math.abs(x - 16) < 12 + (y - 20) * 0.1), ramp, { ...opts, dark: 0.14 });
  }
  if (behind) return;
  if (fig.view === 'back') fig.mass((v, x, y) => y > 19 && y < hem(x) && Math.abs(x - 16) < Math.min(15.5, 8 + (y - 19) * 1.4), ramp, opts);
  else { // the part that lies over the shoulders, and its clasp
    const cx = middle(fig);
    fig.mass((v, x, y) => y > 20 && y < 28 + (v === 'side' ? (x < cx ? 6 : 0) : Math.abs(x - 16) * 0.35) && Math.abs(x - cx) < Math.min(v === 'side' ? 8.5 : 15, 7 + (y - 20) * 2.4) && !(v === 'front' && y > 25 && Math.abs(x - 16) < y - 24), ramp, { ...opts, y1: 40 });
    if (fig.view === 'front') for (const [x, y] of [[16, 24], [15, 24], [16, 25], [15, 25]]) fig.head(x, y, shade(CLOTH.bronze, x === 15 ? 0.95 : 0.6));
  }
}

function staff(fig, pose) {
  const [x, y] = at(pose, pose.hand);
  const put = (a, b, t) => fig.set(a, b, shade(CLOTH.leather, t));
  for (let k = y - 38; k < Math.min(pose.h - 1, y + 28); k++) {
    if (Math.abs(k - y) < 3) continue; // the fingers
    put(x, k, 0.9 - (k % 7 === 0 ? 0.3 : 0));
    put(x + 1, k, 0.45);
  }
  for (let a = 0; a < 5; a += 0.25) { // the crook
    put(Math.round(x + 4 - Math.cos(a) * 4), Math.round(y - 38 - Math.sin(a) * 4), 0.85);
    put(Math.round(x + 4 - Math.cos(a) * 3), Math.round(y - 38 - Math.sin(a) * 3), 0.5);
  }
}

const BELTED = new Set([null, undefined, 'fiberTunic', 'furVest', 'woolTunic']);

/** A pouch, a charm of bone and the loose ends of the rope. */
export function paintBelt(fig, pose, { torso }) {
  if (!BELTED.has(torso) || pose.lying) return;
  const { view } = fig;
  if (pose.mx) return; // bent bodies hide it
  const dot = (x, y, ramp, t) => { if (fig.has(x + fig.hx + 12, y + fig.hy + 14)) fig.head(x, y, shade(ramp, t)); };
  if (view === 'side') {
    for (let y = 43; y < 50; y++) for (let x = 11; x < 16; x++) dot(x, y, CLOTH.leather, y === 45 ? 0.2 : x === 11 || y === 49 ? 0.3 : 0.75 - (x - 11) * 0.06);
    return;
  }
  if (view === 'back') return;
  for (let y = 43; y < 51; y++) {
    for (let x = 9; x < 15; x++) {
      if (y > 48 && (x === 9 || x === 14)) continue;
      dot(x, y, CLOTH.leather, y === 46 && x !== 11 ? 0.15 : x === 9 || y === 50 ? 0.28 : 0.86 - (x - 9) * 0.07 - (y - 43) * 0.03);
    }
  }
  dot(11, 46, CLOTH.trim, 0.9);
  for (let y = 45; y < 50; y++) dot(16, y, CLOTH.trim, y % 4 === 1 ? 1 : 0.75);
  dot(17, 45, CLOTH.trim, 0.8); dot(17, 49, CLOTH.trim, 0.6);
  for (let y = 44; y < 53; y++) { dot(20, y, CLOTH.rope, y & 1 ? 0.8 : 0.4); if (y < 50) dot(22, y, CLOTH.rope, y & 1 ? 0.4 : 0.8); }
  dot(19, 52, CLOTH.rope, 0.9); dot(21, 52, CLOTH.rope, 0.5); dot(21, 50, CLOTH.rope, 0.9); dot(23, 50, CLOTH.rope, 0.5);
}
