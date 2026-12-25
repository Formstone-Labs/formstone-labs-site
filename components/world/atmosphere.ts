import * as THREE from "three";
import { at, ball, Batch, cone, ID, seeded, torus } from "./build";
import { BALL_DROP } from "./layout";
import { Bulbs, bulbMaterial, HOLIDAY, uniforms, type Materials } from "./materials";

/** Follows the camera, so it is always the same distance away. */
export function sky() {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(390, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { uFogColor: uniforms.uFogColor, uTime: uniforms.uTime },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 p;
        uniform vec3 uFogColor;
        uniform float uTime;
        float hash(vec2 v) { return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 v) {
          vec2 i = floor(v), f = fract(v);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 v) { return noise(v) * .5 + noise(v * 2.1 + 4.0) * .27 + noise(v * 4.3 + 9.0) * .15 + noise(v * 9.1) * .08; }
        void main() {
          vec3 q = normalize(p);
          vec3 low = vec3(.47, .25, .33), mid = vec3(.19, .16, .33), high = vec3(.05, .065, .17);
          vec3 c = mix(low, mid, smoothstep(.0, .22, q.y));
          c = mix(c, high, smoothstep(.14, .75, q.y));
          vec3 moon = normalize(vec3(-.62, .4, -.5));
          float d = distance(q, moon);
          // Thin winter cloud, lit from below by the city and from behind by the moon.
          vec2 k = q.xz / max(q.y + .12, .05);
          float cloud = smoothstep(.46, .78, fbm(k * 1.15 + vec2(uTime * .004, 0.0))) * smoothstep(.02, .2, q.y);
          c = mix(c, vec3(.4, .23, .42), cloud * .34);
          c += vec3(.5, .45, .62) * exp(-d * 5.5) * (.42 + cloud * .5);
          vec3 u = normalize(cross(moon, vec3(0, 1, 0)));
          vec2 m = vec2(dot(q, u), dot(q, cross(u, moon))) / .05;
          float disc = 1.0 - smoothstep(1.0 - fwidth(d) * 30.0, 1.0, length(m));
          float sea = smoothstep(.45, .66, fbm(m * 1.7 + 3.0));
          c = mix(c, vec3(1.0, .96, .86) - sea * vec3(.17, .17, .14) - .1 * dot(m, m), disc * step(0.0, dot(q, moon)));
          // Rooftops and treetops past the last street.
          float a = atan(q.x, q.z) * 40.0;
          float ridge = .012 + .03 * noise(vec2(a * .22, 1.0)) + .014 * step(.5, hash(vec2(floor(a), 2.0))) * hash(vec2(floor(a), 5.0));
          float dark = 1.0 - smoothstep(ridge - .0012, ridge + .0012, q.y);
          vec3 haze = pow(uFogColor, vec3(.4545));
          c = mix(c, haze, dark);
          c = mix(c, haze, 1.0 - smoothstep(-.02, .09, q.y));
          // Painted by eye, so back to linear light for the lens.
          gl_FragColor = vec4(pow(max(c, 0.0), vec3(2.2)) * .8 + disc * step(0.0, dot(q, moon)) * .6, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -20;
  dome.frustumCulled = false;
  const r = seeded(88);
  const n = 900;
  const stars = new Float32Array(n * 3);
  const size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28;
    const y = 0.14 + r() * 0.85;
    const k = Math.sqrt(1 - y * y);
    stars.set([Math.cos(a) * k * 380, y * 380, Math.sin(a) * k * 380], i * 3);
    size[i] = 0.5 + r() ** 5 * 1.7;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(stars, 3));
  g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uScale: uniforms.uScale, uTime: uniforms.uTime },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float size; uniform float uScale, uTime; varying float a;
        void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.5, size * uScale * .0032); a = min(1.0, size) * (.75 + .25 * sin(uTime * 1.3 + position.x)); }`,
      fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(.93, .94, 1.0, a * smoothstep(1.0, .35, d)); }",
    }),
  );
  points.renderOrder = -19;
  points.frustumCulled = false;
  group.add(dome, points);
  return group;
}

/** Snow falls in a tile around the camera; the shader wraps it. */
export function snowfall() {
  const n = 1400;
  const r = seeded(12);
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 80, r() * 22, (r() - 0.5) * 80], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uScale: uniforms.uScale },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uScale;
        varying float a;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * (1.1 + fract(p.x * 7.3) * .8), 22.0);
          vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
          w.x += sin(uTime * .7 + position.z) * .6;
          // Wrap around the camera so there is always some nearby.
          w.xz = cameraPosition.xz + mod(w.xz - cameraPosition.xz + 40.0, 80.0) - 40.0;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(.07 * uScale / -mv.z, 1.0, 9.0);
          a = smoothstep(40.0, 25.0, -mv.z) * .75 * smoothstep(1.0, 3.0, -mv.z);
        }`,
      fragmentShader:
        "varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(.93, .95, 1.0, a * smoothstep(1.0, .3, d)); }",
    }),
  );
  points.frustumCulled = false;
  return points;
}

export function flamingoSleigh(geo: THREE.BufferGeometry, mats: Materials) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(geo, mats.person);
    m.position.set(1.8 + Math.floor(i / 2) * 1.35, Math.floor(i / 2) * 0.12, i % 2 ? 0.45 : -0.45);
    m.scale.setScalar(1.15);
    g.add(m);
  }
  const b = new Batch();
  b.box(ID, [-1.5, 0.35, -0.6], [0.7, 0.95, 0.6], "#c2223c");
  b.box(ID, [-1.55, 0.95, -0.65], [-1.1, 1.7, 0.65], "#c2223c");
  for (const z of [-0.5, 0.5]) b.box(ID, [-1.7, 0.1, z - 0.05], [1.1, 0.2, z + 0.05], "#ffc93c");
  // The driver, in a hurry.
  b.shape(ball(24), at(ID, -0.55, 1.25, 0, 0.52), "#d8283a");
  b.shape(torus(0.12, 28), at(ID, -0.55, 1.12, 0, 0.51, 0, 0, Math.PI / 2), "#1a1420");
  b.shape(ball(22), at(ID, -0.5, 1.93, 0, 0.27), "#f0c4a4");
  b.shape(ball(18), at(ID, -0.35, 1.78, 0, [0.2, 0.27, 0.26]), "#ffffff");
  b.shape(ball(10), at(ID, -0.21, 1.95, 0, 0.055), "#e8747c");
  for (const s of [-1, 1]) b.shape(ball(8), at(ID, -0.26, 2.03, s * 0.09, 0.026), "#1a1420");
  b.shape(torus(0.25, 24), at(ID, -0.52, 2.08, 0, 0.23, 0, 0.15, Math.PI / 2), "#ffffff");
  b.shape(cone(20), at(ID, -0.6, 2.36, 0, [0.24, 0.55, 0.24], 0, 0.28), "#d8283a");
  b.shape(ball(12), at(ID, -0.69, 2.64, 0, 0.085), "#ffffff");
  g.add(new THREE.Mesh(b.geometry(), mats.person));
  const lights = new Bulbs();
  // Reins, and enough bulbs to be seen from Keswick Road.
  lights.line(ID, [[0.7, 0.9, 0], [2, 0.75, 0], [4.8, 1, 0]], "#ffd98a", { gap: 0.25, size: 0.25 });
  lights.line(ID, [[-1.6, 0.15, 0.62], [1.1, 0.15, 0.62]], HOLIDAY, { gap: 0.25 });
  lights.line(ID, [[-1.6, 0.15, -0.62], [1.1, 0.15, -0.62]], HOLIDAY, { gap: 0.25 });
  g.add(lights.points());
    return g;
}

export class Fireworks {
  private static MAX = 900;
  private p = new Float32Array(Fireworks.MAX * 3);
  private v = new Float32Array(Fireworks.MAX * 3);
  private c = new Float32Array(Fireworks.MAX * 3);
  private d = new Float32Array(Fireworks.MAX * 3);
  private life = new Float32Array(Fireworks.MAX);
  private head = 0;
  private wait = 0;
  readonly points: THREE.Points;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.c, 3));
    for (let i = 0; i < Fireworks.MAX; i++) this.d[i * 3 + 1] = -100;
    g.setAttribute("data", new THREE.BufferAttribute(this.d, 3));
    this.points = new THREE.Points(g, bulbMaterial());
    this.points.frustumCulled = false;
  }
  start() {
    this.wait = 0;
  }
  maybe(dt: number, boom: () => void) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.35 + Math.random() * 0.4;
    const x = BALL_DROP.x + 26 + Math.random() * 30;
    const y = 21 + Math.random() * 15;
    const z = (Math.random() - 0.5) * 44;
    const color = new THREE.Color(HOLIDAY[Math.floor(Math.random() * 6)]);
    for (let i = 0; i < 90; i++) {
      const k = this.head++ % Fireworks.MAX;
      const a = i * 2.4;
      const h = 1 - (i / 89) * 2;
      const r = Math.sqrt(1 - h * h);
      const s = 9 + Math.random() * 2;
      this.p.set([x, y, z], k * 3);
      this.v.set([Math.cos(a) * r * s, h * s + 1, Math.sin(a) * r * s], k * 3);
      this.c.set([color.r, color.g, color.b], k * 3);
      this.life[k] = 1;
    }
    this.points.geometry.attributes.color.needsUpdate = true;
    boom();
  }
  update(dt: number) {
    let any = false;
    for (let k = 0; k < Fireworks.MAX; k++) {
      if (this.life[k] <= 0) continue;
      any = true;
      this.life[k] -= dt * 0.55;
      const i = k * 3;
      for (let a = 0; a < 3; a++) {
        this.v[i + a] *= 1 - dt * 0.9;
        this.p[i + a] += this.v[i + a] * dt;
      }
      this.v[i + 1] -= dt * 2.4;
      this.d[i] = Math.max(0, this.life[k]) * 1.7;
    }
    this.points.visible = any;
    if (any) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.data.needsUpdate = true;
    }
  }
}
