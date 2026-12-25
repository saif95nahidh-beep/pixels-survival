// One camera, one mapping. The renderer draws with exactly the numbers that
// screenToWorld() inverts, so a tap always lands on the pixel under the finger.
//
// Units: "css" px are pointer-event coordinates, "device" px are canvas pixels
// (css * dpr), "world" px are art pixels. `scale` is device px per world px.

const LADDER = [1, 2, 3, 4, 5, 6, 8]; // whole steps only, so every art pixel is the same size
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Camera {
  constructor() {
    this.x = 0; // world point at the centre of the view
    this.y = 0;
    this.scale = 2;
    this.targetScale = 2;
    this.dpr = 1;
    this.width = 1; // device px
    this.height = 1;
    this.ox = 0; // device px offset of the world origin, always whole
    this.oy = 0;
    this.touched = false;
    this.shaking = 0; // seconds left of a shake
    this.shakeBy = 0; // world px
    this.steady = false; // for players who asked for less motion
    this.pinching = 0; // seconds until a pinch counts as finished
  }

  resize(cssWidth, cssHeight, dpr) {
    this.dpr = dpr;
    this.width = Math.round(cssWidth * dpr);
    this.height = Math.round(cssHeight * dpr);
    const fit = Math.max(1, Math.round(Math.sqrt(this.width * this.height) / 720));
    this.minScale = Math.max(1, Math.round(fit * 0.4));
    this.maxScale = fit * 3;
    this.targetScale = this.touched ? clamp(Math.round(this.targetScale), this.minScale, this.maxScale) : fit;
    this.scale = this.targetScale;
    this.snap();
  }

  /** Steps to the next zoom stop: +1 in, -1 out. */
  zoomStep(dir) {
    const stops = LADDER.filter((s) => s >= this.minScale && s <= this.maxScale);
    if (dir < 0) stops.reverse();
    const next = stops.find((s) => (s - this.targetScale) * dir > 0.01);
    if (next) this.zoomTo(next);
  }

  zoomTo(scale) {
    this.touched = true;
    this.targetScale = clamp(scale, this.minScale, this.maxScale);
  }

  /** Follows two fingers freely; once they rest, the zoom settles on a whole step. */
  pinch(ratio) {
    this.zoomTo(this.targetScale * ratio);
    this.pinching = 0.25;
  }

  jumpTo(x, y) {
    this.x = x;
    this.y = y;
    this.snap();
  }

  /** A knock of a few world px. A stronger one that is still going on is kept. */
  shake(px = 1, seconds = 0.12) {
    if (this.steady || (this.shaking > 0 && this.shakeBy > px)) return;
    this.shakeBy = px;
    this.shaking = seconds;
  }

  /** Eases towards the target. Exponential, so it feels the same at any frame rate. */
  update(dt, targetX, targetY) {
    this.pinching = Math.max(0, this.pinching - dt);
    this.shaking = Math.max(0, this.shaking - dt);
    if (!this.pinching) this.targetScale = Math.round(this.targetScale);
    const follow = 1 - Math.exp(-dt * 7);
    this.x += (targetX - this.x) * follow;
    this.y += (targetY - this.y) * follow;
    this.scale += (this.targetScale - this.scale) * (1 - Math.exp(-dt * 12));
    if (Math.abs(this.targetScale - this.scale) < 0.004) this.scale = this.targetScale;
    this.snap();
  }

  snap() {
    // A shake moves the world by whole art pixels, and taps still land where they should.
    const k = this.shaking > 0 ? Math.floor(this.shaking / 0.035) : 0;
    const by = k ? Math.max(1, Math.round(this.shakeBy * this.scale)) : 0;
    this.ox = Math.round(this.x * this.scale - this.width / 2) + by * [0, -1, 1, 0][k % 4];
    this.oy = Math.round(this.y * this.scale - this.height / 2) + by * [1, 0, -1, 0][k % 4];
  }

  /** css px on the canvas -> world px. */
  screenToWorld(sx, sy) {
    return { x: (sx * this.dpr + this.ox) / this.scale, y: (sy * this.dpr + this.oy) / this.scale };
  }

  /** world px -> css px on the canvas. */
  worldToScreen(x, y) {
    return { x: (x * this.scale - this.ox) / this.dpr, y: (y * this.scale - this.oy) / this.dpr };
  }

  /** The visible world rectangle, grown by `margin` world px. */
  view(margin = 0) {
    return {
      x0: this.ox / this.scale - margin,
      y0: this.oy / this.scale - margin,
      x1: (this.ox + this.width) / this.scale + margin,
      y1: (this.oy + this.height) / this.scale + margin,
    };
  }
}
