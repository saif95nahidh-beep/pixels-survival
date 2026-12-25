// The per-frame list of everything that stands in the world: what is on screen, in which
// order it is drawn, and which of it lies under a finger. No DOM, no canvas.
//
// An entry has footY, the y of the ground it stands on, and x. It can also have
//   box     {x0, y0, x1, y1}, the picture's rectangle in world px
//   target  what a click on it means; entries without one cannot be clicked
//   tall    a tree: the picture is a crown on a narrow trunk
//   faded   see-through because it hides the player, so clicks pass through as well

/** The rectangle a sprite covers when it stands with its foot at (x, y). */
export function spriteBox(s, x, y) {
  const x0 = Math.round(x - s.w / 2);
  const y0 = Math.round(y - s.h + s.foot);
  return { x0, y0, x1: x0 + s.w, y1: y0 + s.h };
}

export const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Back to front. Ties are broken by x, so two things on one line never flicker. */
export function sortByFoot(list) {
  return list.sort((a, b) => a.footY - b.footY || a.x - b.x);
}

function covers(d, x, y) {
  const { x0, y0, x1, y1 } = d.box;
  const pad = Math.max(0, 14 - Math.min(x1 - x0, y1 - y0) / 2); // small things are easier to hit
  if (x < x0 - pad || x > x1 + pad || y < y0 - pad || y > y1 + pad) return false;
  if (!d.tall) return true;
  const mid = (x0 + x1) / 2;
  if (Math.abs(x - mid) < 15) return true;
  const h = (y1 - y0) * 0.72;
  return ((x - mid) / ((x1 - x0) / 2)) ** 2 + ((y - y0 - h / 2) / (h / 2)) ** 2 < 1;
}

/**
 * The entry seen at world point (x, y): the front-most picture there, or else the
 * nearest foot within `reach`. `list` must be sorted.
 */
export function pick(list, x, y, reach = 26) {
  let near = null;
  let nearD = reach;
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i];
    if (!d.target || d.faded) continue;
    if (covers(d, x, y)) return d;
    const dist = Math.hypot(d.x - x, d.footY - y);
    if (dist < nearD) [near, nearD] = [d, dist];
  }
  return near;
}
