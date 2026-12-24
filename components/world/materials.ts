import * as THREE from "three";
import { seeded } from "./build";

export const HOLIDAY = ["#ff3b4e", "#31e07a", "#3aa0ff", "#ffc93c", "#ff5fa2", "#ff8a2b"];

/** Shared by every shader in the scene. */
export const uniforms = {
  uTime: { value: 0 },
  /** How far down 34th Street the lights have reached, in metres. */
  uWave: { value: -10 },
  uScale: { value: 600 },
  uTwinkle: { value: 1 },
};

/**
 * Hundreds of real lights would melt a phone, so street lamps, shop windows and
 * the 34th Street glow are worked out from world position in the shader.
 */
const LIGHT_FIELD = /* glsl */ `
uniform float uWave;
uniform float uTime;
varying vec3 vWPos;
varying vec3 vWNor;
vec3 holiday(float i) {
  float k = mod(i, 6.0);
  if (k < 1.0) return vec3(1.0, .22, .24);
  if (k < 2.0) return vec3(1.0, .66, .2);
  if (k < 3.0) return vec3(.2, .85, .45);
  if (k < 4.0) return vec3(1.0, .32, .62);
  if (k < 5.0) return vec3(.25, .55, 1.0);
  return vec3(1.0, .5, .16);
}
vec3 neighborhoodLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float sz = -45.0 * float(i);
    float cell = floor((p.x - 10.0) / 24.0);
    float side = mod(cell, 2.0) < 1.0 ? 1.0 : -1.0;
    vec3 lamp = vec3((cell + .5) * 24.0 + 10.0, 5.2, sz + side * 5.6);
    vec3 d = lamp - p;
    float nl = max(dot(n, normalize(d)), 0.0) * .8 + .2;
    sum += vec3(1.0, .7, .38) * nl * 1.9 * (1.0 - smoothstep(6.0, 12.0, abs(d.x))) / (1.0 + dot(d, d) * .06);
  }
  float av = abs(p.z + 90.0);
  sum += vec3(1.0, .62, .42) * .55 * smoothstep(1.0, 8.0, av) * (1.0 - smoothstep(10.2, 12.0, av)) * exp(-p.y * .28);
  float reach = smoothstep(0.0, 9.0, uWave - (p.x + 60.0)) * smoothstep(64.0, 54.0, abs(p.x));
  float dz = abs(p.z);
  float band = 1.0 - smoothstep(12.5, 17.0, dz);
  float h = p.x / 6.0 + (p.z > 0.0 ? 2.5 : 0.0);
  float f = smoothstep(.25, .75, fract(h));
  vec3 c = mix(holiday(floor(h)), holiday(floor(h) + 1.0), f);
  c = mix(c, vec3(1.0, .7, .42), .34);
  sum += reach * band * c * (.3 + .85 * smoothstep(1.0, 11.0, dz)) * (.35 + .65 * exp(-p.y * .1));
  return sum;
}
`;

export function lit(params: THREE.MeshLambertMaterialParameters = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWave = uniforms.uWave;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvWNor = normalize(mat3(modelMatrix) * normal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${LIGHT_FIELD}`)
      .replace(
        "#include <aomap_fragment>",
        "#include <aomap_fragment>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * neighborhoodLight(vWPos, normalize(vWNor));",
      );
  };
  material.customProgramCacheKey = () => "neighborhood";
  return material;
}

function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const grey = (v: number) => `rgb(${v},${v},${v})`;

/** Textures are greyscale where the house colour comes from the vertices. */
export function makeMaterials() {
  const r = seeded(36);
  const brick = canvasTexture(256, (c, s) => {
    c.fillStyle = grey(165);
    c.fillRect(0, 0, s, s);
    const h = s / 16;
    for (let y = 0; y < 16; y++)
      for (let x = -1; x < 8; x++) {
        c.fillStyle = grey(205 + r() * 50);
        c.fillRect(x * 32 + (y % 2) * 16 + 1, y * h + 1, 30, h - 2);
      }
  });
  const formstone = canvasTexture(512, (c, s) => {
    c.fillStyle = "#cfc6b6";
    c.fillRect(0, 0, s, s);
    const tones = ["#c4a67d", "#8b8178", "#a69882", "#9b9b82", "#b8a88a", "#a39a8c", "#d2bd98"];
    const rows = [64, 44, 72, 52, 60, 40, 76, 48, 56];
    let y = 0;
    for (const h of rows) {
      let x = 0;
      while (x < s) {
        const left = s - x;
        const w = left < 130 ? left : 48 + r() * 72;
        c.fillStyle = tones[Math.floor(r() * tones.length)];
        c.beginPath();
        c.roundRect(x + 3, y + 3, w - 6, h - 6, 9);
        c.fill();
        c.fillStyle = "rgba(255,255,255,.22)";
        c.fillRect(x + 10, y + 5, w - 20, 5);
        c.fillStyle = "rgba(40,25,20,.25)";
        c.fillRect(x + 9, y + h - 10, w - 18, 5);
        x += w;
      }
      y += h;
    }
  });
  const siding = canvasTexture(128, (c, s) => {
    for (let y = 0; y < 8; y++) {
      const g = c.createLinearGradient(0, y * 16, 0, y * 16 + 16);
      g.addColorStop(0, grey(255));
      g.addColorStop(0.85, grey(215));
      g.addColorStop(1, grey(130));
      c.fillStyle = g;
      c.fillRect(0, y * 16, s, 16);
    }
  });
  const speckle = canvasTexture(256, (c, s) => {
    c.fillStyle = grey(232);
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 3500; i++) {
      c.fillStyle = grey(190 + r() * 65);
      c.fillRect(r() * s, r() * s, 2, 2);
    }
  });
  const leopard = canvasTexture(256, (c, s) => {
    c.fillStyle = "#e3a85c";
    c.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const px = x * 32 + (y % 2) * 16 + r() * 8;
        const py = y * 32 + r() * 8 + 12;
        c.fillStyle = "#a8662a";
        c.beginPath();
        c.arc(px, py, 7, 0, 7);
        c.fill();
        c.strokeStyle = "#2f1a10";
        c.lineWidth = 5;
        c.beginPath();
        const a = r() * 6;
        c.arc(px, py, 10, a, a + 2);
        c.stroke();
        c.beginPath();
        c.arc(px, py, 10, a + 2.8, a + 4.9);
        c.stroke();
      }
  });
  return {
    brick: lit({ map: brick }),
    formstone: lit({ map: formstone }),
    siding: lit({ map: siding }),
    ground: lit({ map: speckle }),
    leopard: lit({ map: leopard }),
    plain: lit(),
    /** Windows, bulbs and anything that makes its own light. */
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;
export type Surface = keyof Materials;

/** Every sign and mural, painted into one texture. */
export class SignPainter {
  private canvas = document.createElement("canvas");
  private c: CanvasRenderingContext2D;
  private x = 0;
  private y = 0;
  private shelf = 0;
  static SIZE = 2048;

  constructor(
    readonly script: string,
    readonly sans: string,
  ) {
    this.canvas.width = this.canvas.height = SignPainter.SIZE;
    this.c = this.canvas.getContext("2d")!;
  }

  /** Paints a w×h tile and returns its texture coordinates for Batch.quad. */
  paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const S = SignPainter.SIZE;
    if (this.x + w > S) {
      this.x = 0;
      this.y += this.shelf + 4;
      this.shelf = 0;
    }
    if (this.y + h > S) throw new Error("Sign texture is full: make some signs smaller");
    const { x, y } = this;
    this.x += w + 4;
    this.shelf = Math.max(this.shelf, h);
    this.c.save();
    this.c.translate(x, y);
    this.c.beginPath();
    this.c.rect(0, 0, w, h);
    this.c.clip();
    draw(this.c, w, h);
    this.c.restore();
    return [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S] as [number, number, number, number];
  }

  sign(
    text: string,
    { bg = "#7a3030", fg = "#fff6e4", w = 400, h = 84, script = true, border = "" } = {},
  ) {
    return this.paint(w, h, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      if (border) {
        c.strokeStyle = border;
        c.lineWidth = 5;
        c.strokeRect(6, 6, w - 12, h - 12);
      }
      let size = h * (script ? 0.72 : 0.5);
      const font = () =>
        (c.font = script ? `400 ${size}px ${this.script}` : `700 ${size}px ${this.sans}`);
      font();
      while (c.measureText(text).width > w - 40) {
        size -= 2;
        font();
      }
      c.fillStyle = fg;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, w / 2, h / 2 + 2);
    });
  }

  material() {
    const t = new THREE.CanvasTexture(this.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: t, vertexColors: true });
  }
}

/** Every Christmas bulb in the neighborhood: one draw call. */
export class Bulbs {
  private pos: number[] = [];
  private col: number[] = [];
  private data: number[] = [];
  private color = new THREE.Color();
  private v = new THREE.Vector3();

  /** `on` is how far down 34th Street the switch must reach; negative means always lit. */
  add(m: THREE.Matrix4, x: number, y: number, z: number, color: string, size = 0.34, on?: number) {
    this.v.set(x, y, z).applyMatrix4(m);
    this.color.set(color);
    const street = Math.abs(this.v.z) < 21 && Math.abs(this.v.x) < 62;
    this.pos.push(this.v.x, this.v.y, this.v.z);
    this.col.push(this.color.r, this.color.g, this.color.b);
    this.data.push(size, on ?? (street ? this.v.x + 60 : -100), Math.random() * 6.28);
  }

  line(
    m: THREE.Matrix4,
    points: [number, number, number][],
    colors: string | string[],
    { gap = 0.42, size = 0.34 } = {},
  ) {
    const list = Array.isArray(colors) ? colors : [colors];
    let n = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const steps = Math.max(1, Math.round(len / gap));
      for (let s = i ? 1 : 0; s <= steps; s++) {
        const t = s / steps;
        this.add(
          m,
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t,
          list[n++ % list.length],
          size,
        );
      }
    }
  }

  ring(m: THREE.Matrix4, x: number, y: number, z: number, r: number, colors: string | string[], from = 0, to = Math.PI * 2, gap = 0.3) {
    const n = Math.max(6, Math.round((r * Math.abs(to - from)) / 0.25));
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
    }
    this.line(m, pts, colors, { gap });
  }

  points() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("data", new THREE.Float32BufferAttribute(this.data, 3));
    return new THREE.Points(g, bulbMaterial());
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
      varying float vOn;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float age = uWave - data.y;
        float lit = smoothstep(0.0, 1.5, age);
        float flash = lit * (1.0 - smoothstep(1.5, 12.0, age)) * .9;
        float tw = 1.0 - uTwinkle * .38 * (0.5 + 0.5 * sin(uTime * 2.6 + data.z * 3.0));
        vOn = lit * (tw + flash) * smoothstep(170.0, 90.0, -mv.z);
        vColor = color;
        float s = data.x * uScale / max(-mv.z, .1);
        vOn *= min(1.0, s / 2.5 + .25);
        gl_PointSize = lit > 0.0 ? clamp(s, 2.5, 90.0) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vOn;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.0;
        if (d > 1.0) discard;
        float halo = pow(1.0 - d, 2.4) * .7;
        float core = smoothstep(.36, .16, d);
        gl_FragColor = vec4(vColor * halo + mix(vColor, vec3(1.0), .22) * core, 1.0) * vOn;
        #include <colorspace_fragment>
      }`,
  });
}
