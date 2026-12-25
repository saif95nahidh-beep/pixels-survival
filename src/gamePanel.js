// The game menu: saving, taking the game along as a file and bringing one back, sound, and the
// controls. A web view without downloads can copy the game as text and paste it instead.
import { handOver } from './install.js';
import { exportGame, readSave, saveGame } from './save.js';
import { controls } from './ui.js';
import { ERAS } from './recipes.js';

const $ = (id) => document.getElementById(id);

export class GamePanel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.waiting = null; // {save, text}: read and checked, but not yet loaded
    this.before = null; // the game as it was before another one was loaded, to go back to
    $('menu').addEventListener('click', () => this.toggle());
    $('gameClose').addEventListener('click', () => this.toggle(false));
    $('gameSave').addEventListener('click', () => this.say(saveGame(game) ? `Saved. Day ${game.clock.day}, ${game.clock.time}.` : 'This device has no room to save. Export the game to a file instead.', !saveGame(game)));
    $('gameExport').addEventListener('click', () => this.download());
    $('gameCopy').addEventListener('click', () => this.copy());
    $('gameImport').addEventListener('click', () => $('gameFile').click());
    $('gameFile').addEventListener('change', async () => {
      const [file] = $('gameFile').files;
      if (!file) return;
      let text = '';
      try { text = await file.text(); } catch { /* said below: nothing in it */ }
      $('gameFile').value = ''; // the same file can be chosen again
      this.offer(text);
    });
    $('gamePaste').addEventListener('click', () => this.showText(''));
    $('gameRead').addEventListener('click', () => this.offer($('gameText').value));
    $('gameYes').addEventListener('click', () => this.replace());
    $('gameNo').addEventListener('click', () => this.offer(null));
    $('gameBack').addEventListener('click', () => {
      this.offer(this.before);
      this.replace();
    });
    $('gameMute').addEventListener('click', () => game.hud.toggleSound());
    $('gameVolume').addEventListener('input', () => {
      game.audio.set({ volume: Number($('gameVolume').value) });
      game.audio.play('click');
    });
    $('gameMusic').addEventListener('input', () => {
      game.audio.set({ music: Number($('gameMusic').value) });
      game.audio.tune?.cue();
    });
    $('gameLeave').addEventListener('click', () => this.leave());
    controls.show($('gameControls'));
    $('gameDebug').addEventListener('click', () => game.debug.toggle());
  }

  toggle(open = !this.isOpen) {
    if (open) this.game.closePanels(this);
    this.isOpen = open;
    $('gamePanel').hidden = !open;
    $('menu').setAttribute('aria-expanded', open);
    if (!open) return;
    this.offer(null);
    this.sure = false;
    $('gameVolume').value = this.game.audio.volume;
    $('gameMusic').value = this.game.audio.music;
    this.show();
  }

  /** The switches, when something else may have turned them. */
  show() {
    const { audio, debug } = this.game;
    $('gameMute').textContent = audio.muted ? 'Sound: off' : 'Sound: on';
    $('gameMute').setAttribute('aria-pressed', !audio.muted);
    $('gameDebug').textContent = debug.isOpen ? 'Debug display: on' : 'Debug display: off';
    $('gameDebug').setAttribute('aria-pressed', debug.isOpen);
    $('gameBack').hidden = !this.before;
  }

  /** To the title screen. The game is saved first; without room for that, only a second press leaves. */
  leave() {
    const { game } = this;
    if (saveGame(game) || this.sure) return game.menu.back();
    this.sure = true;
    this.say('This device has no room to save. Export the game first, or press again to leave without saving.', true);
    return undefined;
  }

  say(text, bad = false) {
    $('gameNote').textContent = text;
    $('gameNote').classList.toggle('bad', bad);
  }

  // --- Out ----------------------------------------------------------------------------------

  async download() {
    const name = `pixels-survival-day-${this.game.clock.day}.json`;
    if (await handOver(exportGame(this.game), name)) this.say(`The file is called ${name}. If nothing was saved, use Copy as text.`);
  }

  async copy() {
    const text = exportGame(this.game);
    try {
      await navigator.clipboard.writeText(text);
      this.say('Copied. Paste it somewhere safe, such as a note.');
    } catch { // not allowed here: the text itself, to be copied by hand
      this.showText(text);
      $('gameText').select();
      this.say('Copy this text and keep it somewhere safe.');
    }
  }

  // --- In ------------------------------------------------------------------------------------

  showText(text) {
    $('gameTextBox').hidden = false;
    $('gameRead').hidden = !!text;
    $('gameText').value = text;
    $('gameText').focus();
    if (!text) this.say('Paste a saved game into the box.');
  }

  /** Reads a game and asks before it takes the place of this one. null: never mind. */
  offer(text) {
    const { save, error } = text === null ? {} : readSave(text);
    this.waiting = save ?? null;
    $('gameSure').hidden = !save;
    $('gameTextBox').hidden = !error || $('gameTextBox').hidden;
    if (save) $('gameSureText').textContent = `${save.character?.name ?? 'A new survivor'}, day ${save.clock.day}, ${ERAS[save.era ?? 0]?.name ?? 'Stone Age'}. Load it instead of the game you are playing?`;
    this.say(error ?? (save ? '' : 'Your game is saved on this device by itself, every few seconds.'), !!error);
  }

  /** The game that was read takes over. If it cannot be played, everything stays as it was. */
  replace() {
    const { game, waiting } = this;
    if (!waiting) return;
    const old = exportGame(game);
    this.waiting = null;
    try {
      game.swap(waiting);
    } catch (e) {
      console.warn('This saved game could not be loaded', e);
      game.swap(readSave(old).save);
      this.toggle(true); // loading had closed it
      this.say('This saved game does not work, so yours was kept.', true);
      return;
    }
    this.before = old;
    this.toggle(false);
    saveGame(game);
    game.hud.toast(`Loaded: day ${game.clock.day}. The game from before is still in the menu.`, 4);
  }
}
