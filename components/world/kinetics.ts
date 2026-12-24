import * as THREE from "three";
import { RIDES } from "@/lib/race";
import { at, ball, Batch, cone, cyl, ID, seeded, torus, type Color, type V3 } from "./build";
import { Figure, type Look } from "./figures";
import type { Solids } from "./map";
import { Bulbs, HOLIDAY, type Materials, type SignPainter } from "./materials";
import { along } from "./street";

/**
 * A tribute to the Baltimore Kinetic Sculpture Race, which the American Visionary
 * Art Museum has run since 1999: works of art that people pedal through the city,
 * the harbor, the sand and the mud. Hampden isn't on the real course. It is here.
 */
type Point = { x: number; z: number };

// ---- Where they go ----
/** Where each leg turns, and the street it follows to get there. Both loops go clockwise, so everybody keeps right. */
const LOOPS: { street: string; from: Point; to: Point }[][] = [
  [
    { street: "Chestnut Avenue", from: { x: -61, z: 3 }, to: { x: -74.5, z: -284 } },
    { street: "West 36th Street", from: { x: -74.5, z: -284 }, to: { x: 38, z: -291 } },
    { street: "Keswick Road", from: { x: 38, z: -291 }, to: { x: 59, z: -2.2 } },
    { street: "West 34th Street", from: { x: 59, z: -2.2 }, to: { x: -61, z: 3 } },
  ],
  [
    { street: "Chestnut Avenue", from: { x: -74.5, z: -284 }, to: { x: -61, z: 3 } },
    { street: "West 34th Street", from: { x: -61, z: 3 }, to: { x: -331, z: 15 } },
    { street: "Roland Avenue", from: { x: -331, z: 15 }, to: { x: -346, z: -270 } },
    { street: "West 36th Street", from: { x: -346, z: -270 }, to: { x: -74.5, z: -284 } },
  ],
];
const KEEP_RIGHT = 1.35;

/** A closed loop you can ask for a point on, by distance. */
class Track {
  readonly points: Point[];
  readonly length: number;
  constructor(legs: (typeof LOOPS)[number], solids: Solids) {
    let p: Point[] = [];
    for (const { street, from, to } of legs) {
      const line = [...along(street, 1.5)];
      const n = Math.round(Math.hypot(to.x - from.x, to.z - from.z) / 2);
      for (let i = 0; i < n; i++) {
        const [x, z] = [from.x + ((to.x - from.x) * i) / n, from.z + ((to.z - from.z) * i) / n];
        let best = line[0];
        let d = Infinity;
        for (const q of line) {
          const e = (q.x - x) ** 2 + (q.z - z) ** 2;
          if (e < d) [best, d] = [q, e];
        }
        p.push({ x: best.x, z: best.z });
      }
    }
    p = p.filter((q, i) => Math.hypot(q.x - p[(i + 1) % p.length].x, q.z - p[(i + 1) % p.length].z) > 0.2);
    // Over to the right, then round the corners off.
    const n = p.length;
    p = p.map((q, i) => {
      const [a, b] = [p[(i + n - 2) % n], p[(i + 2) % n]];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: q.x - ((b.z - a.z) / l) * KEEP_RIGHT, z: q.z + ((b.x - a.x) / l) * KEEP_RIGHT };
    });
    for (let pass = 0; pass < 14; pass++) {
      p = p.map((q, i) => {
        const [a, b] = [p[(i + n - 1) % n], p[(i + 1) % n]];
        return { x: (a.x + q.x * 2 + b.x) / 4, z: (a.z + q.z * 2 + b.z) / 4 };
      });
      // Give parked cars and the New Year's pole some room.
      if (pass > 5) for (const q of p) solids.resolve(q, 1.15);
    }
    this.points = [];
    let left = 0;
    for (let i = 0; i < n; i++) {
      const [a, b] = [p[i], p[(i + 1) % n]];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      for (; left < l; left += 0.5) this.points.push({ x: a.x + ((b.x - a.x) * left) / l, z: a.z + ((b.z - a.z) * left) / l });
      left -= l;
    }
    this.length = this.points.length * 0.5;
  }
  at(s: number) {
    const n = this.points.length;
    const k = ((((s * 2) % n) + n) % n);
    const i = Math.floor(k);
    const [a, b, t] = [this.points[i % n], this.points[(i + 1) % n], k - i];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
}

// ---- What they're made of ----
const wheel = (r: number, tire: Color = "#1d1a22", rim: Color = "#c9ced6", fat = 0.07) => {
  const b = new Batch();
  const side = at(ID, 0, 0, 0, 1, Math.PI / 2);
  b.shape(torus(fat, 26), at(side, 0, 0, 0, r), tire);
  b.shape(torus(0.035, 26), at(side, 0, 0, 0, r * 0.88), rim);
  b.shape(cyl(1, 10), at(ID, 0, 0, 0, [r * 0.12, 0.12, r * 0.12], 0, Math.PI / 2), rim);
  for (let i = 0; i < 9; i++) b.shape(cyl(1, 4), at(at(ID, 0, 0, 0, 1, 0, 0, i * 0.349), 0, 0, 0, [0.009, r * 1.76, 0.009]), rim);
  return b.geometry();
};

/** A ball with curls in it: poodle, or bear if the curls are small. */
const curls = (seed: number, size = 7, deep = 0.09) => {
  const g = new THREE.SphereGeometry(1, 46, 32);
  const p = g.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = Math.sin(v.x * size + seed + Math.sin(v.y * size)) * Math.sin(v.y * size * 1.1 + seed * 2) * Math.sin(v.z * size + seed * 3 + Math.cos(v.x * size));
    v.multiplyScalar(1 + deep * k + deep * 0.45 * Math.sin(v.x * size * 2.3 + seed) * Math.cos(v.z * size * 2.1 + v.y * size * 2));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
};

const between = (b: Batch, a: V3, c: V3, r: number, color: Color, seg = 10, taper = 1) => {
  const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const l = d.length();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    new THREE.Vector3(r, l, r),
  );
  b.shape(cyl(taper, seg), m, color);
};

type Part = {
  group: THREE.Group;
  /** Metres behind the front of the vehicle, and how long it is. */
  back: number;
  long: number;
};
type Moving = (t: number, roll: number, dt: number) => void;

class Shop {
  readonly parts: Part[] = [];
  readonly moving: Moving[] = [];
  readonly pilots: Figure[] = [];
  constructor(
    readonly mats: Materials,
    readonly painter: SignPainter,
    readonly signs: THREE.Material,
  ) {}
  part(back: number, long: number) {
    const group = new THREE.Group();
    this.parts.push({ group, back, long });
    return group;
  }
  mesh(b: Batch, m: THREE.Material = this.mats.person) {
    return new THREE.Mesh(b.geometry(), m);
  }
  wheels(g: THREE.Group, r: number, spots: [x: number, z: number][], tire?: Color, rim?: Color, fat?: number) {
    const geo = wheel(r, tire, rim, fat);
    for (const [x, z] of spots) {
      const w = new THREE.Mesh(geo, this.mats.person);
      w.position.set(x, r * (1 + (fat ?? 0.07)), z);
      g.add(w);
      this.moving.push((_, roll) => (w.rotation.x = roll / r));
    }
  }
  /** Somebody to pedal it. */
  pilot(g: THREE.Group, x: number, y: number, z: number, look: Partial<Look>, scale = 0.86) {
    const f = new Figure(this.mats, { skin: "#e8b48c", hair: "#e9b949", coat: "#ff5fa2", pants: "#26408f", glasses: "#1a1420", ...look }, 0);
    f.group.position.set(x, y - 0.66 * scale, z);
    f.group.scale.setScalar(scale);
    g.add(f.group);
    this.pilots.push(f);
    this.moving.push((_, roll, dt) => f.pedal(dt, roll * 1.7 + x * 3));
    const b = new Batch();
    b.box(ID, [x - 0.13, y - 0.12, z - 0.16], [x + 0.13, y - 0.03, z + 0.13], "#1d1a22");
    between(b, [x, y - 0.1, z], [x, 0.35, z + 0.15], 0.03, "#c9ced6");
    between(b, [x - 0.24, y + 0.33, z + 0.5], [x + 0.24, y + 0.33, z + 0.5], 0.02, "#1d1a22");
    between(b, [x, y + 0.33, z + 0.5], [x, 0.35, z + 0.62], 0.026, "#c9ced6");
    g.add(this.mesh(b));
  }
  /** The rules say every sculpture carries a homemade sock creature, all day. */
  sock(g: THREE.Group, x: number, y: number, z: number, color: string) {
    const b = new Batch();
    b.shape(cyl(0.9, 14), at(ID, 0, 0.1, 0, [0.055, 0.22, 0.055]), color);
    b.shape(ball(14), at(ID, 0, 0.24, 0.05, [0.065, 0.055, 0.12]), color);
    b.shape(ball(10), at(ID, 0, 0.225, 0.13, [0.05, 0.012, 0.05]), "#c91a3e");
    for (const s of [-1, 1]) {
      b.shape(ball(8), at(ID, s * 0.035, 0.3, 0.06, 0.026), "#ffffff");
      b.shape(ball(6), at(ID, s * 0.035, 0.302, 0.083, 0.012), "#130d18");
    }
    for (let i = 0; i < 5; i++) b.shape(cone(5), at(ID, (i - 2) * 0.018, 0.32, -0.01, [0.012, 0.08, 0.012], 0, (2 - i) * 0.25), "#ffc93c");
    const m = this.mesh(b);
    m.position.set(x, y, z);
    g.add(m);
    this.moving.push((t) => (m.rotation.z = Math.sin(t * 5 + x * 9) * 0.35));
  }
  lights(g: THREE.Group, fill: (b: Bulbs) => void) {
    const b = new Bulbs();
    fill(b);
    g.add(b.points());
  }
}

// ---- Fifi: the race's mascot, a fifteen-foot pink poodle from the museum itself ----
function fifi(s: Shop) {
  const g = s.part(0, 3.4);
  const [pink, pale] = ["#ff7fb8", "#ffa3cd"];
  const b = new Batch();
  for (const x of [-0.72, 0.72]) between(b, [x, 0.52, -1.75], [x, 0.52, 1.75], 0.045, "#d8528c");
  for (const z of [-1.7, 0, 1.7]) between(b, [-0.72, 0.52, z], [0.72, 0.52, z], 0.045, "#d8528c");
  const [c1, c2, c3] = [curls(1), curls(4), curls(9, 9, 0.11)];
  // Legs, with a pompom at each ankle.
  for (const x of [-0.42, 0.42])
    for (const z of [-1.15, 1.05]) {
      between(b, [x, 0.62, z], [x * 0.9, 1.95, z * 0.92], 0.12, "#ffc4de", 16, 1.15);
      b.shape(c3, at(ID, x, 0.92, z, 0.3, z), pink);
      b.shape(ball(14), at(ID, x, 0.6, z + 0.07, [0.13, 0.09, 0.2]), "#ffc4de");
      for (let i = -1; i < 2; i++) b.shape(ball(8), at(ID, x + i * 0.06, 0.55, z + 0.24, 0.035), "#c91a3e");
    }
  b.shape(ball(30), at(ID, 0, 2.12, -0.35, [0.46, 0.46, 1.05]), "#ffc4de");
  b.shape(c1, at(ID, 0, 2.2, 0.75, [0.78, 0.76, 0.72]), pink);
  b.shape(c2, at(ID, 0, 2.22, -1.15, [0.62, 0.58, 0.55]), pink);
  between(b, [0, 2.5, 0.95], [0, 3.25, 1.2], 0.2, "#ffc4de", 18);
  b.shape(c2, at(ID, 0, 2.72, 1.02, [0.42, 0.3, 0.42]), pale);
  // Head.
  b.shape(ball(28), at(ID, 0, 3.4, 1.3, [0.33, 0.34, 0.36]), "#ffc4de");
  between(b, [0, 3.36, 1.5], [0, 3.26, 2.06], 0.15, "#ffc4de", 18, 0.72);
  b.shape(ball(16), at(ID, 0, 3.26, 2.06, [0.11, 0.1, 0.1]), "#ffc4de");
  b.shape(ball(14), at(ID, 0, 3.34, 2.13, [0.075, 0.055, 0.06]), "#1a1420");
  b.shape(torus(0.16, 16, Math.PI), at(ID, 0, 3.24, 1.98, [0.1, 0.06, 0.12], 0, Math.PI), "#c91a3e");
  for (const x of [-1, 1]) {
    b.shape(ball(16), at(ID, x * 0.16, 3.52, 1.58, [0.085, 0.1, 0.06]), "#ffffff");
    b.shape(ball(12), at(ID, x * 0.155, 3.51, 1.63, [0.045, 0.055, 0.03]), "#1a1420");
    b.shape(ball(8), at(ID, x * 0.145, 3.535, 1.655, 0.014), "#ffffff");
    b.shape(ball(14), at(ID, x * 0.165, 3.58, 1.58, [0.092, 0.055, 0.07], 0, -x * 0.2), "#58b3b0");
    for (let i = 0; i < 5; i++) b.shape(cone(5), at(ID, x * (0.1 + i * 0.035), 3.62 - i * 0.008, 1.65 - i * 0.012, [0.01, 0.12, 0.01], 0, -x * (i * 0.25 - 0.1), 0.9), "#1a1420");
    b.shape(c3, at(ID, x * 0.42, 3.22, 1.22, [0.2, 0.42, 0.24], x, x * 0.12), pink);
  }
  b.shape(c1, at(ID, 0, 3.92, 1.16, [0.42, 0.46, 0.42]), pink);
  for (const x of [-1, 1]) b.shape(ball(14), at(ID, x * 0.17, 3.68, 1.55, [0.16, 0.1, 0.06], 0, x * 0.4), "#c2313f");
  b.shape(ball(10), at(ID, 0, 3.68, 1.58, 0.06), "#ffc93c");
  // Collar, with a tag you could serve crabs on.
  b.shape(torus(0.13, 34), at(ID, 0, 3.02, 1.13, [0.27, 0.27, 0.45], 0, 0, Math.PI / 2 - 0.25), "#ffc93c");
  b.shape(cyl(1, 24), at(ID, 0, 2.86, 1.47, [0.12, 0.03, 0.12], 0, 0, Math.PI / 2), "#ffc93c");
  g.add(s.mesh(b));
  const tail = new Batch();
  between(tail, [0, 0, 0], [0, 0.72, -0.3], 0.06, "#ffc4de");
  tail.shape(c3, at(ID, 0, 0.92, -0.38, 0.3), pink);
  const wag = s.mesh(tail);
  wag.position.set(0, 2.5, -1.45);
  g.add(wag);
  s.moving.push((t) => (wag.rotation.z = Math.sin(t * 6) * 0.35));
  s.wheels(g, 0.42, [[-0.86, 1.4], [0.86, 1.4], [-0.86, -1.4], [0.86, -1.4]], "#1d1a22", "#ff9cc8");
  for (const [x, z] of [[-0.52, 0.05], [0.52, 0.05]]) s.pilot(g, x, 1.12, z, { coat: "#ff5fa2", pants: "#ffffff", glasses: "#ffc93c", hair: "#ffa3cd", rings: 5, extra: "bow" });
  s.lights(g, (l) => {
    l.line(ID, [[-0.8, 0.6, 1.8], [0.8, 0.6, 1.8], [0.8, 0.6, -1.8], [-0.8, 0.6, -1.8], [-0.8, 0.6, 1.8]], ["#ff5fa2", "#ffe9a0"], { gap: 0.2, size: 0.18 });
    for (let i = 0; i < 16; i++) l.add(ID, Math.cos(i * 0.3927) * 0.29, 3.02 + Math.sin(i * 0.3927) * 0.06, 1.13 + Math.sin(i * 0.3927) * 0.3, "#ffffff", 0.12, -100);
  });
  s.sock(g, 0.6, 0.6, 1.85, "#c2313f");
}

// ---- A crocodile in six hinged pieces, each with its own rider ----
function croc(s: Shop) {
  const [green, dark, belly] = ["#3f9a4a", "#2a7038", "#d8d68a"];
  const scales = (b: Batch, z0: number, z1: number, r: number, y: number) => {
    for (let z = z0; z <= z1; z += 0.34) for (const x of [-0.17, 0.17]) b.shape(cone(4), at(ID, x * r * 1.6, y + r * 0.93, z, [0.09, 0.24, 0.14], 0.78), dark);
  };
  const looks: Partial<Look>[] = [
    { coat: "#2f8f5a", hair: "#2f8f5a", pants: "#6a4a2a", glasses: "#ffc93c" },
    { coat: "#c2313f", hair: "#1a1420", pants: "#1a1420", glasses: "#ffffff", skin: "#c98f6a" },
    { coat: "#8fb8e8", hair: "#b8452f", pants: "#ffffff", glasses: "#26408f", rings: 5, extra: "bow" },
    { coat: "#e8e2d0", hair: "#c2313f", pants: "#26408f", glasses: "#1a1420", skin: "#8a5a3c" },
    { coat: "#7a5a3a", hair: "#e0a021", pants: "#5a3a2a", glasses: "#26d0c0" },
    { coat: "#2f8f5a", hair: "#6b3a86", pants: "#3a3040", glasses: "#ff5fa2", skin: "#f0c4a4" },
  ];
  for (let i = 0; i < 6; i++) {
    const g = s.part(i ? 1.78 + (i - 1) * 1.62 : 0, i ? 1.3 : 1.7);
    const b = new Batch();
    const r = [0.46, 0.55, 0.58, 0.54, 0.44, 0.33][i];
    const y = 0.98;
    b.shape(ball(24), at(ID, 0, y, 0, [r, r * 0.86, 0.95]), green);
    b.shape(ball(24), at(ID, 0, y - 0.07, 0, [r * 0.86, r * 0.86, 0.9]), belly);
    scales(b, -0.6, 0.7, r, y - r * 0.12);
    if (i === 1 || i === 4)
      for (const x of [-1, 1]) {
        between(b, [x * r * 0.8, y - 0.1, 0.1], [x * (r + 0.32), 0.45, 0.25], 0.12, green, 12, 0.8);
        b.shape(ball(12), at(ID, x * (r + 0.36), 0.36, 0.36, [0.14, 0.07, 0.2]), green);
        for (let k = -1; k < 2; k++) b.shape(cone(6), at(ID, x * (r + 0.36) + k * 0.08, 0.33, 0.58, [0.03, 0.12, 0.03], 0, 0, Math.PI / 2), "#fffaf0");
      }
    if (!i) {
      // Head, with a jaw that works.
      const top = new Batch();
      top.shape(ball(24), at(ID, 0, 0.16, 0.35, [0.44, 0.26, 0.55]), green);
      top.box(at(ID, 0, 0.02, 0.45, 1, 0, 0, 0.05), [-0.28, 0, 0], [0.28, 0.2, 1.35], green);
      top.shape(ball(16), at(ID, 0, 0.1, 1.8, [0.3, 0.16, 0.22]), green);
      for (const x of [-1, 1]) {
        top.shape(ball(10), at(ID, x * 0.13, 0.24, 1.86, [0.07, 0.06, 0.08]), dark);
        for (let k = 0; k < 8; k++) top.shape(cone(6), at(ID, x * 0.27, -0.04, 0.72 + k * 0.155, [0.045, 0.16, 0.045], 0, Math.PI), "#fffaf0");
        top.shape(ball(16), at(ID, x * 0.23, 0.46, 0.42, 0.17), "#fffbe0");
        top.shape(ball(16), at(ID, x * 0.23, 0.53, 0.38, [0.185, 0.13, 0.18]), green);
      }
      const head = new THREE.Group();
      head.position.set(0, 1.12, 0.6);
      head.add(s.mesh(top));
      const eyes: THREE.Mesh[] = [];
      for (const x of [-1, 1]) {
        const e = new Batch();
        e.shape(ball(12), at(ID, 0, 0, 0.13, [0.06, 0.09, 0.05]), "#1a1420");
        const m = s.mesh(e);
        m.position.set(x * 0.23, 0.45, 0.42);
        eyes.push(m);
        head.add(m);
      }
      const low = new Batch();
      low.box(ID, [-0.25, -0.13, 0], [0.25, 0, 1.5], belly);
      low.box(ID, [-0.17, 0, 0.1], [0.17, 0.05, 1.3], "#e2506a");
      low.shape(ball(14), at(ID, 0, -0.06, 1.5, [0.25, 0.08, 0.15]), belly);
      for (const x of [-1, 1]) for (let k = 0; k < 8; k++) low.shape(cone(6), at(ID, x * 0.22, 0.06, 0.35 + k * 0.15, [0.04, 0.15, 0.04]), "#fffaf0");
      const jaw = s.mesh(low);
      jaw.position.set(0, -0.06, 0.4);
      head.add(jaw);
      g.add(head);
      s.moving.push((t) => {
        const open = Math.max(0, Math.sin(t * 1.6)) ** 2;
        jaw.rotation.x = 0.06 + open * 0.42;
        head.rotation.x = -open * 0.16;
        head.rotation.y = Math.sin(t * 0.7) * 0.12;
        for (const e of eyes) e.rotation.y = Math.sin(t * 1.1) * 0.6;
      });
      // The fairy overhead is a cluster of little lights.
      s.lights(g, (l) => {
        for (let k = 0; k < 26; k++) l.add(ID, Math.cos(k * 2.4) * 0.05 * Math.sqrt(k), 3 + Math.sin(k * 1.7) * 0.2, 1 + Math.sin(k * 2.4) * 0.05 * Math.sqrt(k), k % 3 ? "#ffe9a0" : "#baffc8", 0.16, -100);
      });
      between(b, [0, 1.3, 0], [0, 2.95, 0.95], 0.012, "#c9ced6");
    }
    if (i === 5) {
      const t = new Batch();
      t.shape(cone(18), at(ID, 0, 0.12, -1, [0.29, 2.1, 0.25], 0, 0, -Math.PI / 2 + 0.12), green);
      for (let k = 0; k < 6; k++) t.shape(cone(4), at(ID, 0, 0.36 - k * 0.012, -0.25 - k * 0.27, [0.06, 0.22, 0.12], 0.78), dark);
      const tail = s.mesh(t);
      tail.position.set(0, 0.95, -0.6);
      g.add(tail);
      s.moving.push((q) => {
        tail.rotation.y = Math.sin(q * 2.4) * 0.42;
        tail.rotation.x = -0.12 + Math.sin(q * 1.7) * 0.08;
      });
    }
    if (i) between(b, [0, 0.42, 0.5], [0, 0.42, 1.2], 0.035, "#c9ced6");
    g.add(s.mesh(b));
    s.wheels(g, 0.33, i ? [[-r - 0.12, -0.35], [r + 0.12, -0.35]] : [[0, 0.75], [-r - 0.12, -0.35], [r + 0.12, -0.35]], "#1d1a22", "#ffc93c");
    s.pilot(g, 0, y + r * 0.86 + 0.22, -0.18, looks[i], 0.8);
    if (!i) s.sock(g, 0.34, 1.35, 0.35, "#ff8a2c");
  }
}

// ---- PLATYPUS: a pontoon boat with eight bicycles and one megaphone ----
function platypus(s: Shop) {
  const g = s.part(0, 4.6);
  const b = new Batch();
  const fur = "#7a4f33";
  for (const x of [-0.78, 0.78]) {
    b.shape(cyl(1, 20), at(ID, x, 0.62, 0, [0.21, 4.6, 0.21], 0, 0, Math.PI / 2), "#c3cad2");
    b.shape(ball(16), at(ID, x, 0.62, 2.3, [0.21, 0.21, 0.4]), "#c3cad2");
    b.shape(ball(16), at(ID, x, 0.62, -2.3, [0.21, 0.21, 0.3]), "#c3cad2");
  }
  b.box(ID, [-1.02, 0.82, -2.3], [1.02, 0.9, 2.2], "#a8672f");
  // Fur up the sides, a bill in front and a tail behind.
  const c = curls(3, 10, 0.05);
  for (const x of [-1, 1]) b.shape(c, at(ID, x * 1.02, 1.0, 0, [0.16, 0.34, 2.35]), fur);
  b.shape(c, at(ID, 0, 1.2, 2.3, [0.85, 0.62, 0.62]), fur);
  b.shape(ball(26), at(ID, 0, 1.06, 3.2, [0.66, 0.11, 0.82]), "#e8962e");
  b.shape(ball(26), at(ID, 0, 0.9, 3.12, [0.6, 0.09, 0.72]), "#c87a1e");
  for (const x of [-1, 1]) {
    b.shape(ball(8), at(ID, x * 0.12, 1.17, 3.7, [0.035, 0.02, 0.05]), "#6a3a10");
    b.shape(ball(16), at(ID, x * 0.42, 1.68, 2.62, 0.16), "#ffffff");
    b.shape(ball(12), at(ID, x * 0.42, 1.68, 2.74, [0.08, 0.09, 0.06]), "#1a1420");
  }
  g.add(s.mesh(b));
  const t = new Batch();
  t.shape(ball(26), at(ID, 0, 0, -0.75, [0.55, 0.12, 0.9]), "#5a3826");
  for (let i = -3; i <= 3; i++) for (const q of [-1, 1]) t.box(at(ID, i * 0.13, 0.095, -0.75, 1, q * 0.7), [-0.012, 0, -0.55 + Math.abs(i) * 0.1], [0.012, 0.028, 0.55 - Math.abs(i) * 0.1], "#3a2418");
  const tail = s.mesh(t);
  tail.position.set(0, 1.05, -2.3);
  g.add(tail);
  s.moving.push((q) => (tail.rotation.x = 0.25 + Math.max(0, Math.sin(q * 2.2)) * 0.35));
  s.wheels(g, 0.4, [[-1.16, 1.5], [1.16, 1.5], [-1.16, -1.5], [1.16, -1.5]], "#1d1a22", "#c9ced6", 0.2);
  const vests = ["#ffc93c", "#1fa39a", "#c2313f", "#e8962e", "#26408f", "#ff5fa2", "#8fbf3f", "#6b3a86"];
  for (let i = 0; i < 8; i++)
    s.pilot(g, i % 2 ? 0.46 : -0.46, 1.55, 1.05 - (i >> 1) * 0.95, { coat: vests[i], hair: vests[(i + 3) % 8], pants: "#7a4f33", skin: ["#e8b48c", "#8a5a3c", "#f0c4a4", "#c98f6a"][i % 4], rings: i % 3 ? 0 : 5, glasses: "#1a1420" }, 0.76);
  // The captain steers, and tells everybody else to pedal.
  const cap = new Figure(s.mats, { skin: "#f0c4a4", hair: "#ffffff", coat: "#fffaf0", pants: "#26408f", glasses: "#ffc93c" }, 0);
  cap.group.position.set(0, 1.15, 2.05);
  cap.group.scale.setScalar(0.82);
  g.add(cap.group);
  s.moving.push((q, _, dt) => cap.animate(dt, 0, Math.sin(q * 0.8) > 0.2));
  const horn = new Batch();
  horn.shape(cone(18), at(ID, 0.02, 2.42, 2.55, [0.13, 0.34, 0.13], 0, 0, -Math.PI / 2), "#ffc93c");
  between(horn, [-0.95, 0.9, -2.1], [-0.95, 3, -2.1], 0.022, "#c9ced6");
  g.add(s.mesh(horn));
  const uv = s.painter.sign("PLATYPUS", { bg: "#1fa39a", fg: "#fff6e4", w: 420, h: 130, font: "block" });
  const f = new Batch();
  for (const back of [0, 1]) {
    const m = at(ID, -0.95, 2.5, -2.1, 1, back ? Math.PI / 2 : -Math.PI / 2);
    if (back) f.quad(m, [0, 0, 0.01], [1.3, 0, 0.01], [1.3, 0.42, 0.01], [0, 0.42, 0.01], "#ffffff", uv);
    else f.quad(m, [-1.3, 0, 0.01], [0, 0, 0.01], [0, 0.42, 0.01], [-1.3, 0.42, 0.01], "#ffffff", uv);
  }
  g.add(new THREE.Mesh(f.geometry(), s.signs));
  const halo = new Batch();
  halo.shape(torus(0.05, 44), at(ID, 0, 0, 0, 0.62, 0, 0, Math.PI / 2), "#a8842c");
  const ring = new THREE.Mesh(halo.geometry(), s.mats.glow);
  ring.position.set(0, 2.55, 2.45);
  g.add(ring);
  s.moving.push((q) => (ring.position.y = 2.95 + Math.sin(q * 1.3) * 0.05));
  s.lights(g, (l) => {
    for (const x of [-1.06, 1.06]) l.line(ID, [[x, 1.35, -2.2], [x, 1.35, 2.1]], HOLIDAY, { gap: 0.22, size: 0.18 });
  });
  s.sock(g, 0.75, 0.9, 1.95, "#8fbf3f");
}

// ---- A blue crab made of soda bottles ----
function crab(s: Shop) {
  const g = s.part(0, 2.4);
  const [blue, deep, red] = ["#3f86d8", "#27569c", "#e2452f"];
  const b = new Batch();
  const r = seeded(52);
  b.shape(ball(30), at(ID, 0, 1.25, 0, [1.22, 0.44, 0.86]), deep);
  b.shape(ball(26), at(ID, 0, 1.1, 0, [1.08, 0.38, 0.78]), "#e8eef4");
  // Bottles, neck out, all over the shell.
  for (let i = 0; i < 150; i++) {
    const y = 0.12 + 0.88 * ((i + 0.5) / 150);
    const a = i * 2.39996;
    const q = Math.sqrt(1 - y * y);
    const n = new THREE.Vector3((Math.cos(a) * q) / 1.22, y / 0.44, (Math.sin(a) * q) / 0.86).normalize();
    const p = new THREE.Vector3(Math.cos(a) * q * 1.22, 1.25 + y * 0.44, Math.sin(a) * q * 0.86);
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(1, 1, 1));
    const color = new THREE.Color(blue).offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.14);
    b.shape(cyl(0.9, 9), at(m, 0, 0.05, 0, [0.062, 0.16, 0.062]), color);
    b.shape(cyl(0.35, 9), at(m, 0, 0.16, 0, [0.056, 0.07, 0.056]), color);
    b.shape(cyl(1, 7), at(m, 0, 0.21, 0, [0.024, 0.035, 0.024]), i % 5 ? "#ffffff" : red);
  }
  for (const x of [-1, 1]) {
    b.shape(cone(8), at(ID, x * 1.42, 1.28, 0, [0.14, 0.5, 0.2], 0, -x * Math.PI / 2), deep);
    // Three walking legs and a paddle.
    for (let k = 0; k < 4; k++) {
      const z = 0.3 - k * 0.3;
      const splay = 0.34 - k * 0.3;
      const knee: V3 = [x * 1.6, 1.42 + (k % 2) * 0.05, z + splay * 0.5];
      between(b, [x * 0.95, 1.1, z], knee, 0.07, blue, 10, 0.85);
      between(b, knee, [x * 1.92, k === 3 ? 0.95 : 0.4, z + splay * 1.3], 0.055, blue, 10, 0.4);
      if (k === 3) b.shape(ball(14), at(ID, x * 1.94, 0.86, z - 0.86, [0.09, 0.17, 0.27]), deep);
    }
    between(b, [x * 0.22, 1.4, 0.78], [x * 0.26, 1.78, 0.95], 0.04, blue);
    b.shape(ball(14), at(ID, x * 0.26, 1.86, 0.98, 0.12), "#ffffff");
    b.shape(ball(10), at(ID, x * 0.25, 1.87, 1.07, [0.055, 0.065, 0.04]), "#1a1420");
    for (let i = 0; i < 4; i++) b.shape(cone(5), at(ID, x * (0.19 + i * 0.05), 1.99, 1, [0.01, 0.1, 0.01], 0, -x * (i * 0.25 - 0.25)), "#1a1420");
    // Claws, with the nails done.
    between(b, [x * 0.85, 1.15, 0.62], [x * 1.25, 1.2, 1.3], 0.13, blue, 14, 0.9);
    b.shape(ball(18), at(ID, x * 1.2, 1.24, 1.62, [0.22, 0.19, 0.36], x * -0.25), blue);
    for (const q of [-1, 1]) {
      const claw = new Batch();
      claw.shape(cone(12), at(ID, 0, 0, 0.27, [0.11, 0.56, 0.1], 0, 0, Math.PI / 2), blue);
      claw.shape(cone(12), at(ID, 0, 0, 0.45, [0.07, 0.24, 0.065], 0, 0, Math.PI / 2), red);
      for (let i = 0; i < 3; i++) claw.shape(ball(6), at(ID, -q * 0.07, 0, 0.12 + i * 0.1, 0.025), "#fffaf0");
      const m = s.mesh(claw);
      m.position.set(x * 1.14 + q * 0.12, 1.26, 1.85);
      g.add(m);
      s.moving.push((t) => (m.rotation.y = q * (0.12 + 0.3 * Math.max(0, Math.sin(t * 3 + x)))));
    }
  }
  b.shape(torus(0.16, 20, Math.PI), at(ID, 0, 1.22, 0.86, [0.22, 0.12, 0.2], 0, Math.PI), red);
  for (const x of [-0.55, 0.55]) between(b, [x, 0.6, -1], [x, 0.6, 1], 0.04, "#c9ced6");
  g.add(s.mesh(b));
  s.wheels(g, 0.42, [[-0.72, 0.62], [0.72, 0.62], [-0.72, -0.72], [0.72, -0.72]], "#1d1a22", "#ffc93c", 0.05);
  s.pilot(g, -0.36, 2.0, -0.3, { coat: "#c2313f", hair: "#ffc93c", pants: "#1a1420", skin: "#8a5a3c" });
  s.pilot(g, 0.36, 2.0, -0.3, { coat: "#ffc93c", hair: "#c2313f", pants: "#1a1420", rings: 6, extra: "flower" });
  s.lights(g, (l) => {
    for (let i = 0; i < 40; i++) l.add(ID, Math.cos(i * 0.157) * 1.3, 1.12, Math.sin(i * 0.157) * 0.95, i % 2 ? "#ffc93c" : "#58c8ff", 0.17, -100);
  });
  s.sock(g, 0, 1.75, 0.5, "#6b3a86");
}

// ---- A very large bear with a job ----
function bear(s: Shop) {
  const g = s.part(0, 2.6);
  const [fur, light] = ["#b07a42", "#e2c08a"];
  const b = new Batch();
  const [c1, c2] = [curls(2, 13, 0.035), curls(6, 13, 0.035)];
  b.box(ID, [-0.85, 0.5, -1.25], [0.85, 0.62, 1.35], "#1f5148");
  b.shape(c1, at(ID, 0, 1.62, -0.25, [0.86, 1.05, 0.78]), fur);
  b.shape(ball(24), at(ID, 0, 1.55, 0.2, [0.55, 0.72, 0.4]), light);
  b.shape(c2, at(ID, 0, 3.0, -0.15, [0.72, 0.64, 0.64]), fur);
  b.shape(ball(22), at(ID, 0, 2.84, 0.42, [0.32, 0.25, 0.26]), light);
  b.shape(ball(16), at(ID, 0, 2.94, 0.67, [0.12, 0.09, 0.07]), "#1a1420");
  between(b, [0, 2.88, 0.68], [0, 2.73, 0.66], 0.012, "#1a1420");
  b.shape(torus(0.12, 18, Math.PI), at(ID, 0, 2.75, 0.64, [0.1, 0.07, 0.1], 0, Math.PI), "#1a1420");
  for (const x of [-1, 1]) {
    b.shape(ball(18), at(ID, x * 0.27, 3.13, 0.44, 0.095), "#120d14");
    b.shape(ball(8), at(ID, x * 0.27 - 0.03, 3.17, 0.525, 0.02), "#ffffff");
    b.shape(c1, at(ID, x * 0.56, 3.5, -0.15, [0.25, 0.25, 0.14]), fur);
    b.shape(ball(16), at(ID, x * 0.56, 3.5, -0.03, [0.16, 0.16, 0.07]), light);
    b.shape(c2, at(ID, x * 0.55, 0.92, 0.72, [0.31, 0.31, 0.62]), fur);
    b.shape(ball(20), at(ID, x * 0.55, 0.96, 1.28, [0.29, 0.33, 0.12]), light);
  }
  // Collar and tie.
  b.shape(torus(0.16, 34), at(ID, 0, 2.42, -0.08, [0.52, 0.5, 0.5], 0, 0, Math.PI / 2 - 0.12), "#fffaf0");
  b.shape(cone(4), at(ID, 0, 2.26, 0.5, [0.11, 0.16, 0.06], 0.78, Math.PI), "#c2313f");
  b.shape(cone(4), at(ID, 0, 1.86, 0.62, [0.16, 0.72, 0.05], 0.78, 0, -0.08), "#c2313f");
  g.add(s.mesh(b));
  for (const x of [-1, 1]) {
    const arm = new Batch();
    arm.shape(c1, at(ID, 0, -0.42, 0.1, [0.23, 0.56, 0.24], 0, 0, -0.15), fur);
    arm.shape(ball(14), at(ID, 0, -0.9, 0.24, [0.16, 0.14, 0.14]), light);
    if (x > 0) {
      arm.box(at(ID, 0.02, -1.42, 0.3), [-0.28, 0, -0.09], [0.28, 0.4, 0.09], "#6e3a17");
      arm.shape(torus(0.16, 14, Math.PI), at(ID, 0.02, -1.02, 0.3, [0.1, 0.1, 0.1]), "#ffc93c");
      arm.box(at(ID, 0.02, -1.42, 0.3), [-0.05, 0.22, 0.09], [0.05, 0.3, 0.11], "#ffc93c");
    }
    const m = s.mesh(arm);
    m.position.set(x * 0.82, 2.22, 0);
    m.rotation.z = x * 0.28;
    g.add(m);
    s.moving.push((t) => (x < 0 ? ((m.rotation.x = -2.5 + Math.sin(t * 3) * 0.18), (m.rotation.z = -0.35 + Math.sin(t * 3) * 0.16)) : (m.rotation.x = Math.sin(t * 1.4) * 0.1)));
  }
  s.wheels(g, 0.46, [[-0.98, 0.95], [0.98, 0.95], [-0.98, -0.95], [0.98, -0.95]], "#1d1a22", "#c2313f", 0.13);
  for (const x of [-0.4, 0.4]) s.pilot(g, x, 1.3, -1.45, { coat: "#26408f", hair: x > 0 ? "#26408f" : "#e58a4a", rings: x > 0 ? 0 : 6, pants: "#3a3040" }, 0.82);
  s.lights(g, (l) => l.line(ID, [[-0.88, 0.56, 1.38], [0.88, 0.56, 1.38], [0.88, 0.56, -1.28], [-0.88, 0.56, -1.28], [-0.88, 0.56, 1.38]], HOLIDAY, { gap: 0.2, size: 0.18 }));
  s.sock(g, -0.7, 0.62, 1.25, "#fffaf0");
}

// ---- Ours: a rowhouse that got loose ----
function rowhouse(s: Shop) {
  const g = s.part(0, 2.4);
  const [w, d, y0, y1] = [0.92, 1.05, 0.62, 3.7];
  const stone = new Batch();
  stone.box(ID, [-w, y0, -d], [w, y1, d * 0.72], "#fff6ea", 1.9);
  g.add(s.mesh(stone, s.mats.formstone));
  const b = new Batch();
  b.box(ID, [-w - 0.09, y1 - 0.05, -d], [w + 0.09, y1 + 0.1, d * 0.72 + 0.17], "#f6efe2");
  for (let i = 0; i < 9; i++) b.box(ID, [-w + 0.03 + i * 0.215, y1 - 0.17, d * 0.72], [-w + 0.13 + i * 0.215, y1 - 0.05, d * 0.72 + 0.12], "#f6efe2");
  b.box(ID, [-w - 0.03, y1 + 0.1, -d - 0.02], [w + 0.03, y1 + 0.13, d * 0.72], "#3a3040");
  b.shape(cyl(1, 4), at(ID, 0.5, y1 + 0.35, -0.6, [0.17, 0.5, 0.17], 0.78), "#8a3d34");
  b.box(ID, [-w - 0.05, 0.48, -d - 0.1], [w + 0.05, y0, d], "#7a3030");
  const z = d * 0.72;
  b.box(ID, [-0.75, y0, z], [-0.16, y0 + 1.36, z + 0.05], "#f6efe2");
  b.box(ID, [-0.68, y0, z + 0.03], [-0.23, y0 + 1.12, z + 0.08], "#7a3030");
  b.shape(ball(8), at(ID, -0.3, y0 + 0.55, z + 0.1, 0.03), "#ffc93c");
  // Marble steps, scrubbed.
  for (let i = 0; i < 3; i++) b.box(ID, [-0.8, 0.3 + i * 0.1, z], [-0.1, 0.4 + i * 0.1, z + 0.62 - i * 0.18], "#ffffff");
  const glow = new Batch();
  glow.box(ID, [-0.68, y0 + 1.16, z + 0.03], [-0.23, y0 + 1.32, z + 0.06], "#c98a30");
  for (const [x, y] of [[0.42, y0 + 0.75], [-0.45, y0 + 2.05], [0.42, y0 + 2.05]]) {
    b.box(ID, [x - 0.3, y - 0.42, z], [x + 0.3, y + 0.46, z + 0.05], "#f6efe2");
    glow.box(ID, [x - 0.23, y - 0.35, z + 0.03], [x + 0.23, y + 0.38, z + 0.06], "#a8722c");
    b.box(ID, [x - 0.23, y - 0.01, z + 0.05], [x + 0.23, y + 0.03, z + 0.08], "#f6efe2");
    b.box(ID, [x - 0.36, y - 0.47, z], [x + 0.36, y - 0.4, z + 0.14], "#f6efe2");
  }
  g.add(s.mesh(b), new THREE.Mesh(glow.geometry(), s.mats.glow));
  const uv = s.painter.sign("Formstone Labs", { bg: "#7a3030", fg: "#ffe2a8", w: 560, h: 120 });
  const sign = new Batch();
  for (const x of [-1, 1]) sign.quad(at(ID, x * (w + 0.02), 2.5, -0.15, 1, (x * Math.PI) / 2), [-0.8, -0.18, 0], [0.8, -0.18, 0], [0.8, 0.18, 0], [-0.8, 0.18, 0], "#ffffff", uv);
  g.add(new THREE.Mesh(sign.geometry(), s.signs));
  // Somebody's mother is on the roof, waving.
  const ma = new Figure(s.mats, { skin: "#f0c4a4", hair: "#f0b83e", coat: "#1fa39a", pants: "#1a1420", glasses: "#ff3f8e", rings: 7, extra: "scarf" }, 1);
  ma.group.position.set(-0.3, y1 + 0.13, 0.15);
  ma.group.scale.setScalar(0.8);
  g.add(ma.group);
  s.moving.push((t, _, dt) => ma.animate(dt, 0, Math.sin(t * 0.7) > -0.3));
  s.wheels(g, 0.4, [[-1.05, 0.72], [1.05, 0.72], [-1.05, -0.75], [1.05, -0.75]], "#1d1a22", "#ffc93c");
  for (const x of [-0.4, 0.4]) s.pilot(g, x, 1.25, -1.5, { coat: x > 0 ? "#7a3030" : "#fffaf0", hair: "#7a3030", pants: "#26408f" }, 0.82);
  s.lights(g, (l) => {
    l.line(ID, [[-w, y0, z + 0.05], [-w, y1 - 0.2, z + 0.05], [w, y1 - 0.2, z + 0.05], [w, y0, z + 0.05]], HOLIDAY, { gap: 0.17, size: 0.2 });
    for (const x of [-1, 1]) l.line(ID, [[x * (w + 0.1), y1 + 0.05, -d], [x * (w + 0.1), y1 + 0.05, z]], ["#ffd98a"], { gap: 0.17, size: 0.18 });
  });
  s.sock(g, 0.62, y0, 0.98, "#1fa39a");
}

// ---- The race ----
type Entry = {
  build: (s: Shop) => void;
  loop: number;
  /** How far round it starts, from 0 to 1. */
  start: number;
  /** Where a passenger sits, measured from the first piece. */
  seat: V3;
  /** Half its width, for keeping people out from under it. */
  wide: number;
};
const ENTRIES: Record<string, Entry> = {
  fifi: { build: fifi, loop: 0, start: 0.88, seat: [0, 2.62, -0.45], wide: 1.05 },
  croc: { build: croc, loop: 1, start: 0.84, seat: [0, 1.62, -0.75], wide: 0.95 },
  platypus: { build: platypus, loop: 0, start: 0.42, seat: [0, 0.92, -2.05], wide: 1.3 },
  crab: { build: crab, loop: 1, start: 0.3, seat: [0, 1.75, -0.75], wide: 1.5 },
  bear: { build: bear, loop: 1, start: 0.6, seat: [0, 0.72, -0.98], wide: 1.15 },
  rowhouse: { build: rowhouse, loop: 0, start: 0.63, seat: [0.42, 3.83, -0.2], wide: 1.15 },
};

const PACE = 2.3;

export type Ride = {
  id: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  lines: string[];
  said: number;
};
type Vehicle = Ride & { entry: Entry; track: Track; s: number; speed: number; roll: number; shop: Shop; root: THREE.Group; long: number; seat: THREE.Object3D };

export class Kinetics {
  readonly group = new THREE.Group();
  readonly rides: Vehicle[];
  private blob: THREE.Material;
  /** Rings once when somebody is in the way. */
  onBell = () => {};
  private rung = 0;

  constructor(
    mats: Materials,
    painter: SignPainter,
    solids: Solids,
    private heightAt: (x: number, z: number) => number,
    private reach: number,
  ) {
    const signs = painter.material();
    const tracks = LOOPS.map((l) => new Track(l, solids));
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,.7)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    this.blob = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.rides = RIDES.map(({ id, name, lines }) => {
      const entry = ENTRIES[id];
      const shop = new Shop(mats, painter, signs);
      entry.build(shop);
      const root = new THREE.Group();
      for (const p of shop.parts) {
        const shade = new THREE.Mesh(flat, this.blob);
        shade.scale.set(entry.wide * 2.7, 1, p.long + 1.3);
        shade.position.y = 0.03;
        p.group.add(shade);
        root.add(p.group);
      }
      const seat = new THREE.Object3D();
      seat.position.set(...entry.seat);
      shop.parts[0].group.add(seat);
      this.group.add(root);
      const last = shop.parts[shop.parts.length - 1];
      const track = tracks[entry.loop];
      return { entry, id, name, lines, said: 0, track, s: entry.start * track.length, speed: PACE, roll: 0, shop, root, long: last.back + last.long, seat, x: 0, z: 0, heading: 0 };
    });
    for (const v of this.rides) this.place(v);
  }

  private place(v: Vehicle) {
    for (const { group, back, long } of v.shop.parts) {
      const a = v.track.at(v.s - back + long * 0.35);
      const b = v.track.at(v.s - back - long * 0.35);
      const [ya, yb] = [this.heightAt(a.x, a.z), this.heightAt(b.x, b.z)];
      const run = Math.hypot(a.x - b.x, a.z - b.z) || 1;
      group.position.set((a.x + b.x) / 2, (ya + yb) / 2, (a.z + b.z) / 2);
      group.rotation.set(-Math.atan2(ya - yb, run), Math.atan2(a.x - b.x, a.z - b.z), 0, "YXZ");
    }
    const g = v.shop.parts[0].group;
    [v.x, v.z, v.heading] = [g.position.x, g.position.z, g.rotation.y];
  }

  /** Where a passenger sits, in the world. */
  seat(v: Vehicle) {
    v.root.updateMatrixWorld();
    return v.seat.getWorldPosition(new THREE.Vector3());
  }

  /** `you` is null while you are riding one of these, or indoors. */
  update(t: number, dt: number, you: { x: number; z: number } | null, eye: { x: number; z: number }) {
    this.rung -= dt;
    for (const v of this.rides) {
      // Don't run anybody over, and don't tailgate.
      let want = PACE;
      if (you)
        for (let d = 0.2; d < 1.6; d += 0.6) {
          const p = v.track.at(v.s + v.shop.parts[0].long / 2 + d);
          if (Math.hypot(p.x - you.x, p.z - you.z) < v.entry.wide + 0.4) {
            want = 0;
            if (this.rung < 0) this.onBell();
            this.rung = 6;
            break;
          }
        }
      for (const o of this.rides) {
        if (o === v || o.track !== v.track) continue;
        const gap = (((o.s - o.long - v.s) % v.track.length) + v.track.length) % v.track.length;
        if (gap < 9) want = Math.min(want, PACE * 0.4);
      }
      v.speed += (want - v.speed) * Math.min(1, dt * (want < v.speed ? 5 : 1.2));
      v.s = (v.s + v.speed * dt) % v.track.length;
      v.roll += v.speed * dt;
      this.place(v);
      v.root.visible = Math.hypot(v.x - eye.x, v.z - eye.z) < this.reach;
      if (v.root.visible) for (const m of v.shop.moving) m(t, v.roll, dt);
    }
  }

  /** The nearest bit of any of them, and how close it is. */
  near(x: number, z: number) {
    let best: { ride: Vehicle; d: number; dx: number; dz: number } | null = null;
    for (const v of this.rides) {
      if (Math.hypot(v.x - x, v.z - z) > 16) continue;
      for (const { group, long } of v.shop.parts)
        for (const k of long > 2 ? [-0.36, 0, 0.36] : [0]) {
          const [dx, dz] = [x - group.position.x - Math.sin(group.rotation.y) * k * long, z - group.position.z - Math.cos(group.rotation.y) * k * long];
          const d = Math.hypot(dx, dz) - v.entry.wide;
          if (!best || d < best.d) best = { ride: v, d, dx, dz };
        }
    }
    return best;
  }
  /** Pushes a walker clear. */
  resolve(p: { x: number; z: number }, r: number) {
    const n = this.near(p.x, p.z);
    if (!n || n.d > r) return;
    const l = Math.hypot(n.dx, n.dz) || 1;
    p.x += (n.dx / l) * (r - n.d);
    p.z += (n.dz / l) * (r - n.d);
  }
}
