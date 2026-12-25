// Keyboard, mouse and touch, reduced to a direction and a few callbacks.
// Touch: the lower left of the screen is a floating joystick, two fingers pinch
// to zoom, pulling the stick well past its rim runs, and a short tap anywhere else acts on the world.
import { controls } from './ui.js';

const KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const STICK = 52; // css px from centre to full speed
const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';

export class Input {
  /** on: {press(x, y) -> keep it for dragging?, drag(x, y), release(), tap(x, y), zoomStep(dir), pinch(ratio), key(code) -> handled?} */
  constructor(canvas, stickEl, on) {
    this.canvas = canvas;
    this.stickEl = stickEl;
    this.knob = stickEl.firstElementChild;
    this.on = on;
    this.held = new Set();
    this.pointers = new Map();
    this.stick = null;
    this.pointer = { x: 0, y: 0 };
    this.hovering = false; // a mouse is over the world
    this.wheel = 0;

    addEventListener('keydown', (e) => {
      this.shift = e.shiftKey;
      if (typing(e) && e.code !== 'F9' && e.code !== 'Escape') return;
      if (e.code === 'KeyE') this.acting = true; // the action goes on while it is held
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (KEYS[e.code]) {
        this.held.add(e.code);
        e.preventDefault();
      } else if (!e.repeat && on.key(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => {
      this.shift = e.shiftKey;
      this.held.delete(e.code);
      if (e.code === 'KeyE') this.acting = false;
    });
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.moveTo(e));
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => this.up(e));
    canvas.addEventListener('pointerleave', () => { this.hovering = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey) { // trackpad pinch
        on.pinch(Math.exp(-e.deltaY * 0.01));
        return;
      }
      this.wheel += e.deltaMode ? e.deltaY * 30 : e.deltaY;
      if (Math.abs(this.wheel) >= 50) {
        on.zoomStep(this.wheel < 0 ? 1 : -1);
        this.wheel = 0;
      }
    }, { passive: false });
  }

  clear() {
    this.held.clear();
    this.shift = this.acting = false;
    this.on.release?.();
    this.pointers.clear();
    this.endStick();
  }

  get direction() {
    if (this.stick) return { x: this.stick.x, y: this.stick.y, run: this.stick.run };
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      x += KEYS[code][0];
      y += KEYS[code][1];
    }
    return { x: Math.sign(x), y: Math.sign(y), run: this.shift };
  }

  down(e) {
    const { offsetX: x, offsetY: y } = e;
    this.pointer = { x, y };
    if (e.button) return;
    document.activeElement?.blur?.();
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x, y, x0: x, y0: y, t: e.timeStamp, moved: false });
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if ((e.pointerType !== 'mouse' || controls.touch) && !this.stick && this.pointers.size === 1 && x < w * 0.5 && y > h * 0.4) {
      this.stick = { id: e.pointerId, x: 0, y: 0, cx: x, cy: y, t: e.timeStamp };
      this.stickEl.classList.add('active');
      this.stickEl.style.left = `${x}px`;
      this.stickEl.style.top = `${y}px`;
      this.stickEl.style.bottom = 'auto';
    } else if (this.stick && this.pointers.size === 2 && Math.hypot(this.stick.x, this.stick.y) < 0.25 && e.timeStamp - this.stick.t < 300) {
      this.endStick(); // two fingers landed together: a pinch, not a walk
    } else if (this.on.press?.(x, y)) {
      const p = this.pointers.get(e.pointerId);
      p.drag = true;
      if (e.pointerType === 'mouse') { // a finger may still be about to pinch
        p.began = true;
        this.on.drag(x, y);
      }
    }
    this.gap = 0;
  }

  moveTo(e) {
    const { offsetX: x, offsetY: y } = e;
    this.hovering = e.pointerType === 'mouse';
    this.pointer = { x, y };
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    p.x = x;
    p.y = y;
    if (Math.hypot(x - p.x0, y - p.y0) > 10) p.moved = true;
    if (this.stick?.id === e.pointerId) {
      let dx = (x - this.stick.cx) / STICK;
      let dy = (y - this.stick.cy) / STICK;
      const len = Math.hypot(dx, dy);
      this.stick.run = len > 1.5; // pulled well past the rim
      this.stickEl.classList.toggle('run', this.stick.run);
      if (len > 1) [dx, dy] = [dx / len, dy / len];
      this.stick.x = dx;
      this.stick.y = dy;
      this.knob.style.transform = `translate(${dx * STICK}px, ${dy * STICK}px)`;
      return;
    }
    const free = [...this.pointers].filter(([id]) => id !== this.stick?.id).map(([, q]) => q);
    if (free.length === 2) {
      const gap = Math.hypot(free[0].x - free[1].x, free[0].y - free[1].y);
      if (this.gap) this.on.pinch(gap / this.gap);
      this.gap = gap;
      free[0].moved = free[1].moved = true;
      free[0].drag = free[1].drag = false;
    } else if (p.drag && (p.began || p.moved)) {
      p.began = true;
      this.on.drag(x, y);
    }
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    this.gap = 0;
    if (this.stick?.id === e.pointerId) this.endStick();
    if (p?.drag) {
      if (!p.began && e.type === 'pointerup') this.on.drag(p.x, p.y);
      this.on.release();
      return;
    }
    if (p && !p.moved && e.type === 'pointerup' && e.timeStamp - p.t < 400) this.on.tap(p.x, p.y);
  }

  endStick() {
    this.stick = null;
    this.stickEl.classList.remove('active', 'run');
    this.stickEl.removeAttribute('style');
    this.knob.style.transform = '';
  }
}
