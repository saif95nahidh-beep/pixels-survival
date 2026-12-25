// An optional last pass over the finished picture of the world, on the graphics chip.
//
// The world is still drawn by renderer.js on its 2D canvas. This class copies that canvas into a
// texture and draws it, graded and lit, on a second canvas that lies exactly on top. That canvas takes
// no taps, so picking works as before; the HUD and the small map are page elements above both.
//
// The shader is in src/shaders/, in five parts that tools/shaders.js joins. It is compiled once for each
// level of quality that is used, and kept. What changes from frame to frame goes over in one buffer.
//
// Whenever this cannot run (no WebGL2, a chip that only pretends, a lost context, an error), the second
// canvas is hidden and the 2D picture below it shows at once.
import { LIGHTS, flicker } from './lighting.js';
import { rgb } from './palette.js';
import { LAND_SIZE, LandMap } from './landMap.js';
import { FRAGMENT } from './shaders/bundle.js';
import { coreOf } from './worldGen.js';

export const MAX_LIGHTS = 8;
const STORE = 'pixels-survival-shader'; // the choice in the QA panel, apart from the saved game
const BIOMES = ['desert', 'snow', 'valleys', 'forest']; // the order of uBiome in the shader

/** What the QA panel offers. Low: colour, firelight and contrast. Med: also water, wind and mist. High: also bloom, rim light and heat. */
export const SHADER_LEVELS = ['off', 'low', 'med', 'high'];

const VERTEX = `#version 300 es
void main() { // one triangle that covers the screen
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;
// Where things are in the uniform block `Frame` of shaders/common.glsl, counted in floats.
const VIEW = 0;
const CLOCK = 4;
const MOOD = 8;
const WIND = 12;
const BIOME = 16;
const LIGHT = 20;
const GLOW = LIGHT + MAX_LIGHTS * 4;
const BODY = GLOW + MAX_LIGHTS * 4;
const FRAME = BODY + 4;

/** How golden the light is at an hour, 0..1: most at six in the morning and half past six in the evening. */
export function goldAt(hour) {
  const near = (at, span) => Math.max(0, 1 - Math.abs(hour - at) / span);
  return Math.min(1, 1.5 * Math.max(near(6.4, 2), near(18.4, 2.2)));
}

/**
 * Picks the lights that count most into two arrays that live as long as the game: big, strong and close to the
 * middle first. Returns how many. at: [x, y, radius, strength] for each, in canvas px; colors: [r, g, b], 0..1.
 */
export function pickLights(lights, camera, time, at, colors, score) {
  const { scale, ox, oy, width, height } = camera;
  let n = 0;
  for (let k = 0; k < lights.length; k++) {
    const l = lights[k];
    if (l.kind === 'daylight' || l.kind === 'door') continue; // the light map does these
    const x = l.x * scale - ox;
    const y = l.y * scale - oy;
    const r = l.radius * scale * 1.05;
    if (x < -r || y < -r || x > width + r || y > height + r) continue;
    const s = (l.strength * r) / (1 + Math.hypot(x - width / 2, y - height / 2) / height);
    let i = n < MAX_LIGHTS ? n : MAX_LIGHTS - 1;
    if (n === MAX_LIGHTS && s <= score[i]) continue;
    for (; i > 0 && score[i - 1] < s; i--) { // make room: the weaker ones move down
      score[i] = score[i - 1];
      at.copyWithin(i * 4, i * 4 - 4, i * 4);
      colors.copyWithin(i * 3, i * 3 - 3, i * 3);
    }
    const color = colorOf(l.kind);
    score[i] = s;
    at[i * 4] = x;
    at[i * 4 + 1] = y;
    at[i * 4 + 2] = r;
    at[i * 4 + 3] = l.strength * flicker(l.kind, time, l.x, l.y);
    colors[i * 3] = color[0];
    colors[i * 3 + 1] = color[1];
    colors[i * 3 + 2] = color[2];
    if (n < MAX_LIGHTS) n++;
  }
  return n;
}

const colorCache = {};
const colorOf = (kind) => (colorCache[kind] ??= rgb(LIGHTS[kind].glow).map((v) => v / 255));

/** Is there only a program that plays the part of a graphics chip, as on some emulators? */
function pretends(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

export class WebglPost {
  /** scene: the 2D canvas of the world. canvas: the one on top of it. */
  constructor(scene, canvas) {
    this.scene = scene;
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.programs = {}; // level -> what was compiled for it
    this.level = 'high';
    this.wanted = true;
    this.asked = false; // did the person choose it themselves?
    this.frame = new Float32Array(FRAME);
    this.at = this.frame.subarray(LIGHT, GLOW);
    this.colors = new Float32Array(MAX_LIGHTS * 3);
    this.score = new Float32Array(MAX_LIGHTS);
    this.biome = this.frame.subarray(BIOME, LIGHT);
    this.land = new LandMap();
    this.cave = 0;
    this.sinceBiome = 1;
    this.goal = -1; // index into BIOMES of the land underfoot
    this.width = 0;
    this.height = 0;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); // or it would never come back
      this.program = null;
      this.programs = {};
      this.show(false);
    });
    canvas.addEventListener('webglcontextrestored', () => { if (this.wanted) this.start(); });
    let saved = null;
    try { saved = localStorage.getItem(STORE); } catch { /* storage can be closed off */ }
    if (saved === 'off') this.wanted = false;
    if (saved === 'on') saved = 'high'; // as it was called before
    if (SHADER_LEVELS.indexOf(saved) > 0) Object.assign(this, { asked: true, level: saved });
    if (this.wanted) this.start();
  }

  /** Is the shader's picture the one on screen? */
  get active() {
    return !this.canvas.hidden;
  }

  /** What is on now: a row of SHADER_LEVELS. */
  get quality() {
    return this.active ? this.level : 'off';
  }

  /** The choice of the QA panel. Returns whether it is on now. */
  choose(level) {
    const on = level !== 'off';
    this.wanted = on;
    this.asked = on;
    try { localStorage.setItem(STORE, level); } catch { /* it holds for this visit */ }
    if (!on) this.show(false);
    else {
      this.level = level;
      this.program = this.programs[level] ?? null;
      if (this.program) this.attempt(() => this.use(this.program));
      else this.start();
    }
    return on && Boolean(this.program);
  }

  /** Goes along with the lighting quality, unless the QA panel chose. level null: the best that runs. */
  follow(level) {
    if (this.asked || !this.wanted) return;
    this.level = level ?? 'high';
    if (this.program) this.attempt(() => this.build());
  }

  /** On a device that is too slow: one level less, and at the last one off for this visit. */
  giveUp() {
    const less = SHADER_LEVELS[SHADER_LEVELS.indexOf(this.level) - 1];
    if (less !== 'off') {
      this.level = less;
      this.attempt(() => this.build());
      return;
    }
    this.wanted = false;
    this.show(false);
  }

  start() {
    this.attempt(() => {
      this.gl ??= this.canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: !this.asked, // without a real graphics chip the 2D picture is faster
      });
      if (!this.gl || this.gl.isContextLost()) return;
      if (!this.asked && pretends(this.gl)) return; // the flag above does not catch every one of them
      this.build();
    });
  }

  /** Runs one step of WebGL work. Whatever goes wrong, the game goes on in 2D. */
  attempt(fn) {
    try {
      fn();
    } catch (err) {
      console.info('Shader off:', err.message);
      this.program = null;
      this.show(false);
    }
  }

  show(on) {
    if (this.canvas.hidden !== on) return;
    this.canvas.hidden = !on;
    document.body.classList.toggle('shaded', on); // the shader brings its own vignette
  }

  /** Compiles the shader for the level asked for, or takes the one compiled before, and what all levels share. */
  build() {
    const first = !Object.keys(this.programs).length;
    const program = this.programs[this.level] ??= this.compile(SHADER_LEVELS.indexOf(this.level));
    if (first) this.share();
    this.use(program);
    this.program = program;
  }

  compile(quality) {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, `#version 300 es\n#define QUALITY ${quality}\n${FRAGMENT}`]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader); // goes with the program
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'the shader does not link');
    gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, 'Frame'), 0);
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'uScene'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'uLand'), 1);
    return program;
  }

  use(program) {
    this.gl.useProgram(program);
  }

  /** The buffer and the map of the land. Made once, and again after the context was lost. */
  share() {
    const { gl } = this;
    gl.bindVertexArray(gl.createVertexArray());
    gl.disable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer());
    gl.bufferData(gl.UNIFORM_BUFFER, this.frame.byteLength, gl.DYNAMIC_DRAW);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, LAND_SIZE, LAND_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.land.gen = null; // fill it anew
    this.texture = null;
    this.width = 0;
  }

  /** A texture of the size of the scene. Made anew only when that size changes. */
  fit(width, height) {
    const { gl } = this;
    if (this.width === width && this.height === height) return;
    if (this.texture) gl.deleteTexture(this.texture);
    if (Math.max(width, height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error('the screen is too large');
    this.canvas.width = width;
    this.canvas.height = height;
    gl.viewport(0, 0, width, height);
    this.texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.width = width;
    this.height = height;
  }

  /** Follows the land underfoot. The colours change over a second or two, or at once after a jump. */
  feel(game, dt, instant) {
    this.sinceBiome += dt;
    if (this.sinceBiome > 0.3 || instant) {
      this.sinceBiome = 0;
      const { x, y } = game.player;
      this.goal = BIOMES.indexOf(coreOf(game.world.gen.biomeAt(x, y)));
    }
    const k = instant ? 1 : 1 - Math.exp(-dt * 1.4);
    for (let i = 0; i < 4; i++) this.biome[i] += ((i === this.goal ? 1 : 0) - this.biome[i]) * k;
    this.cave += ((game.survival.inCave ? 1 : 0) - this.cave) * k;
  }

  /** Draws the frame that the renderer has just finished. */
  render(game, dt, instant) {
    if (!this.wanted || !this.program) return;
    this.feel(game, dt, instant);
    this.attempt(() => this.draw(game, instant));
  }

  draw({ camera, feel, renderer, clock, survival, world }, instant) {
    const { gl, frame: f } = this;
    if (gl.isContextLost()) return this.show(false);
    this.fit(this.scene.width, this.scene.height);
    if (this.level !== 'low' && this.land.fill(world.gen, camera.view(0), instant ? 1400 : 160)) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LAND_SIZE, LAND_SIZE, gl.RGBA, gl.UNSIGNED_BYTE, this.land.data);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.scene);
    const { night, dark, flash, cloud } = renderer.sky;
    const { breeze } = renderer.nature;
    const count = pickLights(renderer.lit, camera, renderer.time, this.at, this.colors, this.score);
    const glow = Math.min(1, dark * 1.5);
    for (let i = 0; i < count; i++) {
      this.at[i * 4 + 3] *= glow;
      for (let k = 0; k < 3; k++) f[GLOW + i * 4 + k] = this.colors[i * 3 + k];
    }
    f[VIEW] = this.width;
    f[VIEW + 1] = this.height;
    f[VIEW + 2] = camera.ox;
    f[VIEW + 3] = camera.oy;
    f[CLOCK] = camera.scale;
    f[CLOCK + 1] = renderer.time % 4096;
    f[CLOCK + 2] = goldAt(clock.hour) * (1 - cloud * 0.8);
    f[CLOCK + 3] = night;
    f[MOOD] = this.cave;
    f[MOOD + 1] = camera.steady ? 1 : 0;
    f[MOOD + 2] = cloud;
    f[MOOD + 3] = count;
    f[WIND] = breeze.dir;
    f[WIND + 1] = breeze.base;
    f[WIND + 2] = breeze.gust;
    f[WIND + 3] = breeze.phase;
    f[BODY] = feel?.now?.frost ?? 0;
    f[BODY + 1] = feel?.now?.wound ?? 0;
    f[BODY + 2] = survival.inCave ? 0 : flash;
    f[BODY + 3] = dark;
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.show(true);
  }
}
