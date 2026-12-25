// Made by tools/shaders.js from the files beside it. Change those, not this.
export const FRAGMENT = `precision highp float;
precision highp int;
layout(std140) uniform Frame {
vec4 uView;
vec4 uClock;
vec4 uMood;
vec4 uWind;
vec4 uBiome;
vec4 uLight[8];
vec4 uGlow[8];
vec4 uBody;
};
uniform sampler2D uScene;
uniform sampler2D uLand;
out vec4 outColor;
const float LAND_CELL = 32.0;
const float LAND_SIZE = 128.0;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) {
p = fract(p * vec2(0.1031, 0.1030));
p += dot(p, p.yx + 33.33);
return fract((p.x + p.y) * p.x);
}
float noise(vec2 p) {
vec2 i = floor(p);
vec2 f = p - i;
f = f * f * (3.0 - 2.0 * f);
return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec2 artPixel(vec2 px) { return floor((px + uView.zw) / uClock.x); }
vec3 scene(vec2 at) { return texelFetch(uScene, ivec2(clamp(at, vec2(0), uView.xy - 1.0)), 0).rgb; }
vec4 landAt(vec2 art) {
return texture(uLand, art / (LAND_CELL * LAND_SIZE));
}
vec3 sCurve(vec3 c, float amount) {
c = clamp(c, 0.0, 1.0);
return mix(c, c * c * (3.0 - 2.0 * c), amount);
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float wetness(vec3 c, float depth) {
float teal = smoothstep(0.02, 0.10, min(c.g, c.b) - c.r);
return teal * smoothstep(0.30, 0.42, depth);
}
vec3 waterFlow(vec3 c, vec2 art, vec4 land, vec2 px) {
#if QUALITY > 1
if (land.x < 0.3 || uMood.x > 0.5) return c;
float wet = wetness(c, land.x) * (1.0 - land.z * 0.7);
if (wet < 0.05) return c;
float t = uClock.y * (1.0 - uMood.y * 0.8);
vec2 q = floor(art / 2.0) * 2.0;
float a = noise(q * vec2(0.030, 0.052) + vec2(t * 0.42, t * 0.16));
float b = noise(q * vec2(0.047, 0.081) + vec2(-t * 0.23, t * 0.31) + 19.0);
float line = smoothstep(0.90, 0.985, 1.0 - abs(a - b));
vec3 glint = mix(vec3(0.10, 0.16, 0.15), vec3(0.05, 0.08, 0.16), uClock.w);
c += glint * line * wet * (0.35 + 0.65 * (1.0 - uClock.w));
float pale = smoothstep(0.62, 0.80, luma(c)) * wet;
float torn = step(0.55, noise(art * 0.22 + vec2(t * 0.9, -t * 0.5)));
c = mix(c, c * vec3(0.84, 0.93, 0.96), pale * torn * 0.7);
int n = int(uMood.w);
for (int i = 0; i < n; i++) {
vec2 to = (px - uLight[i].xy) / uLight[i].z;
if (to.y < 0.0 || to.y > 1.1) continue;
float sway = (noise(vec2(art.y * 0.21, t * 2.1)) - 0.5) * 0.12;
float column = max(0.0, 1.0 - abs(to.x + sway) / (0.07 + to.y * 0.09));
float broken = step(0.42, noise(vec2(art.x * 0.05, art.y * 0.5 - t * 3.4)));
c += uGlow[i].rgb * column * broken * (1.0 - to.y / 1.1) * uLight[i].w * wet * 0.42;
}
#endif
return c;
}
float gustAt(vec2 art) { return 0.5 + 0.5 * sin(uWind.w * 0.36 - art.x * 0.0035 + art.y * 0.0012); }
vec3 foliageWind(vec3 c, vec2 art) {
#if QUALITY > 1
float leaf = smoothstep(0.03, 0.12, c.g - max(c.r, c.b)) * (1.0 - uMood.x);
if (leaf < 0.05) return c;
float gust = gustAt(art) * (0.4 + uWind.z);
vec2 q = floor(art / vec2(3.0, 2.0)) * vec2(3.0, 2.0);
float front = noise(vec2(q.x * 0.011 - uWind.w * 0.55 * sign(uWind.x), q.y * 0.032));
float sheen = smoothstep(0.58, 0.86, front) * gust * (1.0 - uMood.y);
c *= 1.0 + sheen * leaf * vec3(0.20, 0.17, 0.06) * (1.0 - uClock.w * 0.6);
#endif
return c;
}
struct Grade { vec3 dark; vec3 light; float rich; };
Grade plains() { return Grade(vec3(0.94, 1.00, 1.05), vec3(1.05, 1.03, 0.94), 1.05); }
Grade forest() { return Grade(vec3(0.88, 1.00, 1.05), vec3(1.05, 1.04, 0.92), 1.11); }
Grade desert() { return Grade(vec3(1.05, 0.95, 1.00), vec3(1.08, 1.01, 0.89), 1.03); }
Grade valley() { return Grade(vec3(0.97, 0.97, 1.05), vec3(1.05, 1.03, 0.95), 1.10); }
Grade snow()   { return Grade(vec3(0.88, 0.97, 1.13), vec3(1.00, 1.01, 1.03), 0.99); }
Grade blend(Grade a, Grade b, float k) { return Grade(mix(a.dark, b.dark, k), mix(a.light, b.light, k), mix(a.rich, b.rich, k)); }
vec3 biomeGrade(vec3 c, vec4 land, float lit, float dark) {
float night = uClock.w;
float open = 1.0 - uMood.x;
#if QUALITY > 1
vec4 at = vec4(land.y, land.z, land.w, uBiome.w * (1.0 - max(land.y, max(land.z, land.w))));
#else
vec4 at = uBiome;
#endif
Grade g = plains();
g = blend(g, forest(), at.w);
g = blend(g, valley(), at.z);
g = blend(g, desert(), at.x);
g = blend(g, snow(), at.y);
float l = luma(c);
c = mix(vec3(l), c, mix(1.0, g.rich, open) - 0.05 * night * (1.0 - lit));
vec3 day = c * mix(g.dark, g.light, smoothstep(0.10, 0.62, l));
c = mix(c, day, (1.0 - night * 0.75) * open);
vec3 gold = c * mix(vec3(0.94, 0.88, 1.12), vec3(1.15, 1.02, 0.80), smoothstep(0.08, 0.62, l));
c = mix(c, gold, uClock.z * open * 0.65);
float hush = night * (1.0 - lit) * (1.0 - uMood.x * 0.6);
vec3 moon = c * mix(vec3(0.90, 0.88, 1.10), vec3(0.92, 1.00, 1.08), smoothstep(0.1, 0.5, l)) + vec3(0.022, 0.010, 0.052) * dark * (1.0 - l);
c = mix(c, moon, hush);
float grey = luma(c);
float slate = uMood.z * open * (1.0 - lit) * (1.0 - night * 0.5);
c = mix(c, vec3(grey) * vec3(0.90, 1.0, 1.10), slate * 0.42);
return mix(c, vec3(luma(c)) * vec3(0.90, 0.98, 1.16), uBody.z * 0.6);
}
vec2 heatShimmer(vec2 px, vec2 art, float desert) {
#if QUALITY > 2
float heat = desert * (1.0 - uClock.w) * (1.0 - uMood.y) * (1.0 - uMood.x);
if (heat > 0.05) {
float wave = sin(art.y * 0.41 + uClock.y * 2.6) * sin(art.y * 0.093 - uClock.y * 0.9);
px.x += step(1.02 - 0.3 * heat, abs(wave)) * sign(wave) * uClock.x;
}
#endif
return px;
}
vec3 firelight(vec2 art, out vec2 toward) {
vec3 warm = vec3(0);
vec2 mid = (art + 0.5) * uClock.x - uView.zw;
float best = 0.0;
toward = vec2(0);
#if QUALITY > 1
int n = int(uMood.w);
#else
int n = min(4, int(uMood.w));
#endif
for (int i = 0; i < n; i++) {
vec2 way = uLight[i].xy - mid;
float far = length(way);
float fall = max(0.0, 1.0 - far / uLight[i].z);
float s = fall * fall * uLight[i].w;
warm = max(warm, uGlow[i].rgb * s);
if (s > best) { best = s; toward = way / max(far, 1.0); }
}
return warm;
}
vec3 fireBloom(vec3 c, vec2 px, vec3 warm, vec2 toward, float lit, float dark) {
if (lit < 0.03) return c;
#if QUALITY > 2
vec3 spill = vec3(0);
for (int k = 0; k < 8; k++) {
float a = float(k) * 0.7854 + 0.39;
vec3 s = scene(px + floor(vec2(cos(a), sin(a)) * (k % 2 == 0 ? 3.0 : 6.0)) * uClock.x);
spill += s * smoothstep(0.62, 0.95, luma(s));
}
c += spill * vec3(0.075, 0.046, 0.018) * lit;
vec3 beside = scene(px + round(toward) * uClock.x);
float edge = smoothstep(0.05, 0.0, luma(beside)) * smoothstep(0.10, 0.22, luma(c));
c += warm * edge * 0.20;
#endif
return c + warm * (0.03 + luma(c) * (1.0 - luma(c)) * 0.42) * dark;
}
vec3 valleyMist(vec3 c, vec2 art, float valley, float lit, float dark) {
#if QUALITY > 1
float veil = valley * (0.35 + 0.65 * uClock.z) * (1.0 - uMood.x) * (1.0 - lit);
if (veil > 0.02) {
vec2 q = floor(art / 3.0) * 3.0 + vec2(-uClock.y * 5.0, uClock.y * 0.8);
float m = noise(q * vec2(0.0065, 0.016)) * 0.68 + noise(q * vec2(0.021, 0.047) + 7.0) * 0.32;
m = floor(smoothstep(0.46, 0.86, m) * 6.0) / 6.0;
c = mix(c, mix(vec3(0.86, 0.90, 0.88), vec3(0.30, 0.34, 0.52), uClock.w), m * veil * 0.24 * (0.4 + 0.6 * dark));
}
#endif
return c;
}
vec3 bodily(vec3 c, vec2 art, float edge, float dark) {
if (uBody.x > 0.01) {
float rime = edge + (noise(floor(art / 2.0) * vec2(0.19, 0.11)) - 0.5) * 0.5;
c = mix(c, vec3(luma(c)) * vec3(0.86, 0.98, 1.12) + vec3(0.10, 0.15, 0.20) * dark, floor(smoothstep(0.35, 1.0, rime) * 5.0) / 5.0 * uBody.x * 0.6);
}
float beat = 0.75 + 0.25 * sin(uClock.y * 4.0) * (1.0 - uMood.y);
return mix(c, c * vec3(1.05, 0.36, 0.32) + vec3(0.07, 0.0, 0.0), edge * uBody.y * beat * 0.75);
}
void main() {
vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);
vec2 art = artPixel(px);
#if QUALITY > 1
vec4 land = landAt(art);
#else
vec4 land = vec4(0.0, uBiome.xyz);
#endif
px = heatShimmer(px, art, land.y);
vec3 c = scene(px);
float dark = smoothstep(0.02, 0.16, luma(c));
c = waterFlow(c, art, land, px);
c = foliageWind(c, art);
vec2 toward;
vec3 warm = firelight(art, toward);
float lit = min(1.0, luma(warm) * 1.6);
c = fireBloom(c, px, warm, toward, lit, dark);
c = mix(c, aces(c * 0.92), lit * 0.35);
c = biomeGrade(c, land, lit, dark);
c = valleyMist(c, art, land.w, lit, dark);
c = sCurve(c, 0.2 + 0.08 * land.z);
vec2 v = (gl_FragCoord.xy / uView.xy - 0.5) * 1.42;
float edge = smoothstep(0.42, 1.05, length(v));
c *= 1.0 - edge * vec3(0.40, 0.42, 0.34) * (0.75 + 0.25 * uClock.w);
c = bodily(c, art, edge, dark);
outColor = vec4(c, 1.0);
}
`;
