// How someone feels, and the little signs that show it: over their heads in the world, and on
// their pictures in the Family panel. moodOf() is plain logic; the rest paints.
import { createPixelCanvas } from './palette.js';

/**
 * now: {alert, hurt, hungry, cold, joy, asleep, busy}, each true or false. The most pressing one shows.
 * Returns {sign, face}: a row of SIGNS or null, and the face in survivor.js or null.
 */
export function moodOf({ alert, hurt, hungry, cold, joy, asleep, busy }) {
  if (alert) return { sign: 'alert', face: null };
  if (hurt) return { sign: 'hurt', face: 'hurt' };
  if (hungry) return { sign: 'hungry', face: null };
  if (cold) return { sign: 'cold', face: 'cold' };
  if (joy) return { sign: 'happy', face: 'happy' };
  if (asleep) return { sign: 'asleep', face: 'blink' };
  return { sign: busy ? 'working' : null, face: null };
}

const INK = { k: '#2a1a14', r: '#d8433e', R: '#9c2430', p: '#ff9a92', b: '#5fa8d8', B: '#2f6ca4', w: '#ffffff', o: '#c87a3a', O: '#8a4a22', y: '#f0b43c', g: '#c9bda4', v: '#6a5aa0' };
export const SIGNS = {
  happy: ['...........', '..rr...rr..', '.rpprrrrrr.', '.rprrrrrrr.', '.rrrrrrrrR.', '..rrrrrrR..', '...rrrrR...', '....rrR....', '.....R.....', '...........'],
  hungry: ['......ooo..', '....oooooo.', '...oyoooooO', '...oyoooooO', '...ooooooOO', '....oooOOO.', '...kwOOO...', '.wwwk......', '.wwk.......', '..w........'],
  cold: ['.....b.....', '..b.bbb.b..', '...b.b.b...', '.b..bBb..b.', 'bbbbBwBbbbb', '.b..bBb..b.', '...b.b.b...', '..b.bbb.b..', '.....b.....', '...........'],
  hurt: ['..kkkkkkk..', '.kwwwwwwgk.', '.kwwwwwwgk.', '.kwkkwkkgk.', '.kwkkwkkgk.', '.kwwwkwwgk.', '..kwwwwgk..', '..kwkwkgk..', '...kkkkk...', '...........'],
  alert: ['....rrr....', '....rrR....', '....rrR....', '....rrR....', '....rrR....', '.....R.....', '...........', '....rrr....', '....rrR....', '...........'],
  asleep: ['......vvvvv', '.........v.', '........v..', '.vvvv..v...', '...v..vvvvv', '..v........', '.vvvv......', '...........', '...........', '...........'],
  working: ['.kkkkkkkkk.', '.kwggggggk.', '.kggggggvk.', '.kggggggvk.', '.kkkkokkkk.', '....koOk...', '....koOk...', '....koOk...', '....koOk...', '....kkkk...'],
  idea: ['...yyyyy...', '..ywyyyyy..', '..ywyyyyo..', '..yyyyyyo..', '..yyyyyyo..', '...yyyyo...', '....yyo....', '....ggg....', '....kkk....', '...........'],
};
export const EMOTE = { w: 17, h: 18 }; // px, with the tail

const made = new Map();

/** A speech bubble with a sign in it, as a small canvas. */
export function emotePicture(sign) {
  let img = made.get(sign);
  if (img) return img;
  img = createPixelCanvas(EMOTE.w, EMOTE.h, (c) => {
    const box = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
    box('#2a1a14', 1, 0, 15, 15);
    box('#2a1a14', 0, 1, 17, 13);
    box('#2a1a14', 6, 15, 5, 1);
    box('#2a1a14', 7, 16, 3, 1);
    box('#2a1a14', 8, 17, 1, 1);
    box('#f7ecd0', 1, 1, 15, 13);
    box('#d9c79c', 2, 13, 13, 1);
    box('#f7ecd0', 7, 14, 3, 1);
    box('#f7ecd0', 8, 15, 1, 1);
    SIGNS[sign].forEach((row, y) => [...row].forEach((k, x) => INK[k] && box(INK[k], x + 3, y + 3, 1, 1)));
  });
  made.set(sign, img);
  return img;
}

/** Is the sign up at this time? Signs come and go, so a village is not full of them. seed: any number. */
export const signUp = (time, seed = 0) => (time + seed * 1.7) % 7 < 2.6;

/** Draws a sign whose tail ends at (x, y), hopping up a little as it comes. */
export function drawEmote(r, sign, x, y, time, seed = 0) {
  const t = (time + seed * 1.7) % 7;
  const up = t < 0.12 ? 3 : t < 0.22 ? -2 : Math.round(Math.sin(t * 3) * 0.8);
  r.image(emotePicture(sign), 0, 0, EMOTE.w, EMOTE.h, Math.round(x - 8), Math.round(y - EMOTE.h + up));
}
