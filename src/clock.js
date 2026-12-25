// In-game time, and the colour of the light that goes with it.
import { DAY_SECONDS, START_HOUR } from './config.js';

// hour, light colour (r, g, b)
const LIGHT = [
  [0, 66, 80, 138], [4.5, 66, 80, 138], [6, 186, 142, 138], [7.5, 255, 236, 208], [9, 255, 255, 255],
  [16, 255, 255, 255], [18, 255, 214, 162], [19.5, 164, 136, 160], [21, 82, 92, 146], [24, 66, 80, 138],
];

export class Clock {
  constructor() {
    this.day = 1;
    this.hour = START_HOUR;
    this.frozen = false;
  }

  update(dt) {
    if (this.frozen) return;
    this.hour += (dt / DAY_SECONDS) * 24;
    if (this.hour >= 24) {
      this.hour -= 24;
      this.day++;
    }
  }

  /** Jumps ahead, even while time is frozen. */
  skip(hours) {
    this.hour += hours;
    while (this.hour >= 24) {
      this.hour -= 24;
      this.day++;
    }
  }

  get phase() {
    const h = this.hour;
    if (h >= 5 && h < 8) return 'Dawn';
    if (h >= 8 && h < 17) return 'Day';
    if (h >= 17 && h < 21) return 'Evening';
    return 'Night';
  }

  get time() {
    const m = Math.floor(this.hour * 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  get ambient() {
    const i = LIGHT.findIndex((k) => k[0] > this.hour);
    const a = LIGHT[i - 1];
    const b = LIGHT[i];
    const t = (this.hour - a[0]) / (b[0] - a[0]);
    return [1, 2, 3].map((k) => Math.round(a[k] + (b[k] - a[k]) * t));
  }

  /** 0 in full daylight, 1 at midnight. */
  get night() {
    return Math.min(1, (255 - this.ambient[1]) / 170);
  }
}
