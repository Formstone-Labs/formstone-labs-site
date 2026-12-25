import * as THREE from "three";
import { AREA, XMAS, paintLight } from "./lightmap";
import { ALONG, HALF_BLOCK, HILL } from "./map";
import { makeTextures } from "./textures";

export const HOLIDAY = ["#ff2438", "#1fe06a", "#2f8dff", "#ffb81c", "#ff4a9c", "#ff7a1a"];
export const SKY = { low: "#6d3660", fog: "#2a2350" };

/** Shared by every shader in the scene. */
export const uniforms = {
  uTime: { value: 0 },
  /** How far down 34th Street the lights have reached, in metres. */
  uWave: { value: -10 },
  uScale: { value: 600 },
  uTwinkle: { value: 1 },
  uTown: { value: null as THREE.Texture | null },
  uShade: { value: null as THREE.Texture | null },
  uXmas: { value: null as THREE.Texture | null },
  /** The lie of the land, so light and reflections know how high up something is. */
  uHill: { value: null as THREE.Texture | null },
  uHillAt: { value: new THREE.Vector4(HILL.x - HILL.step / 2, HILL.z - HILL.step / 2, 1 / (HILL.w * HILL.step), 1 / (HILL.h * HILL.step)) },
  uArea: { value: new THREE.Vector3(AREA.x, AREA.z, 1 / AREA.size) },
  uAlong: { value: new THREE.Vector4(ALONG.x, ALONG.z, 1 / XMAS.along, 1 / XMAS.across) },
  uFogColor: { value: new THREE.Color(SKY.fog) },
  uFog: { value: new THREE.Vector2(60, 250) },
  /** The nearest lamps: where they are and how far they reach, and what they give off. */
  /** Strength of the bulbs' own reflections. */
  uMirror: { value: 0.3 },
  uLamp: { value: [] as THREE.Vector4[] },
  uGlow: { value: [] as THREE.Vector3[] },
};
/** How many lamps light a pixel properly. The rest are painted. */
export let LAMPS = 6;

const GROUND = /* glsl */ `
uniform sampler2D uHill;
uniform vec4 uHillAt;
float groundAt(vec2 p) { return texture2D(uHill, (p - uHillAt.xy) * uHillAt.zw).r; }
`;
function hill() {
  const half = new Uint16Array(HILL.y.length);
  HILL.y.forEach((y, i) => (half[i] = THREE.DataUtils.toHalfFloat(y)));
  const t = new THREE.DataTexture(half, HILL.w, HILL.h, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Light at a point, `up` metres off the ground: lamps and windows, then the 700 block once somebody throws the switch. */
export const LIGHT = /* glsl */ `
uniform sampler2D uTown, uShade, uXmas;
uniform vec3 uArea;
uniform vec4 uAlong;
uniform float uWave;
uniform float uTime;
vec3 lightAt(vec3 p, vec3 n, float up) {
  vec2 q = p.xz + n.xz * 1.3;
  float tall = exp(-max(0.0, up - 5.0) * .3) * mix(1.0, .55 + .45 * smoothstep(0.0, 4.5, up), abs(n.y) < .5 ? 1.0 : 0.0);
  vec3 sum = texture2D(uTown, (q - uArea.xy) * uArea.z).rgb;
  sum = sum * sum * 1.5 * tall + sum * .32 * tall;
  float along = dot(q, uAlong.xy);
  float across = dot(q, vec2(-uAlong.y, uAlong.x));
  float reach = smoothstep(0.0, 9.0, uWave - (along + ${HALF_BLOCK.toFixed(1)}));
  vec2 uv = vec2(along * uAlong.z, across * uAlong.w) + .5;
  if (reach > 0.0 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    vec3 x = texture2D(uXmas, uv).rgb;
    sum += (x * x * 1.25 + x * .28) * reach * exp(-max(0.0, up - 9.0) * .16);
  }
  return sum;
}
float shadeAt(vec3 p) { return texture2D(uShade, (p.xz - uArea.xy) * uArea.z).r; }
`;

const LAMPLIGHT = /* glsl */ `
uniform vec4 uLamp[LAMPS];
uniform vec3 uGlow[LAMPS];
float grit(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grit(i), grit(i + vec2(1, 0)), f.x), mix(grit(i + vec2(0, 1)), grit(i + vec2(1, 1)), f.x), f.y);
}
/** Lamps near enough to have a direction. */
void lampsAt(vec3 p, vec3 n, vec3 flatN, vec3 eye, float sharp, out vec3 soft, out vec3 hot) {
  soft = hot = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    vec3 l = uLamp[i].xyz - p;
    float d2 = dot(l, l), r = uLamp[i].w;
    if (d2 > r * r) continue;
    float edge = 1.0 - d2 / (r * r);
    l *= inversesqrt(d2);
    vec3 give = uGlow[i] * edge * edge / (d2 + 5.0) * smoothstep(-.12, .1, dot(flatN, l));
    soft += give * max(0.0, dot(n, l) * .85 + .15);
    hot += give * pow(max(0.0, dot(n, normalize(l + eye))), sharp) * (sharp * .06 + .4);
  }
}
`;

type Finish = {
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  relief?: number;
  ground?: boolean;
  road?: boolean;
  rim?: number;
  color?: string;
  /** How sharp and how strong highlights are. */
  shine?: [sharp: number, strong: number];
  /** Soot, damp and patches, for walls. */
  worn?: boolean;
  /** Varnish: mirrors the sky and the street. */
  gloss?: boolean;
  sparkle?: boolean;
  /** Furrowed, with snow lying along the tops of the branches. */
  bark?: boolean;
  /** Waxed, from 0 to 1: how much of the room shows in it. */
  polish?: number;
};

/** Lambert, plus the painted light, contact shading and a rim for people. */
export function lit({ map, normalMap, relief = 1, ground, road, rim = 0, color, shine = [14, 0.1], worn, gloss, sparkle, bark, polish }: Finish = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...(map && { map }), ...(normalMap && { normalMap }), ...(color && { color }) });
  if (normalMap) m.normalScale.setScalar(relief);
  m.defines = { LAMPS, SHARP: shine[0].toFixed(1), STRONG: shine[1].toFixed(3) };
  if (worn) m.defines.WORN = "";
  if (gloss) m.defines.GLOSS = "";
  if (sparkle) m.defines.SPARKLE = "";
  if (bark) m.defines.BARK = "";
  if (ground) m.defines.GROUND = "";
  if (road) m.defines.ROAD = "";
  if (polish) m.defines.POLISH = polish.toFixed(2);
  if (rim) m.defines.RIM = rim.toFixed(2);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt;\nvarying vec3 vOut;\nvarying float vUp;${GROUND}`)
      .replace(
        "#include <color_vertex>",
        `vColor = color;
        #ifdef USE_INSTANCING_COLOR
          // Only the bodywork takes the paint. Tires, glass and snow keep their own colour.
          if (min(color.r, min(color.g, color.b)) > .99) vColor.rgb *= instanceColor.rgb;
        #endif`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 wAt = vec4(transformed, 1.0);
        vec3 wOut = objectNormal;
        #ifdef USE_INSTANCING
          wAt = instanceMatrix * wAt;
          wOut = mat3(instanceMatrix) * wOut;
        #endif
        vAt = (modelMatrix * wAt).xyz;
        vUp = vAt.y - groundAt(vAt.xz);
        vOut = normalize(mat3(modelMatrix) * wOut);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt;\nvarying vec3 vOut;\nvarying float vUp;\n${LIGHT}${LAMPLIGHT}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        #ifdef WORN
        {
          // No wall is one colour. Broad patches, streaks where rain runs, soot up top and damp at the foot.
          float across = dot(vAt.xz, vec2(-vOut.z, vOut.x));
          float broad = cloud(vec2(across, vAt.y) * .55) * .6 + cloud(vec2(across, vAt.y) * 1.9) * .4;
          float runs = cloud(vec2(across * 3.1, vAt.y * .22 + 7.0));
          diffuseColor.rgb *= .74 + .5 * broad;
          diffuseColor.rgb *= 1.0 - .3 * smoothstep(.5, .85, runs) * smoothstep(.4, 3.0, vUp);
          diffuseColor.rgb *= mix(vec3(.6, .6, .64), vec3(1.0), smoothstep(0.0, 1.1 + broad * .8, vUp));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .92), smoothstep(.28, .0, vUp - broad * .22) * .55);
        }
        #endif
        #ifdef BARK
        {
          float round = atan(vOut.x, vOut.z);
          float near = 1.0 - smoothstep(6.0, 22.0, distance(cameraPosition, vAt));
          float furrow = cloud(vec2(round * 5.0 + cloud(vAt.xy * 3.0) * 1.4, vUp * 2.3)) * .65 + cloud(vec2(round * 13.0, vUp * 8.0)) * .35;
          diffuseColor.rgb *= mix(.85, .3 + 1.15 * smoothstep(.25, .75, furrow), near);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .94), smoothstep(.45, .75, vOut.y + furrow * .25) * .85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .94), smoothstep(.3, .05, vUp - furrow * .2) * .7);
        }
        #endif
        #if defined(GROUND) && !defined(SPARKLE)
        {
          float broad = cloud(vAt.xz * .16) * .55 + cloud(vAt.xz * .9) * .45;
          diffuseColor.rgb *= .72 + .52 * broad;
          #ifdef ROAD
            // Old patches and tar.
            float tar = abs(cloud(vAt.xz * .5 + 3.0) - .5 + .06 * cloud(vAt.xz * 5.0));
            diffuseColor.rgb *= 1.0 - .34 * smoothstep(.007, .001, tar) * smoothstep(.45, .6, cloud(vAt.xz * .11 + 9.0));
            // Tyres polish two lanes and leave the slush between them.
            diffuseColor.rgb *= .84 + .3 * cloud(vAt.xz * 7.0);
          #endif
        }
        #endif`,
      )
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `#include <aomap_fragment>
        vec3 flatN = normalize(vOut);
        #ifdef ROAD
          float puddle;
        #endif
        vec3 bumpN = inverseTransformDirection(normal, viewMatrix);
        // The light comes from up and out, so relief catches it.
        vec3 from = normalize(flatN * .55 + vec3(.25, .9, .2));
        float relief = clamp(1.0 + (dot(bumpN, from) - dot(flatN, from)) * 1.7, .25, 1.9);
        vec3 toEye = normalize(cameraPosition - vAt);
        // Painted light for the glow of the whole street, lamps for the shape of things.
        vec3 lamp = lightAt(vAt, flatN, vUp) * relief * .5;
        vec3 soft, hot;
        // Where the grain is finer than a pixel its highlights would sparkle on and off with every step, so spread them out.
        vec3 nx = dFdx(bumpN), ny = dFdy(bumpN);
        float fine = min(dot(nx, nx) + dot(ny, ny), 1.0);
        lampsAt(vAt, bumpN, flatN, toEye, SHARP / (1.0 + SHARP * fine * .9), soft, hot);
        lamp += soft;
        #ifdef GROUND
          float ao = shadeAt(vAt);
        #else
          float ao = mix(.5, 1.0, smoothstep(-.1, 1.5, vUp));
        #endif
        reflectedLight.directDiffuse *= ao;
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * lamp * mix(ao, 1.0, .35);
        reflectedLight.indirectDiffuse += hot * STRONG;
        #ifdef GLOSS
        {
          vec3 r = reflect(-toEye, flatN);
          float f = .06 + .7 * pow(1.0 - clamp(dot(toEye, flatN), 0.0, 1.0), 4.0);
          vec3 above = mix(vec3(.16, .09, .16), vec3(.02, .025, .08), smoothstep(-.05, .6, r.y));
          reflectedLight.indirectDiffuse += f * (above + lightAt(vAt + r * 5.0, r, 2.0) * .5 * smoothstep(.8, .1, r.y));
        }
        #endif
        #ifdef SPARKLE
          // Each flake catches the light from its own angle, and fades in and out as you pass.
          float flake = grit(floor(vAt.xz * 60.0));
          float turned = .5 + .5 * sin(flake * 6283.0 + dot(toEye.xz, vec2(17.0, 13.0)));
          float crisp = smoothstep(.012, .004, max(length(dFdx(vAt.xz)), length(dFdy(vAt.xz))));
          reflectedLight.indirectDiffuse += (lamp + vec3(.05, .06, .1)) * step(.985, flake) * smoothstep(.7, 1.0, turned) * 4.0 * crisp;
        #endif
        #ifdef ROAD
          // Wet: darker, with the sky sliding across it at a low angle.
          float grazing = pow(1.0 - clamp(toEye.y, 0.0, 1.0), 4.0);
          puddle = smoothstep(.35, .75, texture2D(normalMap, vAt.xz * .021).x + .22 * sin(vAt.x * .11) * sin(vAt.z * .17));
          reflectedLight.indirectDiffuse += vec3(.07, .05, .1) * grazing * (.35 + .65 * puddle) * ao + lamp * grazing * .12 + hot * puddle * .5;
        #endif
        #ifdef RIM
          // A little light of their own, so a face is never lost in the dark.
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.3, .25, .26) * (1.0 - .5 * smoothstep(.1, .7, dot(lamp, vec3(.33))));
          float edge = pow(1.0 - clamp(dot(toEye, bumpN), 0.0, 1.0), 3.0);
          reflectedLight.indirectDiffuse += edge * (lamp * .75 + vec3(.1, .11, .24)) * RIM;
        #endif`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        #ifdef POLISH
          gl_FragColor.a = 1.0 - POLISH;
        #endif
        #ifdef ROAD
          // How wet it is goes in the alpha channel, for the reflections in post.ts.
          gl_FragColor.a = 1.0 - (.42 + .58 * puddle) * smoothstep(70.0, 30.0, distance(cameraPosition, vAt));
        #endif`,
      );
  };
  m.customProgramCacheKey = () => JSON.stringify(m.defines);
  return m;
}

export function makeMaterials(phone: boolean, aniso: number) {
  LAMPS = phone ? 6 : 14;
  const light = paintLight();
  uniforms.uTown.value = light.town;
  uniforms.uShade.value = light.shade;
  uniforms.uXmas.value = light.xmas;
  uniforms.uHill.value = hill();
  const t = makeTextures(phone ? 1024 : 2048, phone ? 768 : 1024, aniso);
  return {
    brick: lit({ ...t.brick, worn: true, relief: 1.25 }),
    formstone: lit({ ...t.formstone, worn: true, relief: 1.15, shine: [20, 0.14] }),
    siding: lit({ ...t.siding, worn: true, shine: [30, 0.2] }),
    stucco: lit({ ...t.stucco, worn: true }),
    asphalt: lit({ ...t.asphalt, ground: true, road: true, relief: 0.8, shine: [60, 0.35] }),
    walk: lit({ ...t.walk, ground: true, shine: [24, 0.22] }),
    snow: lit({ ...t.snow, ground: true, sparkle: true, relief: 0.9, shine: [10, 0.12] }),
    plain: lit({ shine: [34, 0.22] }),
    bark: lit({ bark: true, shine: [10, 0.05] }),
    car: lit({ shine: [140, 0.8], gloss: true }),
    hair: lit({ ...t.hair, rim: 1, shine: [26, 0.4] }),
    leopard: lit({ map: t.leopard, rim: 0.9 }),
    person: lit({ rim: 0.9, shine: [18, 0.14] }),
    /** Bulbs, lit signs and anything that makes its own light. */
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3.2, 3.2, 3.2) }),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;

const FOG_VERT = "varying float vFog;";
const FOG_FRAG = "varying float vFog; uniform vec2 uFog; uniform vec3 uFogColor;";
const FOG_APPLY = "gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, smoothstep(uFog.x, uFog.y, vFog));";

/**
 * Windows are one quad each. The frame, the glass, the curtains and the room
 * behind them are drawn by the shader, so they stay sharp with your nose on the pane.
 */
export function windowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 pane; // width, height, seed, kind
      attribute vec3 trim;
      varying vec2 vUv;
      // Flat, or the rooms are drawn with a slightly different seed at every pixel.
      flat varying vec4 vPane;
      varying vec3 vTrim, vRay, vAt, vOut;
      varying float vUp;
      ${GROUND}
      ${FOG_VERT}
      void main() {
        vUv = uv;
        vPane = pane;
        vTrim = trim;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec3 d = w.xyz - cameraPosition;
        vRay = vec3(dot(d, vec3(normal.z, 0.0, -normal.x)), d.y, dot(d, normal));
        vAt = w.xyz;
        vUp = w.y - groundAt(w.xz);
        vOut = normal;
        vec4 mv = viewMatrix * w;
        vFog = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      flat varying vec4 vPane;
      varying vec3 vTrim, vRay, vAt, vOut;
      varying float vUp;
      ${FOG_FRAG}
      ${LIGHT}
      float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      float rect(vec2 p, vec2 c, vec2 h, float aa) {
        vec2 d = abs(p - c) - h;
        return 1.0 - smoothstep(-aa, aa, max(d.x, d.y));
      }
      void main() {
        float aa = max(length(fwidth(vUv)) * .6, .001);
        vec2 size = vPane.xy;
        float seed = vPane.z;
        float kind = vPane.w; // 0 dark, 1 lit, 2 shop (2.1 food, 2.2 clothes, 2.3 books), 3 door light
        vec3 d = normalize(vRay);
        // The sash sits back in the wall, so the edge of the opening shows from the side.
        float back = kind > 1.5 ? .05 : .11;
        vec2 slide = d.xy / max(-d.z, .12) * back;
        bool open = all(greaterThan(vUv, vec2(0.0))) && all(lessThan(vUv, size));
        vec2 p = open ? vUv + slide : vUv;
        bool jamb = open && (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, size)));
        vec3 street = lightAt(vAt, vOut, vUp);
        vec3 day = vec3(.045, .05, .1) + street * .8;
        // --- The room, found by following the ray to its walls.
        vec3 col;
        float deep = kind > 1.5 && kind < 2.5 ? 4.2 : 3.0;
        vec2 lo = vec2(-.7 - hash(seed) * .6, kind > 1.5 ? -.6 : -.8), hi = size + vec2(.7 + hash(seed + 1.0) * .6, .55);
        float tx = ((d.x > 0.0 ? hi.x : lo.x) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
        float ty = ((d.y > 0.0 ? hi.y : lo.y) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
        float tz = -deep / min(d.z, -1e-3);
        float t = min(tx, min(ty, tz));
        vec3 h = vec3(p, 0.0) + d * t;
        float soft = aa * (1.0 + t * .5);
        vec3 paint = mix(vec3(.95, .62, .34), hash(seed + 2.0) < .5 ? vec3(.62, .72, .5) : vec3(.9, .42, .42), hash(seed + 3.0) * .55);
        vec3 bulb = vec3(size.x * .5, hi.y - .35, -deep * .55);
        float glow = 1.5 / (1.0 + .5 * dot(h - bulb, h - bulb));
        if (t == ty) col = d.y > 0.0 ? vec3(.95, .85, .7) : vec3(.34, .18, .1);
        else {
          col = paint * (h.y < .15 ? .7 : 1.0);
          if (t == tz) {
            vec2 c = vec2(size.x * (.3 + .4 * hash(seed + 4.0)), size.y * .62);
            if (kind > 1.5 && kind < 2.5) {
              // Shelves of stock: bottles, folded clothes, spines, or a bit of everything.
              float sort = floor((kind - 2.0) * 10.0 + .5);
              vec2 g = sort == 1.0 ? vec2(h.x * 8.0, h.y * 2.0) : sort == 3.0 ? vec2(h.x * 17.0, h.y * 2.6) : vec2(h.x * 3.2, h.y * 1.7);
              float id = hash(floor(g.x) * 3.1 + floor(g.y) * 17.0 + seed);
              vec2 f = fract(g);
              float item = step(.12, f.x) * step(f.x, .88) * step(.07, f.y) * step(f.y, .3 + id * .55);
              vec3 stock = .5 + .5 * cos(6.283 * (id * 3.0 + vec3(0.0, .33, .67)));
              if (sort == 1.0) { stock = mix(vec3(.5, .3, .12), stock, .35); item *= step(1.1, h.y) * step(abs(f.x - .5), mix(.34, .12, smoothstep(.45, .6, f.y))); }
              if (sort == 2.0) item *= step(1.0, h.y);
              col = mix(col, stock * vec3(1.0, .8, .65), item * .85 * step(0.0, h.y));
              col = mix(col, vec3(.3, .16, .08), step(f.y, .07));
            } else {
              vec2 fr = vec2(.34, .26);
              col = mix(col, vec3(.2, .1, .06), rect(h.xy, c, fr + .05, soft));
              col = mix(col, .5 + .45 * cos(seed * 9.0 + h.y * 9.0 + vec3(0.0, 1.0, 2.2)), rect(h.xy, c, fr, soft));
            }
          }
        }
        col *= glow;
        // Something standing just inside: a tree at home, a display in a shop.
        float tn = -(kind > 1.5 ? .7 : .9) / min(d.z, -1e-3);
        if (tn < t) {
          vec2 q = p + d.xy * tn;
          if (kind < 1.5 && hash(seed + 5.0) > .55) {
            q -= vec2(size.x * .5, -.35);
            float yy = q.y / 1.75;
            float tier = fract(yy * 4.0);
            float w = (1.0 - yy) * .55 * (.78 + .3 * (1.0 - tier));
            float inTree = (1.0 - smoothstep(w - soft, w + soft, abs(q.x))) * step(0.0, yy) * step(yy, 1.0);
            col = mix(col, vec3(.035, .13, .07) * 1.2, inTree);
            vec2 g = q * 8.5;
            float id = hash(floor(g.x) * 7.0 + floor(g.y) * 31.0 + seed);
            float dotted = 1.0 - smoothstep(.16, .3, length(fract(g) - .5));
            vec3 hue = .5 + .5 * cos(6.283 * (id + vec3(0.0, .33, .67)));
            col += inTree * dotted * step(.45, id) * hue * 2.2 * (.6 + .4 * sin(uTime * 2.0 + id * 40.0));
            col += vec3(1.6, 1.2, .4) * (1.0 - smoothstep(.03, .09, length(q - vec2(0.0, 1.75))));
          } else if (kind > 1.5 && kind < 2.5) {
            float sort = floor((kind - 2.0) * 10.0 + .5);
            if (sort == 1.0) {
              // Small tables, a candle on each, and lamps hung low over them.
              float n = floor(q.x / 1.25);
              vec2 f = vec2(fract(q.x / 1.25) * 1.25 - .62, q.y + .55);
              float top = rect(f, vec2(0.0, .74), vec2(.36, .022), soft) + rect(f, vec2(0.0, .36), vec2(.022, .36), soft);
              col = mix(col, vec3(.2, .1, .05), min(1.0, top));
              for (float s = -1.0; s < 2.0; s += 2.0) {
                float chair = rect(f, vec2(s * .5, .66), vec2(.02, .3), soft) + rect(f, vec2(s * .42, .44), vec2(.1, .02), soft) + rect(f, vec2(s * .34, .2), vec2(.014, .22), soft);
                col = mix(col, vec3(.1, .06, .05), min(1.0, chair));
              }
              float flame = .85 + .15 * sin(uTime * 9.0 + n * 5.0);
              col += vec3(1.5, .8, .3) * flame * exp(-60.0 * dot(f - vec2(0.0, .86), f - vec2(0.0, .86)));
              vec2 k = f - vec2(0.0, 2.05);
              float shade = rect(k, vec2(0.0), vec2(.05 + max(0.0, .11 - k.y) * .8, .1), soft);
              col = mix(col, mix(vec3(.1, .2, .17), vec3(.4, .08, .08), hash(seed)), shade);
              col += vec3(1.9, 1.3, .7) * exp(-90.0 * dot(k + vec2(0.0, .12), k + vec2(0.0, .12)));
            } else if (sort == 2.0) {
              // Dress forms.
              float n = floor(q.x / .85);
              float id = hash(n + seed * 3.0);
              vec2 f = vec2(fract(q.x / .85) * .85 - .425, q.y + .05);
              float y = f.y / 1.55;
              float w = y > .9 ? .035 : mix(mix(.2 + .08 * id, .1, smoothstep(0.0, .56, y)), .165, smoothstep(.56, .8, y)) * smoothstep(.93, .84, y);
              float form = (1.0 - smoothstep(w - soft, w + soft, abs(f.x))) * step(.12, y) * step(y, .97);
              vec3 cloth = .5 + .45 * cos(6.283 * (id * 2.3 + vec3(0.0, .33, .67)));
              cloth = mix(vec3(dot(cloth, vec3(.33))), cloth, .6) * (.65 + .45 * smoothstep(w, -w * .4, f.x)) * (.9 + .1 * sin(f.x * 90.0) * step(y, .5));
              col = mix(col, y > .84 ? vec3(.75, .62, .5) : cloth, form);
              col = mix(col, vec3(.08), rect(f, vec2(0.0, .08), vec2(.012, .12), soft));
            } else if (sort != 3.0 || hash(floor(q.x / .8) + seed) > .6) {
            float n = floor(q.x / .8);
            float id = hash(n + seed * 3.0);
            vec2 f = vec2(fract(q.x / .8) - .5, q.y);
            float tall = .35 + id * .75;
            // Vases, lamps, busts and whatever else turns on a lathe.
            float k = clamp(f.y / tall, 0.0, 1.0);
            float turn = .5 + .5 * sin(k * (4.0 + 7.0 * hash(id * 5.0)) + id * 40.0);
            float girth = (.07 + .15 * turn) * smoothstep(1.0, .93, k) + .012;
            float body = (1.0 - smoothstep(girth - soft, girth + soft, abs(f.x * .8))) * step(0.0, f.y) * step(f.y, tall);
            float shine = .72 + .5 * smoothstep(girth, 0.0, abs(f.x * .8 + girth * .35));
            vec3 hue = .5 + .42 * cos(6.283 * (id * 2.0 + vec3(0.0, .33, .67)));
            col = mix(col, mix(vec3(dot(hue, vec3(.33))), hue, .38) * vec3(.8, .72, .64) * shine, body * .96);
            }
          }
        }
        if (kind < 1.5) {
          // Curtains, or a shade pulled part way.
          float fold = .82 + .18 * sin(p.x * 46.0 + sin(p.y * 2.0) * .6);
          float drawn = size.x * (.12 + .2 * hash(seed + 6.0));
          float edge = drawn * (1.0 - .35 * smoothstep(size.y, 0.0, p.y));
          vec3 cloth = mix(vec3(1.0, .82, .6), hash(seed + 7.0) < .4 ? vec3(.95, .45, .4) : vec3(1.0, .93, .8), .6) * fold;
          if (hash(seed + 8.0) < .7) col = mix(col, cloth * .85, 1.0 - smoothstep(edge - aa, edge + aa, min(p.x, size.x - p.x)));
          float pull = size.y * (.62 + .35 * hash(seed + 9.0));
          col = mix(col, vec3(1.0, .8, .52) * .95, smoothstep(pull - aa, pull + aa, p.y));
        }
        if (kind > 2.5) col = vec3(1.25, .82, .4) * (.75 + .25 * p.y / size.y);
        float arch = 0.0;
        if (kind > 2.5 && size.x > .5 && size.y > 1.15) {
          // Leaded glass, in a pointed arch.
          float rise = min(size.x * .9, size.y * .4);
          float k = clamp((p.y - size.y + rise) / rise, 0.0, 1.0);
          arch = smoothstep(-aa, aa, abs(p.x - size.x * .5) - size.x * .5 * sqrt(1.0 - k * k * .98));
          vec2 g = vec2((p.x - size.x * .5) / .17, p.y / .23);
          g = vec2(g.x + g.y, g.y - g.x) * .5;
          vec2 f = abs(fract(g) - .5);
          float id = hash(floor(g.x) * 3.7 + floor(g.y) * 11.3 + floor(seed));
          vec3 hue = id < .3 ? vec3(.75, .08, .06) : id < .55 ? vec3(.07, .16, .7) : id < .72 ? vec3(.08, .42, .16) : id < .9 ? vec3(1.0, .56, .1) : vec3(.95, .85, .65);
          vec2 q = p - vec2(size.x * .5, size.y * .6);
          float rose = length(q) / (size.x * .3);
          if (rose < 1.0) hue = mix(vec3(1.0, .62, .16), vec3(.12, .2, .8), step(.5, fract(atan(q.x, q.y) * .955 + floor(rose * 2.0) * .5)));
          float lead = smoothstep(.47 - aa * 2.0, .47, max(f.x, f.y)) + (1.0 - smoothstep(.03, .03 + aa * 4.0, abs(rose - 1.0) * .3));
          col = hue * (1.0 - min(1.0, lead) * .92) * (1.05 + .35 * sin(p.y * 1.3 + seed));
          if (abs(mod(p.x + size.x * .25, size.x * .5) - size.x * .25) < .03 && size.x > 1.3) col *= .15;
        }
        // Lamplight, not daylight.
        col *= kind > 1.5 && kind < 2.5 ? vec3(1.0, .74, .44) : arch > 0.0 || (kind > 2.5 && size.x > .5 && size.y > 1.15) ? vec3(1.0, .82, .6) : vec3(.98, .6, .27);
        col = col * col * 1.35 + col * .35;
        if (kind < .5) col *= .02;
        // --- Glass.
        float facing = clamp(-d.z, 0.0, 1.0);
        float fres = .05 + .6 * pow(1.0 - facing, 4.0);
        vec3 mirrored = mix(vec3(.13, .08, .13), vec3(.02, .025, .08), clamp(d.y * 2.0 + .35, 0.0, 1.0)) + street * .3;
        float sheen = smoothstep(.02, .0, abs(fract((p.x * .8 + p.y) * .33 + hash(seed)) - .5) - .07) * .05;
        col = mix(col, mirrored, fres) + sheen * (day + .15);
        // --- Woodwork.
        float wood = 0.0;
        float rail = kind > 1.5 ? .05 : .045;
        vec2 e = min(p, size - p);
        wood = max(wood, 1.0 - smoothstep(rail - aa, rail + aa, min(e.x, e.y)));
        if (kind < 1.5) {
          wood = max(wood, 1.0 - smoothstep(.026 - aa, .026 + aa, abs(p.y - size.y * .5)));
          if (hash(floor(seed)) < .6) wood = max(wood, 1.0 - smoothstep(.013 - aa, .013 + aa, abs(p.x - size.x * .5)));
        } else if (kind < 2.5) {
          float bay = size.x / max(1.0, floor(size.x / 1.5 + .5));
          wood = max(wood, 1.0 - smoothstep(.028 - aa, .028 + aa, abs(mod(p.x + bay * .5, bay) - bay * .5)));
          wood = max(wood, 1.0 - smoothstep(.028 - aa, .028 + aa, abs(p.y - size.y + .5)));
        }
        float casing = 1.0 - rect(vUv, size * .5, size * .5, aa);
        float groove = 1.0 - .35 * (1.0 - smoothstep(0.0, .02 + aa, abs(e.x < e.y ? e.x : e.y)));
        col = mix(col, vTrim * day * 1.15 * groove, max(max(wood, casing), arch));
        // The return of the wall round the sash, dark at the top where no light gets in.
        if (jamb) col = vTrim * day * (p.y > size.y ? .28 : p.y < 0.0 ? 1.0 : .62);
        else if (open) col *= 1.0 - .45 * smoothstep(.16, 0.0, size.y - p.y) - .2 * smoothstep(.1, 0.0, min(p.x, size.x - p.x));
        // A line of snow on the sill and the middle rail.
        float drift = .035 + .02 * sin(p.x * 9.0 + seed) + .05 * smoothstep(size.x * .3, 0.0, e.x);
        float snow = smoothstep(aa, -aa, abs(p.y - drift * .5) - drift * .5) * step(0.0, p.x) * step(p.x, size.x);
        if (kind < 2.5) col = mix(col, vec3(.95, .97, 1.0) * (day * 1.2 + .05), snow);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${FOG_APPLY}
      }`,
  });
}

/** Quads for windowMaterial. Texture coordinates are metres from the pane's lower left corner. */
export class Windows {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private pane: number[] = [];
  private trim: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();
  get count() {
    return this.idx.length;
  }
  add(m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, kind: number, seed: number, trim: string) {
    const e = m.elements;
    const b = this.pos.length / 3;
    const pad = 0.1;
    for (const [u, v] of [[-pad, -pad], [w + pad, -pad], [w + pad, h + pad], [-pad, h + pad]]) {
      const [lx, ly] = [x - w / 2 + u, y + v];
      this.pos.push(e[0] * lx + e[4] * ly + e[8] * z + e[12], e[1] * lx + e[5] * ly + e[9] * z + e[13], e[2] * lx + e[6] * ly + e[10] * z + e[14]);
      this.nor.push(e[8], e[9], e[10]);
      this.uv.push(u, v);
      this.pane.push(w, h, seed, kind);
      this.c.set(trim);
      this.trim.push(this.c.r, this.c.g, this.c.b);
    }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    const f = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f("position", this.pos, 3);
    f("normal", this.nor, 3);
    f("uv", this.uv, 2);
    f("pane", this.pane, 4);
    f("trim", this.trim, 3);
    g.setIndex(this.idx);
    return g;
  }
}

/** Every sign and mural, painted into one texture. */
export class SignPainter {
  private canvas = document.createElement("canvas");
  private c: CanvasRenderingContext2D;
  private shelves: { x: number; y: number; h: number }[] = [];
  private bottom = 0;
  private painted = new Map<string, [number, number, number, number]>();
  private t?: THREE.CanvasTexture;

  constructor(
    readonly fonts: { script: string; sans: string; deco: string; block: string },
    private aniso: number,
    private W = 4096,
    private H = 3328,
  ) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.c = this.canvas.getContext("2d")!;
  }

  /** Paints a w×h tile and returns its texture coordinates for Batch.quad. */
  paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const { W, H } = this;
    let shelf = this.shelves.find((q) => q.h >= h && q.h < h * 1.3 && q.x + w <= W);
    if (!shelf) {
      if (this.bottom + h > H) throw new Error("Sign texture is full: make some signs smaller");
      shelf = { x: 0, y: this.bottom, h };
      this.shelves.push(shelf);
      this.bottom += h + 8;
    }
    const { x, y } = shelf;
    shelf.x += w + 8;
    this.c.save();
    this.c.translate(x, y);
    this.c.beginPath();
    this.c.rect(0, 0, w, h);
    this.c.clip();
    draw(this.c, w, h);
    this.c.restore();
    if (this.t) this.t.needsUpdate = true;
    return [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H] as [number, number, number, number];
  }

  sign(
    text: string,
    { bg = "#7a3030", fg = "#fff6e4", w = 480, h = 96, font = "script", border = "", shadow = "rgba(0,0,0,.35)" }: { bg?: string; fg?: string; w?: number; h?: number; font?: "script" | "sans" | "deco" | "block"; border?: string; shadow?: string } = {},
  ) {
    const key = [text, bg, fg, w, h, font, border].join("|");
    const seen = this.painted.get(key);
    if (seen) return seen;
    const uv = this.paint(w, h, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      if (border) {
        c.strokeStyle = border;
        c.lineWidth = h * 0.035;
        c.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
      }
      let size = h * { script: 0.72, sans: 0.56, deco: 0.62, block: 0.5 }[font];
      const set = () => (c.font = `${font === "sans" ? 700 : 400} ${size}px ${this.fonts[font]}`);
      set();
      while (c.measureText(text).width > w - h * 0.4) {
        size -= 1;
        set();
      }
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = shadow;
      c.fillText(text, w / 2 + h * 0.025, h / 2 + h * 0.055);
      c.fillStyle = fg;
      c.fillText(text, w / 2, h / 2 + h * 0.025);
    });
    this.painted.set(key, uv);
    return uv;
  }

  texture() {
    if (!this.t) {
      this.t = new THREE.CanvasTexture(this.canvas);
      this.t.colorSpace = THREE.SRGBColorSpace;
      this.t.anisotropy = this.aniso;
    }
    return this.t;
  }
  material() {
    this.texture();
    return new THREE.MeshBasicMaterial({ map: this.t, vertexColors: true });
  }
}

/** Every Christmas bulb: one draw call for the lights and one for their reflections in the road. */
export class Bulbs {
  get count() {
    return this.pos.length / 3;
  }
  private pos: number[] = [];
  private col: number[] = [];
  private data: number[] = [];
  private color = new THREE.Color();
  private v = new THREE.Vector3();

  /** `on` is how far down 34th Street the switch must reach; negative means always lit. */
  add(m: THREE.Matrix4, x: number, y: number, z: number, color: string, size = 0.34, on?: number) {
    this.v.set(x, y, z).applyMatrix4(m);
    this.color.set(color);
    const { x: X, z: Z } = this.v;
    const along = X * ALONG.x + Z * ALONG.z;
    const block = Math.abs(Z * ALONG.x - X * ALONG.z) < 24 && Math.abs(along) < HALF_BLOCK + 4;
    this.pos.push(X, this.v.y, Z);
    this.col.push(this.color.r, this.color.g, this.color.b);
    this.data.push(size, on ?? (block ? along + HALF_BLOCK : -100), Math.random() * 6.28);
  }

  line(m: THREE.Matrix4, points: [number, number, number][], colors: string | string[], { gap = 0.4, size = 0.34 } = {}) {
    const list = Array.isArray(colors) ? colors : [colors];
    let n = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / gap));
      for (let s = i ? 1 : 0; s <= steps; s++) {
        const t = s / steps;
        this.add(m, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, list[n++ % list.length], size);
      }
    }
  }

  ring(m: THREE.Matrix4, x: number, y: number, z: number, r: number, colors: string | string[], from = 0, to = Math.PI * 2, gap = 0.2) {
    const n = Math.max(6, Math.round((r * Math.abs(to - from)) / gap));
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
    }
    this.line(m, pts, colors, { gap });
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("data", new THREE.Float32BufferAttribute(this.data, 3));
    return g;
  }
  points() {
    return new THREE.Points(this.geometry(), bulbMaterial());
  }
}

export function bulbMaterial() {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec3 data;
      uniform float uTime, uWave, uScale, uTwinkle;
      varying vec3 vColor;
      varying float vOn, vPx;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float age = uWave - data.y;
        float lit = smoothstep(0.0, 1.5, age);
        float flash = lit * (1.0 - smoothstep(1.5, 12.0, age)) * .9;
        float tw = 1.0 - uTwinkle * .4 * (0.5 + 0.5 * sin(uTime * 2.6 + data.z * 3.0));
        vOn = lit * (tw + flash) * smoothstep(320.0, 150.0, -mv.z);
        vColor = color;
        float s = data.x * uScale / max(-mv.z, .1);
        vOn *= min(1.0, s / 3.0 + .2);
        vPx = clamp(s, 2.5, 220.0);
        gl_PointSize = lit > 0.0 ? vPx : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vOn, vPx;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.0;
        if (d > 1.0) discard;
        // A hard little bulb, exactly one pixel soft at the edge, in a faint halo.
        float aa = 2.0 / vPx;
        float core = 1.0 - smoothstep(.27 - aa, .27 + aa, d);
        float hot = 1.0 - smoothstep(0.0, .2, d);
        float halo = pow(1.0 - d, 3.0) * .1;
        gl_FragColor = vec4(vColor * (halo + core * 3.4) + vec3(1.0, .9, .75) * hot * 2.4, 1.0) * vOn;
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Reflections, without rendering the street twice. The bulbs are drawn upside
 * down below the road, and only where the road is in front of them. The road
 * goes first and the houses after, so houses cover what they should.
 */
export function reflectionMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    depthWrite: false,
    depthFunc: THREE.GreaterDepth,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec3 data;
      uniform float uWave, uScale;
      varying vec3 vColor;
      varying float vOn;
      varying vec2 vHit;
      ${GROUND}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        // Upside down below the street it hangs over.
        float street = groundAt(w.xz);
        float up = w.y - street;
        w.y = street - up;
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        float high = max(cameraPosition.y - groundAt(cameraPosition.xz), .1);
        float t = high / max(high + up, .01);
        vHit = mix(cameraPosition.xz, w.xz, t);
        vOn = smoothstep(0.0, 1.5, uWave - data.y) * smoothstep(130.0, 40.0, -mv.z) / (1.0 + up * .3) * min(1.0, data.x * data.x * 7.0);
        vColor = color;
        // A street lamp lays a long stripe on wet asphalt, towards whoever is looking.
        float lamp = smoothstep(.8, 1.4, data.x);
        vOn *= 1.0 + lamp * 9.0;
        float s = data.x * uScale / max(-mv.z, .1);
        // Up close a reflection is as wide as a hand, and mostly blur.
        vOn /= 1.0 + 9.0 * s / uScale * (1.0 + up * .4);
        gl_PointSize = vOn > 0.0 ? clamp(s * (4.0 + up * .5), 6.0, 260.0) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vOn;
      varying vec2 vHit;
      uniform float uMirror;
      void main() {
        vec2 q = (gl_PointCoord - .5) * 2.0;
        q.x += sin(q.y * 5.0 + vHit.x * 3.0) * .012;
        float d = length(q * vec2(4.2, 1.0));
        if (d > 1.0) discard;
        float wet = .22 + .78 * smoothstep(-.3, .6, sin(vHit.x * .9 + sin(vHit.y * 1.3)) * sin(vHit.y * 1.1));
        gl_FragColor = vec4(vColor * pow(1.0 - d, 2.0) * vOn * wet * uMirror, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return m;
}
