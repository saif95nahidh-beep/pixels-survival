// A small display of how the game runs: frames, chunks and entities. F3, or the game menu.
// The numbers are counted on every frame and written twice a second, into text that is already there.
const KEY = 'pixels-survival-debug';
const EVERY = 500; // ms
const $ = (id) => document.getElementById(id);

export class DebugHud {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.frames = 0;
    this.since = 0;
    this.slowest = 0; // ms, the longest wait between two frames
    this.last = 0;
    this.text = ['debugFps', 'debugChunks', 'debugEntities'].map((id) => $(id).appendChild(document.createTextNode('')));
    try { this.toggle(localStorage.getItem(KEY) === 'on'); } catch { /* off then */ }
  }

  toggle(open = !this.isOpen) {
    this.isOpen = open;
    this.frames = this.since = this.last = 0;
    $('debug').hidden = !open;
    try { localStorage.setItem(KEY, open ? 'on' : 'off'); } catch { /* until the page closes */ }
    this.game.gamePanel?.show();
  }

  /** Everyone and everything that moves by itself. */
  get entities() {
    const { survival, herd, villagers, pests } = this.game;
    return 1 + survival.animals.list.length + herd.list.length + villagers.bodies.size + pests.list.length;
  }

  /** Every frame. now: ms, from the clock of the page, because the time of the game is capped. */
  frame(now) {
    if (!this.isOpen) return;
    if (this.last && now - this.last > this.slowest) this.slowest = now - this.last;
    this.last = now;
    if (!this.since) this.since = now;
    else this.frames++;
    if (now - this.since < EVERY) return;
    const { renderer: { stats }, world } = this.game;
    const [fps, chunks, entities] = this.text;
    fps.data = `${Math.round((this.frames * 1000) / (now - this.since))} FPS, slowest ${Math.round(this.slowest)} ms`;
    chunks.data = `${stats.chunks} chunks drawn, ${world.chunks.size} known`;
    entities.data = `${this.entities} entities, ${stats.drawn} sprites`;
    this.frames = this.slowest = 0;
    this.since = now;
  }
}
