// Draws anyone who walks on two legs, with what they hold. A body has x, y, art, animator,
// and wading; the art comes from composeSurvivor(), the frame from its animator.
import { CLIPS } from './animator.js';
import { drawHeld, inFarHand } from './heldArt.js';
import { ITEMS } from './items.js';
import { flashOf, mirrorOf, outlineOf } from './targetArt.js';
import { drawStoneFoam } from './water.js';

/** Is what the hand holds drawn turned to the left? */
const mirrored = ({ animator }) => animator.left || animator.view === 'back';

/** Where the flame of a held torch is, in the world. */
export function flameOf(body) {
  const { hand } = body.animator.pick(body.art);
  const [x, y] = hand ?? [0, -30];
  return { x: body.x + (body.animator.left ? -x : x) + (mirrored(body) ? -19 : 19), y: body.y + 2 + y - 26 };
}

/** A thin line round someone, see targetArt.js. */
export function outlineBody(r, body, color, alpha) {
  const { frame } = body.animator.pick(body.art);
  if (!body.wading) r.sprite([outlineOf(frame, color)], 0, body.x, body.y + 2, body.animator.left, alpha);
}

const DEPTH = { wade: 11, swim: 30 }; // px of the body that are under water
const REACH = { chop: 34, mine: 34, swing: 36 };

/** The air a tool cuts through, from its wind-up to the blow. */
function trail(r, body, held, hx, y) {
  const { animator } = body;
  const reach = REACH[animator.state];
  const { index } = animator;
  if (!reach || index < 2 || index > 3 || !ITEMS[held]?.hand || ITEMS[held].guard) return;
  const { frames } = CLIPS[animator.state];
  const [from, to] = [frames[index - 1][1], frames[index][1]];
  r.arc(body.x + (animator.left ? -hx : hx), y, reach, from, to, index === 2 ? 0.9 : 0.6, animator.left);
}

/** held: the id of what is in the hand, or null. */
export function drawBody(r, body, held, alpha = 1) {
  const { animator } = body;
  const { frame, hand, far, angle } = animator.pick(body.art);
  const s = animator.left ? mirrorOf(frame)[0] : frame;
  const y = body.y + 2;
  const tool = () => {
    if (!held || !hand || angle === null) return;
    const [hx, hy] = (inFarHand(held) && far) || hand;
    trail(r, body, held, hx, y + hy);
    drawHeld(r, held, body.x + (animator.left ? -hx : hx), y + hy, angle, mirrored(body), alpha, !!CLIPS[animator.state].views);
  };
  const behind = animator.view === 'back';
  if (behind) tool();
  const flash = alpha === 1 && animator.flash > 0 ? Math.min(1, animator.flash / 0.2) * 0.8 : 0;
  if (body.wading) { // only the part above the water shows, with foam where the water meets it
    const h = s.h - s.foot - (animator.state === 'swim' ? DEPTH.swim : DEPTH.wade);
    const x = Math.round(body.x - s.w / 2);
    r.image(s.img, s.sx, s.sy, s.w, h, x, Math.round(y - h + 2), false, alpha);
    if (flash) r.image(flashOf(s).img, 0, 0, s.w, h, x, Math.round(y - h + 2), false, flash);
    if (alpha === 1) {
      r.rect(body.x - 13, y + 1, 26, 1, 'rgba(226,240,234,0.75)');
      r.rect(body.x - 9, y + 4, 18, 1, 'rgba(190,222,222,0.4)');
      drawStoneFoam(r, body.x, y + 1, animator.state === 'swim' ? 40 : 30, 7, r.time);
    }
  } else {
    r.sprite([s], 0, body.x, y, false, alpha);
    if (flash) r.sprite([flashOf(s)], 0, body.x, y, false, flash);
  }
  if (!behind) tool();
}
