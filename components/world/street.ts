import * as THREE from "three";
import { at, ball, Batch, cone, cyl, drape, frame, ID, pick, seeded, torus } from "./build";
import { blocksDoor, CURB, groundAt, HALF_BLOCK, map, to34th, type Solids } from "./map";
import { HOLIDAY, type Bulbs, type Materials, type SignPainter } from "./materials";
import type { Kit } from "./houses";

const RAD = Math.PI / 180;
const post = (x: number, z: number, deg: number) => frame(x / 10, groundAt(x / 10, z / 10), z / 10, Math.sin(deg * RAD), Math.cos(deg * RAD));
const onLitBlock = (x: number, z: number, more = 0) => {
  const p = to34th(x, z);
  return Math.abs(p.across) < 14 && Math.abs(p.along) < HALF_BLOCK + more;
};
const nearCrossing = (x: number, z: number, d: number) => map.crossings.some((c) => Math.hypot(c[0] / 10 - x, c[1] / 10 - z) < d);

/** Points along a street, every `step` metres, with the direction of travel. */
export function* along(name: string, step: number) {
  const [x0, z0, x1, z1] = map.bounds.map((v) => v / 10);
  for (const s of map.streets) {
    if (s.n !== name) continue;
    let left = step / 2;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const [ax, az, bx, bz] = s.p.slice(i, i + 4).map((v) => v / 10);
      const l = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
      for (; left < l; left += step) {
        const [x, z] = [ax + dx * left, az + dz * left];
        if (x > x0 && x < x1 && z > z0 && z < z1) yield { x, z, dx, dz, w: s.w / 10 };
      }
      left -= l;
    }
  }
}

type Corner = { x: number; z: number; streets: { n: string; ux: number; uz: number }[] };
let corners: Corner[] | undefined;
/** Everywhere two named streets meet. */
function intersections() {
  if (corners) return corners;
  corners = [];
  const S = map.streets.filter((s) => !/Expressway/.test(s.n));
  for (let i = 0; i < S.length; i++)
    for (let j = i + 1; j < S.length; j++) {
      if (S[i].n === S[j].n) continue;
      for (let a = 0; a + 3 < S[i].p.length; a += 2)
        for (let b = 0; b + 3 < S[j].p.length; b += 2) {
          const [ax, az, bx, bz] = S[i].p.slice(a, a + 4);
          const [cx, cz, dx, dz] = S[j].p.slice(b, b + 4);
          const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
          if (Math.abs(den) < 1) continue;
          const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den;
          const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
          if (t < -0.02 || t > 1.02 || u < -0.02 || u > 1.02) continue;
          const [x, z] = [(ax + (bx - ax) * t) / 10, (az + (bz - az) * t) / 10];
          if (corners.some((q) => Math.hypot(q.x - x, q.z - z) < 12)) continue;
          const unit = (n: string, px: number, pz: number) => ({ n, ux: px / Math.hypot(px, pz), uz: pz / Math.hypot(px, pz) });
          corners.push({ x, z, streets: [unit(S[i].n, bx - ax, bz - az), unit(S[j].n, dx - cx, dz - cz)] });
        }
    }
  return corners;
}

type Laid = Record<"road" | "walk" | "alley" | "yard", number[]> & { curb: number[][]; crossings: number[][]; lines: { x: number; z: number; dx: number; dz: number }[] };
/** Sorts everything on the ground into squares, so each can be laid when somebody comes near it. */
export function groundPlan(size: number) {
  const squares = new Map<string, Laid>();
  const at = (x: number, z: number) => {
    const k = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    let q = squares.get(k);
    if (!q) squares.set(k, (q = { road: [], walk: [], alley: [], yard: [], curb: [], crossings: [], lines: [] }));
    return q;
  };
  for (const kind of ["road", "walk", "alley", "yard"] as const) {
    const { p, i } = map[kind];
    for (let t = 0; t < i.length; t += 3) {
      const [a, b, c] = [i[t] * 2, i[t + 1] * 2, i[t + 2] * 2];
      at((p[a] + p[b] + p[c]) / 30, (p[a + 1] + p[b + 1] + p[c + 1]) / 30)[kind].push(i[t], i[t + 1], i[t + 2]);
    }
  }
  for (const c of map.curb)
    for (let i = 0; i + 3 < c.length; i += 2) {
      const [ax, az, bx, bz] = c.slice(i, i + 4).map((v) => v / 10);
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 48);
      for (let k = 0; k < n; k++) {
        const piece = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n];
        at((piece[0] + piece[2]) / 2, (piece[1] + piece[3]) / 2).curb.push(piece);
      }
    }
  for (const c of map.crossings) at(c[0] / 10, c[1] / 10).crossings.push(c);
  // Double yellow lines on the busy streets. 34th belongs to people tonight.
  for (const name of ["West 36th Street", "Falls Road", "Roland Avenue", "Keswick Road", "Chestnut Avenue"])
    for (const p of along(name, 1.5)) {
      if (nearCrossing(p.x, p.z, 4) || intersections().some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 9)) continue;
      at(p.x, p.z).lines.push(p);
    }
  return squares;
}

/** One square of road, sidewalk and snow in `group`, with its curbs, paint and what the plow left in `small`. */
export function layGround(mats: Materials, plan: Laid, group: THREE.Group, small: THREE.Group, seed: number) {
  const add = (b: Batch, m: THREE.Material, order: number, to = group) => {
    if (!b.count) return;
    const mesh = new THREE.Mesh(b.geometry(), m);
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    to.add(mesh);
  };
  const road = new Batch();
  const lay = (b: Batch, kind: "road" | "walk" | "alley" | "yard", up: number, color: string, tile: number, error?: number, least?: number) => {
    // Only the corners this square uses.
    const from = map[kind].p;
    const mine = new Map<number, number>();
    const p: number[] = [];
    const i = plan[kind].map((v) => {
      let k = mine.get(v);
      if (k === undefined) {
        mine.set(v, (k = p.length / 2));
        p.push(from[v * 2], from[v * 2 + 1]);
      }
      return k;
    });
    const d = drape({ p, i }, groundAt, error, least);
    b.floor(d.p, d.i, (x, z) => groundAt(x, z) + up, color, tile, 1);
    return d;
  };
  lay(road, "road", 0, "#4b4b55", 5, 0.025, 1.8);
  add(road, mats.asphalt, -12);
  const walk = new Batch();
  lay(walk, "walk", CURB, "#98949c", 3, 0.03, 1.6);
  lay(walk, "alley", 0.01, "#65636c", 3, 0.03, 1.6);
  add(walk, mats.walk, -8);
  const snow = new Batch();
  const drift = lay(snow, "yard", CURB + 0.03, "#e9efff", 6, 0.07, 2.6);
  // Close the edge where the snow stops, or you can see under it.
  const rim = new Map<number, [number, number]>();
  const n = drift.p.length / 2;
  for (let k = 0; k < drift.i.length; k += 3)
    for (let e = 0; e < 3; e++) {
      const [a, b] = [drift.i[k + e], drift.i[k + ((e + 1) % 3)]];
      if (!rim.delete(b * n + a)) rim.set(a * n + b, [a, b]);
    }
  for (const [a, b] of rim.values()) {
    const [ax, az, bx, bz] = [drift.p[a * 2], drift.p[a * 2 + 1], drift.p[b * 2], drift.p[b * 2 + 1]];
    const [ya, yb] = [groundAt(ax, az) + CURB, groundAt(bx, bz) + CURB];
    for (const [px, pz, py, qx, qz, qy] of [[ax, az, ya, bx, bz, yb], [bx, bz, yb, ax, az, ya]])
      snow.quad(ID, [px, py - 0.14, pz], [qx, qy - 0.14, qz], [qx, qy + 0.03, qz], [px, py + 0.03, pz], "#8b8a93");
  }

  const r = seeded(seed);
  const banks = new Batch();
  const plain = new Batch();
  const curbstone = (px: number, pz: number, qx: number, qz: number) => {
    const n = Math.ceil(Math.hypot(qx - px, qz - pz) / 3);
    for (let i = 0; i < n; i++) {
      const [ax, az, bx, bz] = [px + ((qx - px) * i) / n, pz + ((qz - pz) * i) / n, px + ((qx - px) * (i + 1)) / n, pz + ((qz - pz) * (i + 1)) / n];
      const [ya, yb] = [groundAt(ax, az), groundAt(bx, bz)];
      plain.quad(ID, [ax, ya - 0.06, az], [bx, yb - 0.06, bz], [bx, yb + CURB + 0.005, bz], [ax, ya + CURB + 0.005, az], "#cfc9c6");
    }
  };
  for (const [ax, az, bx, bz] of plan.curb) {
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 0.05) continue;
    for (const [px, pz, qx, qz] of [[ax, az, bx, bz], [bx, bz, ax, az]])
      curbstone(px, pz, qx, qz);
    // What the plow left.
    const m = frame((ax + bx) / 2, 0, (az + bz) / 2, (bz - az) / l, -(bx - ax) / l);
    const steps = Math.max(1, Math.round(l / 0.8));
    let from = -1;
    const bank: { x: number; h: number; y: number }[] = [];
    const flush = () => {
      if (bank.length < 4) bank.length = 0;
      else bank[bank.length - 1].h = 0.02;
      for (let k = 0; k + 1 < bank.length; k++) {
        const [p, q] = [bank[k], bank[k + 1]];
        const sides = [[-0.52, 0], [-0.4, 0.42], [-0.2, 0.86], [0, 1], [0.2, 0.86], [0.4, 0.42], [0.52, 0]];
        for (let s = 0; s < 6; s++) {
          const [o0, k0] = sides[s];
          const [o1, k1] = sides[s + 1];
          banks.quad(m, [q.x, q.y + q.h * k0, -o0], [q.x, q.y + q.h * k1, -o1], [p.x, p.y + p.h * k1, -o1], [p.x, p.y + p.h * k0, -o0], "#f1f5ff", [q.x / 6, o0 / 6, p.x / 6, o1 / 6]);
        }
      }
      bank.length = 0;
    };
    for (let k = 0; k <= steps; k++) {
      const u = -l / 2 + (l * k) / steps;
      const [wx, wz] = [m.elements[0] * u + m.elements[12], m.elements[2] * u + m.elements[14]];
      const clear = onLitBlock(wx, wz, 8) || nearCrossing(wx, wz, 6) || (from < 0 && r() < 0.12);
      if (clear) {
        flush();
        from = 2;
      } else if (--from < 0) bank.push({ x: u, y: groundAt(wx, wz), h: bank.length ? 0.16 + r() * 0.2 : 0.03 });
    }
    flush();
  }
  /** A patch of paint that follows the road. */
  const paint = (m: THREE.Matrix4, u0: number, u1: number, l: number, color: string) => {
    const e = m.elements;
    const y = (x: number, z: number) => groundAt(e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14]) - e[13] + 0.034;
    for (const [a, b] of [[-l, 0], [0, l]]) plain.quad(m, [u0, y(u0, b), b], [u1, y(u1, b), b], [u1, y(u1, a), a], [u0, y(u0, a), a], color);
  };
  // Crosswalks.
  for (const [x, z, a, w] of plan.crossings) {
    const m = post(x, z, a);
    const half = w / 20 - 0.35;
    for (let u = -half; u < half; u += 0.95) paint(m, u, u + 0.45, 1.35, "#c9ccd8");
  }
  for (const p of plan.lines) {
    const m = frame(p.x, groundAt(p.x, p.z), p.z, p.dx, p.dz);
    for (const o of [-0.13, 0.05]) paint(m, o, o + 0.09, 0.76, "#d8a93a");
  }
  add(plain, mats.plain, -8, small);
  add(snow, mats.snow, -7);
  add(banks, mats.snow, -7, small);
}

/** Where the sidewalks are, from a picture of them: how far they stand above the lie of the land. */
export function groundHeight() {
  const [x0, z0, x1, z1] = map.bounds.map((v) => v / 10);
  const k = 2;
  const [w, h] = [Math.ceil((x1 - x0) * k), Math.ceil((z1 - z0) * k)];
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "#fff";
  const { p, i } = map.walk;
  c.beginPath();
  for (let t = 0; t < i.length; t += 3)
    for (let q = 0; q < 3; q++) c[q ? "lineTo" : "moveTo"]((p[i[t + q] * 2] / 10 - x0) * k, (p[i[t + q] * 2 + 1] / 10 - z0) * k);
  c.fill();
  const data = c.getImageData(0, 0, w, h).data;
  return (x: number, z: number) => {
    const px = Math.floor((x - x0) * k);
    const pz = Math.floor((z - z0) * k);
    return px >= 0 && pz >= 0 && px < w && pz < h && data[(pz * w + px) * 4 + 3] > 127 ? CURB : 0;
  };
}

// ---- Things that repeat, drawn as instances ----

/** A skin over cross-sections. Each section is half an outline, from the bottom up, and gets mirrored. */
function loft(sections: { x: number; half: [number, number][] }[]) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = sections[0].half.length * 2;
  for (const { x, half } of sections) {
    for (const [z, y] of half) pos.push(x, y, z);
    for (const [z, y] of [...half].reverse()) pos.push(x, y, -z);
  }
  for (let i = 0; i + 1 < sections.length; i++)
    for (let k = 0; k + 1 < n; k++) {
      const a = i * n + k;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const mixAt = (keys: number[][], x: number) => {
  for (let i = 0; i + 1 < keys.length; i++) {
    const [a, b] = [keys[i], keys[i + 1]];
    if (x <= b[0]) {
      const t = Math.max(0, (x - a[0]) / (b[0] - a[0]));
      const k = t * t * (3 - 2 * t);
      return a[1] + (b[1] - a[1]) * k;
    }
  }
  return keys[keys.length - 1][1];
};

function carShape(kind: number, plain = false) {
  const b = new Batch();
  const wagon = kind === 1;
  // Belt line and width of the body, nose at +x.
  const belt = [[-2.22, 0.66], [-2.05, 0.9], [-1.5, 0.97], [0.9, 0.95], [1.7, 0.86], [2.1, 0.74], [2.24, 0.56]];
  const plan = [[-2.22, 0.72], [-2.0, 0.86], [-1.2, 0.91], [1.2, 0.91], [1.95, 0.84], [2.24, 0.66]];
  const wheels = [-1.33, 1.36];
  const xs = Array.from({ length: plain ? 17 : 34 }, (_, i, n = plain ? 16 : 33) => -2.22 + (4.46 * i) / n);
  const body = loft(
    xs.map((x) => {
      const [y, w] = [mixAt(belt, x), mixAt(plan, x)];
      const arch = Math.max(...wheels.map((c) => Math.sqrt(Math.max(0, 0.41 ** 2 - (x - c) ** 2)) + 0.33));
      const low = Math.max(0.27, arch > 0.34 ? arch : 0);
      const mid = Math.max(low, 0.5);
      return { x, half: [[w * 0.9, low], [w * 0.99, low], [w, mid], [w * 0.99, Math.max(mid, y - 0.16)], [w * 0.95, Math.max(mid, y - 0.05)], [w * 0.8, y], [w * 0.4, y + 0.025]] };
    }),
  );
  b.shape(body, ID, "#ffffff");
  b.box(ID, [-2.05, 0.24, -0.72], [2.05, 0.42, 0.72], "#17151f");
  const roof = wagon ? [[-2.0, 0.96], [-1.86, 1.4], [-1.5, 1.5], [-0.2, 1.52], [0.35, 1.42], [1.1, 0.94]] : [[-1.75, 0.96], [-1.0, 1.4], [-0.6, 1.475], [-0.05, 1.475], [0.3, 1.39], [1.1, 0.94]];
  const [r0, r1] = [roof[0][0], 1.1];
  const cabin = Array.from({ length: plain ? 11 : 26 }, (_, i) => {
    const x = r0 + ((r1 - r0) * i) / (plain ? 10 : 25);
    let y = roof[0][1];
    for (let k = 0; k + 1 < roof.length; k++) if (x >= roof[k][0]) y = roof[k][1] + ((roof[k + 1][1] - roof[k][1]) * Math.min(1, (x - roof[k][0]) / (roof[k + 1][0] - roof[k][0])));
    const t = (y - 0.94) / 0.56;
    const w = 0.84 - 0.17 * t;
    return { x, y, half: [[0.85, 0.92], [0.84 - 0.03 * t, 0.94 + (y - 0.94) * 0.18], [w + 0.015, 0.94 + (y - 0.94) * 0.86], [w - 0.05, y - 0.015 * t], [w * 0.6, y + 0.02 * t], [0.1, y + 0.03 * t]] as [number, number][] };
  });
  b.shape(loft(cabin), ID, "#161c30");
  // Painted roof, pillars, and what has settled on top.
  const top = cabin.filter((c) => c.y > 1.385);
  const lift = (o: number, k: number) => top.map(({ x, half }) => ({ x, half: half.slice(2).map(([z, y]) => [z * k, y + o] as [number, number]) }));
  b.shape(loft(lift(0.008, 1.012)), ID, "#ffffff");
  b.shape(loft(lift(0.012, 0.93).map((q, i, l) => ({ x: q.x, half: q.half.map(([z, y], k) => [z, y + (k && i && i < l.length - 1 ? 0.085 : 0)] as [number, number]) }))), ID, "#f3f7ff");
  for (const s of [-1, 1]) {
    const pillar = (x0: number, y0: number, x1: number, y1: number, w = 0.032) => {
      const z = (y: number) => s * (0.855 - ((y - 0.94) / 0.56) * 0.17);
      const l = Math.hypot(x1 - x0, y1 - y0, z(y1) - z(y0));
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(x1, y1, z(y1)), new THREE.Vector3(x0, y0, z(y0)), new THREE.Vector3(0, 0, s)).setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z(y0) + z(y1)) / 2);
      b.box(m, [-w, -0.018, -l / 2], [w, 0.012, l / 2], "#ffffff");
    };
    pillar(1.08, 0.95, 0.3, 1.41);
    pillar(-0.28, 0.95, -0.33, 1.47);
    if (wagon) {
      pillar(-1.98, 0.97, -1.84, 1.41);
      pillar(-1.2, 0.95, -1.22, 1.5);
    } else pillar(-1.72, 0.97, -0.98, 1.41, 0.06);
    b.box(ID, [-1.9, 0.66, s * 0.905 - 0.012], [1.85, 0.69, s * 0.905 + 0.012], "#cfd3de");
    for (const x of [-0.12, -1.05]) b.box(ID, [x - 0.09, 0.79, s * 0.9 - 0.022], [x + 0.09, 0.815, s * 0.9 + 0.022], "#cfd3de");
    b.shape(ball(plain ? 5 : 10), at(ID, 0.86, 1.0, s * 0.95, [0.055, 0.06, 0.09]), "#ffffff");
    for (const x of wheels) {
      b.shape(cyl(1, plain ? 9 : 22), at(ID, x, 0.33, s * 0.79, [0.33, 0.21, 0.33], 0, 0, Math.PI / 2), "#121018");
      b.shape(cyl(0.88, plain ? 7 : 18), at(ID, x, 0.33, s * 0.9, [0.215, 0.02, 0.215], 0, 0, (s * Math.PI) / 2), "#b9c0d0");
      if (plain) continue;
      for (let k = 0; k < 5; k++) b.shape(ball(5), at(ID, x + Math.cos(k * 1.2566) * 0.13, 0.33 + Math.sin(k * 1.2566) * 0.13, s * 0.912, [0.035, 0.035, 0.006]), "#3a4056");
      b.shape(ball(8), at(ID, x, 0.33, s * 0.912, [0.05, 0.05, 0.018]), "#e8ecf6");
    }
    b.shape(ball(plain ? 6 : 12), at(ID, 2.1, 0.63, s * 0.55, [0.1, 0.075, 0.17], s * 0.28), "#fff8e6");
    b.shape(ball(plain ? 6 : 12), at(ID, -2.13, 0.74, s * 0.6, [0.08, 0.07, 0.17], s * -0.2), "#d41f35");
  }
  b.box(ID, [2.12, 0.4, -0.42], [2.245, 0.54, 0.42], "#1c1a26");
  for (let k = 0; k < 4; k++) b.box(ID, [2.13, 0.415 + k * 0.033, -0.4], [2.255, 0.424 + k * 0.033, 0.4], "#cfd3de");
  for (const s of [-1, 1]) b.box(ID, [s * 2.2 - 0.07, 0.3, -0.72], [s * 2.2 + 0.06, 0.4, 0.72], "#b4bac9");
  b.box(ID, [-2.27, 0.56, -0.2], [-2.18, 0.67, 0.2], "#f6f1e0");
  if (kind === 2) {
    // Bringing the tree home.
    b.shape(cone(12), at(ID, -0.3, 1.86, 0, [0.36, 2.5, 0.36], 0, Math.PI / 2), "#235c3b");
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const a = k * 2.4;
      const q = 0.36 * (1 - t);
      b.shape(cone(4), at(ID, 0.95 - t * 2.4, 1.86 + Math.sin(a) * q, Math.cos(a) * q, [0.045, 0.24, 0.045], 0, 1.1, 0), k % 2 ? "#2e7a4d" : "#1c5534");
    }
    for (const x of [-0.75, 0.3]) b.shape(torus(0.04, 18, Math.PI), at(ID, x, 1.5, 0, [0.42, 0.68, 0.42], Math.PI / 2), "#d8b26a");
  }
  return b.geometry();
}

function treeShape(seed: number, forks = 4) {
  const b = new Batch();
  const r = seeded(seed);
  const limb = (m: THREE.Matrix4, len: number, rad: number, depth: number) => {
    b.shape(cyl(0.66, depth > 2 ? 8 : depth > 1 ? 4 : 3, true), at(m, 0, len / 2, 0, [rad, len, rad]), "#5b4a4c");
    if (depth === 4 - forks) return;
    if (!depth) return;
    const n = depth > 2 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const tip = at(m, 0, len * (i ? 0.72 + r() * 0.26 : 0.97), 0, 1, (i / n) * 6.28 + r(), 0);
      limb(at(tip, 0, 0, 0, 1, 0, 0.38 + r() * 0.42), len * (0.62 + r() * 0.16), rad * 0.58, depth - 1);
    }
  };
  limb(ID, 2.3, 0.13, 4);
  return b.geometry();
}

function cobraLamp() {
  const b = new Batch();
  const g = new Batch();
  b.shape(cyl(0.62, 10), at(ID, 0, 3.9, 0, [0.09, 7.8, 0.09]), "#8c93a4");
  b.box(ID, [-0.16, 0, -0.16], [0.16, 0.35, 0.16], "#6d7384");
  const pts = [[0, 7.6], [0.5, 8.15], [1.2, 8.4], [1.9, 8.45]];
  for (let i = 0; i < 3; i++) {
    const [[z0, y0], [z1, y1]] = [pts[i], pts[i + 1]];
    b.shape(cyl(1, 8), at(ID, 0, (y0 + y1) / 2, (z0 + z1) / 2, [0.035, Math.hypot(z1 - z0, y1 - y0) + 0.03, 0.035], 0, 0, Math.atan2(z1 - z0, y1 - y0)), "#8c93a4");
  }
  b.shape(ball(12), at(ID, 0, 8.45, 2.15, [0.17, 0.1, 0.36]), "#a4abbc");
  g.shape(ball(12), at(ID, 0, 8.38, 2.2, [0.12, 0.09, 0.24]), "#ffdfae");
  return [b.geometry(), g.geometry()];
}
function acornLamp() {
  const b = new Batch();
  const g = new Batch();
  const iron = "#1f5148";
  b.shape(cyl(0.7, 14), at(ID, 0, 0.35, 0, [0.21, 0.7, 0.21]), iron);
  b.shape(torus(0.25, 16), at(ID, 0, 0.72, 0, 0.14, 0, 0, Math.PI / 2), iron);
  b.shape(cyl(0.72, 12), at(ID, 0, 2.2, 0, [0.075, 3, 0.075]), iron);
  for (const y of [1.2, 3.65]) b.shape(torus(0.3, 14), at(ID, 0, y, 0, 0.08, 0, 0, Math.PI / 2), "#e0ad44");
  b.shape(cyl(1.7, 14), at(ID, 0, 3.8, 0, [0.1, 0.22, 0.1]), iron);
  g.shape(ball(18), at(ID, 0, 4.16, 0, [0.21, 0.31, 0.21]), "#ffe3b4");
  b.shape(cone(14), at(ID, 0, 4.52, 0, [0.17, 0.2, 0.17]), iron);
  b.shape(ball(8), at(ID, 0, 4.66, 0, 0.045), "#e0ad44");
  // Wreath and bow.
  for (const s of [1, -1]) {
    b.shape(torus(0.24, 26), at(ID, 0, 3.05, s * 0.1, 0.19), "#1c5534");
    for (let i = 0; i < 26; i++) {
      const [a, q] = [i * 0.2417, i % 2 ? 0.225 : 0.155];
      b.shape(cone(5), at(ID, Math.cos(a) * q, 3.05 + Math.sin(a) * q, s * 0.12, [0.022, 0.085, 0.022], 0, a - (i % 2 ? 1.1 : 2.2)), i % 3 ? "#2b7a49" : "#1c5534");
    }
    for (let i = 0; i < 9; i++) b.shape(ball(10), at(ID, Math.cos(i * 0.698) * 0.19, 3.05 + Math.sin(i * 0.698) * 0.19, s * 0.15, 0.021), i % 2 ? "#e42a40" : "#f2c14c");
    for (const q of [-1, 1]) {
      b.shape(ball(12), at(ID, q * 0.066, 2.87, s * 0.165, [0.066, 0.042, 0.03], 0, q * 0.5), "#e42a40");
      b.shape(cone(6), at(ID, q * 0.045, 2.78, s * 0.155, [0.03, 0.13, 0.012], 0, q * 0.35 + Math.PI), "#e42a40");
    }
  }
  return [b.geometry(), g.geometry()];
}
function utilityPole() {
  const b = new Batch();
  b.shape(cyl(0.72, 9), at(ID, 0, 5.4, 0, [0.15, 10.8, 0.15]), "#6d5647");
  b.box(ID, [-0.06, 9.7, -1.15], [0.06, 9.84, 1.15], "#5f4a3d");
  b.box(ID, [-0.05, 8.7, -0.8], [0.05, 8.82, 0.8], "#5f4a3d");
  for (const z of WIRES) b.shape(cyl(0.6, 8), at(ID, 0, 9.93, z, [0.05, 0.18, 0.05]), "#4f7f86");
  return b.geometry();
}
const WIRES = [-1.05, -0.4, 0.4, 1.05];

export type Places = { lamps: number[][]; acorns: number[][]; poles: number[][]; cars: number[][]; trees: number[][] };

const onAvenue = (() => {
  const line = [...along("West 36th Street", 6)];
  return (x: number, z: number) => line.some((p) => Math.hypot(p.x - x, p.z - z) < 8.5);
})();
const PAINT = ["#c4303e", "#2aa198", "#eee6d6", "#31509f", "#d99a22", "#74408a", "#8fb0bc", "#3a3f52", "#d8d8e0", "#4f7a56"];

/** Stands something up at a point, leaning with the hill if it has wheels. */
export function parked(x: number, z: number, turn: number, scale = 1) {
  const d = 1.2;
  const up = new THREE.Vector3((groundAt(x - d, z) - groundAt(x + d, z)) / (2 * d), 1, (groundAt(x, z - d) - groundAt(x, z + d)) / (2 * d)).normalize();
  const nose = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
  const side = new THREE.Vector3().crossVectors(nose, up).normalize();
  nose.crossVectors(up, side);
  return new THREE.Matrix4().makeBasis(nose, up, side).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, groundAt(x, z), z);
}

/** Hands out copies of each thing for one stretch of street. */
export class Furniture {
  private cars = [carShape(0), carShape(1), carShape(2)];
  private farCars = [carShape(0, true), carShape(1, true), carShape(2, true)];
  private trees = [treeShape(3), treeShape(8), treeShape(21)];
  /** The same trees without their twigs, for down the street. */
  private far = [treeShape(3, 3), treeShape(8, 3), treeShape(21, 3)];
  private lamp = cobraLamp();
  private acorn = acornLamp();
  private pole = utilityPole();
  constructor(
    private mats: Materials,
    private solids: Solids,
  ) {
    for (const [x, z] of map.lamps) if (!onLitBlock(x / 10, z / 10)) solids.post(x / 10, z / 10, 0.2);
    for (const [x, z] of map.poles) if (!onLitBlock(x / 10, z / 10)) solids.post(x / 10, z / 10, 0.22);
    for (const [x, z] of map.trees) solids.post(x / 10, z / 10, 0.25);
    for (const [x, z, a] of map.cars) {
      const [s, c] = [Math.sin(a * RAD), Math.cos(a * RAD)];
      for (const u of [-1.45, 0, 1.45]) solids.post(x / 10 + s * u, z / 10 + c * u, 0.98);
    }
  }

  place(group: THREE.Group, bulbs: Bulbs, inside: (x: number, z: number) => boolean) {
    const here = (l: number[][]) => l.filter((p) => inside(p[0] / 10, p[1] / 10) && !onLitBlock(p[0] / 10, p[1] / 10));
    const put = (g: THREE.BufferGeometry, m: THREE.Material, list: number[][], turn = 0, colors?: (i: number) => string, scale?: (i: number) => number, lean = false, name = "") => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(g, m, list.length);
      const c = new THREE.Color();
      list.forEach(([x, z, a = 0], i) => {
        mesh.setMatrixAt(i, lean ? parked(x / 10, z / 10, a * RAD + turn) : at(ID, x / 10, groundAt(x / 10, z / 10), z / 10, scale?.(i) ?? 1, a * RAD + turn));
        if (colors) mesh.setColorAt(i, c.set(colors(i)));
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = name;
      group.add(mesh);
    };
    const { plain, glow, car } = this.mats;
    const cars = here(map.cars);
    for (const [shapes, name] of [[this.cars, "near"], [this.farCars, "far"]] as const) shapes.forEach((g, k) => {
      const mine = cars.filter((c) => Math.abs(c[0] * 3 + c[1]) % 23 === [1, 2, 3][k] || (k < 2 && Math.abs(c[0] * 3 + c[1]) % 23 > 3 && Math.abs(c[0]) % 2 === k));
      put(g, car, mine, -Math.PI / 2, (i) => PAINT[Math.abs(mine[i][0] * 7 + mine[i][1]) % PAINT.length], undefined, true, name);
    });
    const lamps = here(map.lamps);
    const fancy = lamps.filter((l) => onAvenue(l[0] / 10, l[1] / 10));
    const cobra = lamps.filter((l) => !fancy.includes(l));
    put(this.lamp[0], plain, cobra);
    put(this.lamp[1], glow, cobra);
    put(this.acorn[0], plain, fancy);
    put(this.acorn[1], glow, fancy);
    for (const [x, z, a] of cobra) bulbs.add(post(x, z, a), 0, 8.32, 2.2, "#ffb765", 1.5, -100);
    for (const [x, z, a] of fancy) bulbs.add(post(x, z, a), 0, 4.16, 0, "#ffbf70", 1.5, -100);
    put(this.pole, plain, here(map.poles), -Math.PI / 2);
    // Real trees, each as tall and as wide as the survey found it.
    const trees = map.trees.filter((p) => inside(p[0] / 10, p[1] / 10));
    for (const [shapes, name] of [[this.trees, "near"], [this.far, "far"]] as const) shapes.forEach((g, k) => {
      const mine = trees.filter(([x, z]) => Math.abs(x * 7 + z * 3) % 3 === k);
      if (!mine.length) return;
      const mesh = new THREE.InstancedMesh(g, this.mats.bark, mine.length);
      mine.forEach(([x, z, tall, wide], i) => {
        const [h, w] = [tall / 10 / TREE.h, Math.min(1.5 * (tall / 10 / TREE.h), Math.max(0.55 * (tall / 10 / TREE.h), wide / 10 / TREE.r))];
        mesh.setMatrixAt(i, at(ID, x / 10, groundAt(x / 10, z / 10) - 0.05, z / 10, [w, h, w], x + z));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = name;
      group.add(mesh);
    });
    // The ones along a sidewalk get their trunk and a cloud of branches wrapped.
    const r = seeded(trees.length + (trees[0]?.[0] ?? 0));
    for (const [x, z, tall, wide] of trees) {
      if (tall > 90 || !onSidewalk(x / 10, z / 10)) continue;
      const c = onAvenue(x / 10, z / 10) ? pick(r, [["#ffd08a"], ["#ffd08a"], HOLIDAY, ["#ff5aa6", "#ffd08a"]]) : ["#ffd08a"];
      const m = at(ID, x / 10, groundAt(x / 10, z / 10), z / 10);
      const [h, w] = [tall / 10, Math.min(wide / 10, 2.4)];
      for (let i = 0; i < 26; i++) bulbs.add(m, Math.cos(i * 0.9) * 0.13, 0.4 + i * 0.062, Math.sin(i * 0.9) * 0.13, c[i % c.length], 0.24, -100);
      for (let i = 0; i < 90; i++) {
        const [a, t] = [r() * 6.28, r()];
        const q = (0.25 + Math.sin(t * 2.6) * w * 0.8) * Math.sqrt(r());
        bulbs.add(m, Math.cos(a) * q, h * (0.4 + t * 0.58), Math.sin(a) * q, c[i % c.length], 0.26, -100);
      }
    }
  }
}
/** Size of the tree that treeShape draws. */
const TREE = { h: 6.4, r: 2.3 };
const onSidewalk = (x: number, z: number) => [...PAVED].some((n) => STREETS[n].some((p) => Math.hypot(p.x - x, p.z - z) < p.w / 2 + 3.6));
const PAVED = ["West 36th Street", "Roland Avenue", "Keswick Road", "Chestnut Avenue", "Hickory Avenue", "Falls Road", "West 37th Street"];
const STREETS = Object.fromEntries(PAVED.map((n) => [n, [...along(n, 4)]]));

/** Telephone wires, sagging from pole to pole. */
export function wires(fogged: (p: THREE.LineBasicMaterialParameters) => THREE.LineBasicMaterial) {
  const pts: number[] = [];
  const list = map.poles.filter((p) => !onLitBlock(p[0] / 10, p[1] / 10));
  list.forEach(([x, z, a], i) => {
    let best = -1;
    let bd = 46;
    list.forEach((q, j) => {
      const [dx, dz] = [(q[0] - x) / 10, (q[1] - z) / 10];
      const d = Math.hypot(dx, dz);
      // Only onward along the same side of the same street.
      if (j === i || d < 12 || d > bd || Math.abs(Math.sin((q[2] - a) * RAD)) > 0.2) return;
      const onward = (dx * Math.cos(a * RAD) - dz * Math.sin(a * RAD)) / d;
      if (onward < 0.96) return;
      bd = d;
      best = j;
    });
    if (best < 0) return;
    const q = list[best];
    for (const w of WIRES) {
      const end = ([px, pz, pa]: number[]) => [px / 10 + Math.sin(pa * RAD) * w, pz / 10 + Math.cos(pa * RAD) * w, groundAt(px / 10, pz / 10) + 10];
      const [ax, az, ay] = end([x, z, a]);
      const [bx, bz, by] = end(q);
      let prev: number[] | null = null;
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        const p = [ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * (0.55 + bd * 0.012), az + (bz - az) * t];
        if (prev) pts.push(...prev, ...p);
        prev = p;
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, fogged({ color: "#0b0a18" }));
}

const short = (n: string) => n.replace("West ", "W ").replace("Street", "St").replace("Avenue", "Ave").replace("Road", "Rd").replace("Drive", "Dr").replace("Terrace", "Ter");

/** A sign at every corner, with the names that are really on them. */
export function streetSigns(kit: Kit, heightAt: (x: number, z: number) => number) {
  const [x0, z0, x1, z1] = map.bounds.map((v) => v / 10);
  const uv = new Map<string, [number, number, number, number]>();
  const face = (n: string) => {
    let u = uv.get(n);
    if (!u) uv.set(n, (u = kit.painter.sign(short(n), { bg: "#13563f", fg: "#ffffff", w: 300, h: 56, font: "sans", shadow: "transparent" })));
    return u;
  };
  for (const { x, z, streets } of intersections()) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    // The nearest corner with a sidewalk on it.
    const [{ ux, uz }, { ux: vx, uz: vz }] = streets;
    let best: { d: number; x: number; z: number } | null = null;
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (let d = 2.5; d < 12; d += 0.25) {
          const [px, pz] = [x + (ux * a + vx * b) * d, z + (uz * a + vz * b) * d];
          if (!heightAt(px, pz)) continue;
          if (!best || d < best.d) best = { d, x: px + (ux * a + vx * b) * 0.45, z: pz + (uz * a + vz * b) * 0.45 };
          break;
        }
    if (!best) continue;
    const { x: px, z: pz } = best;
    const up = groundAt(px, pz);
    kit.batches.plain.shape(cyl(1, 8), at(ID, px, up + 1.65, pz, [0.032, 3.3, 0.032]), "#98a0b2");
    kit.solids.post(px, pz, 0.1);
    streets.forEach(({ n, ux: wx, uz: wz }, k) => {
      const m = frame(px, up + 2.62 + k * 0.32, pz, -wz, wx);
      kit.batches.plain.box(m, [-0.76, 0, -0.014], [0.76, 0.284, 0.014], "#13563f");
      for (const f of [m, at(m, 0, 0, 0, 1, Math.PI)]) kit.batches.signs.quad(f, [-0.75, 0.002, 0.018], [0.75, 0.002, 0.018], [0.75, 0.282, 0.018], [-0.75, 0.282, 0.018], "#c9cfdc", face(n));
    });
  }
}

/** Where the walk ends: a lit sawhorse, and a reason to turn round. */
export function barricades(kit: Kit) {
  const { plain, glow, signs } = kit.batches;
  const uv = kit.painter.sign("That’s all, hon", { bg: "#ff8a1e", fg: "#24160c", w: 420, h: 84, font: "block", shadow: "transparent" });
  for (const [x, z, a, w] of map.edges) {
    // Face back into the neighborhood.
    const m = at(post(x, z, a), 0, 0, -1.2, 1, Math.PI);
    const n = Math.max(2, Math.round(w / 10 / 2.4));
    for (let i = 0; i < n; i++) {
      const b = at(m, ((i + 0.5) / n - 0.5) * (w / 10 + 1.6), 0, 0);
      for (const s of [-1, 1]) for (const q of [-1, 1]) plain.box(at(b, s * 0.9, 0.55, q * 0.18, 1, 0, 0, q * -0.28), [-0.04, -0.56, -0.03], [0.04, 0.56, 0.03], "#f1ece0");
      for (const y of [0.55, 0.92])
        for (let k = 0; k < 8; k++) plain.box(b, [-1 + k * 0.25, y, y > 0.8 ? -0.03 : 0.1], [-0.75 + k * 0.25, y + 0.2, y > 0.8 ? 0.03 : 0.14], k % 2 ? "#ffffff" : "#ff7a1a");
      for (const s of [-0.9, 0.9]) {
        glow.shape(ball(10), at(b, s, 1.24, 0, 0.1), "#ffb23a");
        kit.bulbs.add(b, s, 1.24, 0, "#ff9a1e", 0.9, -100);
      }
      if (i === n >> 1) signs.quad(b, [-0.95, 1.4, 0.03], [0.95, 1.4, 0.03], [0.95, 1.78, 0.03], [-0.95, 1.78, 0.03], "#ffffff", uv), plain.box(b, [-0.98, 1.1, -0.02], [0.98, 1.81, 0.02], "#4a2a12");
    }
    const e = m.elements;
    const h = w / 20 + 5;
    kit.solids.wall(e[12] - e[0] * h, e[14] - e[2] * h, e[12] + e[0] * h, e[14] + e[2] * h);
  }
}

/** Lights over the Avenue, and two banners so nobody misses where they are. */
export function avenue(kit: Kit, heightAt: (x: number, z: number) => number) {
  /** How far out the sidewalk starts, on side `s` of the street. */
  const curb = (p: { x: number; z: number; dx: number; dz: number }, s: number) => {
    for (let o = 3; o < 11; o += 0.25) if (heightAt(p.x + p.dz * o * s, p.z - p.dx * o * s)) return o + 0.45;
    return 7;
  };
  let i = 0;
  for (const p of along("West 36th Street", 17)) {
    i++;
    if (nearCrossing(p.x, p.z, 5)) continue;
    const m = frame(p.x, groundAt(p.x, p.z), p.z, p.dx, p.dz);
    const pts: [number, number, number][] = [];
    const [l, r] = [-curb(p, -1), curb(p, 1)];
    if ([l, r].some((x) => blocksDoor(m.elements[0] * x + m.elements[12], m.elements[2] * x + m.elements[14]))) continue;
    for (let k = 0; k <= 16; k++) pts.push([l + ((r - l) * k) / 16, 6.6 - Math.sin((k / 16) * Math.PI) * 0.75, 0]);
    kit.bulbs.line(m, pts, i % 2 ? ["#ffd08a"] : HOLIDAY, { gap: 0.34, size: 0.3 });
    // A star or a crab in the middle.
    const star: [number, number, number][] = [];
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 5;
      const q = k % 2 ? 0.34 : 0.8;
      star.push([Math.cos(a) * q, 5.1 + Math.sin(a) * q, 0]);
    }
    kit.bulbs.line(m, star, i % 2 ? "#ff5aa6" : "#ffd98a", { gap: 0.13, size: 0.22 });
    for (const x of [l, r]) {
      kit.batches.plain.shape(cyl(1, 12), at(m, x, 3.35, 0, [0.05, 6.7, 0.05]), "#1f5148");
      kit.batches.plain.shape(ball(12), at(m, x, 6.74, 0, 0.085), "#e0ad44");
      kit.solids.post(m.elements[0] * x + m.elements[12], m.elements[2] * x + m.elements[14], 0.12);
    }
  }
  const banner = kit.painter.paint(1000, 170, (c, w, h) => {
    c.fillStyle = "#d1326f";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffe9c4";
    c.fillRect(0, 0, w, 9);
    c.fillRect(0, h - 9, w, 9);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `400 112px ${kit.painter.fonts.script}`;
    c.fillText("The Avenue, hon", w / 2, h / 2 + 6);
  });
  for (const x of [-106, -330, -505]) {
    let best = { x: 0, z: 0, dx: 1, dz: 0, w: 6 };
    for (const p of along("West 36th Street", 1)) if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
    const m = frame(best.x, groundAt(best.x, best.z), best.z, best.dx, best.dz);
    kit.batches.plain.box(m, [-4.55, 7, -0.03], [4.55, 8.6, 0.03], "#8a1f48");
    for (const f of [at(m, 0, 0, 0.04), at(m, 0, 0, -0.04, 1, Math.PI)]) {
      kit.batches.signs.quad(f, [-4.5, 7.03, 0], [4.5, 7.03, 0], [4.5, 8.56, 0], [-4.5, 8.56, 0], "#ffffff", banner);
      kit.bulbs.line(f, [[-4.6, 6.95, 0.04], [4.6, 6.95, 0.04], [4.6, 8.66, 0.04], [-4.6, 8.66, 0.04], [-4.6, 6.95, 0.04]], "#ffd98a", { gap: 0.24, size: 0.24 });
    }
    for (const s of [-1, 1]) {
      const x = s * curb(best, s);
      kit.batches.plain.shape(cyl(1, 14), at(m, x, 4.35, 0, [0.07, 8.7, 0.07]), "#1f5148");
      kit.batches.plain.shape(ball(14), at(m, x, 8.75, 0, 0.13), "#e0ad44");
      for (const y of [7.1, 8.5]) kit.batches.plain.box(m, [Math.min(s * 4.5, x), y - 0.012, -0.012], [Math.max(s * 4.5, x), y + 0.012, 0.012], "#2a2a34");
    }
  }
}

/** Tall painted walls at the corners of the Avenue. */
export function murals(kit: Kit, painter: SignPainter) {
  const { script, deco, block } = painter.fonts;
  const rays = (c: CanvasRenderingContext2D, w: number, h: number, a: string, b: string, n = 28) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 ? a : b;
      c.beginPath();
      c.moveTo(w / 2, h * 0.98);
      c.arc(w / 2, h * 0.98, w, Math.PI + (i / n) * Math.PI, Math.PI + ((i + 1) / n) * Math.PI + 0.01);
      c.fill();
    }
  };
  const fit = (c: CanvasRenderingContext2D, text: string, font: string, size: number, x: number, y: number, max: number) => {
    do c.font = `400 ${size}px ${font}`;
    while (c.measureText(text).width > max && (size -= 2) > 10);
    c.fillText(text, x, y);
  };
  const wall = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
    painter.paint(720, 420, (c) => {
      c.scale(0.75, 0.75);
      draw(c, 960, 560);
    });
  const welcome = wall((c, w, h) => {
    rays(c, w, h, "#17a097", "#138a83");
    c.textAlign = "center";
    c.fillStyle = "#fff4dc";
    fit(c, "Welcome to", script, 110, w / 2, 130, w - 80);
    c.fillStyle = "#0b5a57";
    fit(c, "Hampden", script, 250, w / 2 + 8, 338, w - 90);
    c.fillStyle = "#ffd75e";
    fit(c, "Hampden", script, 250, w / 2, 330, w - 90);
    c.fillStyle = "#ff9ac8";
    fit(c, "hon", script, 190, w / 2, 505, w - 80);
  });
  const hair = wall((c, w, h) => {
    rays(c, w, h, "#ff86bb", "#ff74b0");
    // One very tall hairdo.
    const x = w * 0.24;
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? "#f2b93c" : "#e3a326";
      c.beginPath();
      c.ellipse(x, 330 - i * 34, 92 - i * i * 0.75 + (i ? 0 : 6), 27, -0.08, 0, 7);
      c.fill();
    }
    c.fillStyle = "#f3c6a5";
    c.beginPath();
    c.ellipse(x, 418, 74, 92, 0, 0, 7);
    c.fill();
    c.fillStyle = "#e3a326";
    c.beginPath();
    c.ellipse(x, 350, 90, 40, 0, 0, 7);
    c.fill();
    c.strokeStyle = "#138a83";
    c.lineWidth = 9;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + s * 32, 415, 25, 17, s * -0.18, 0, 7);
      c.moveTo(x + s * 54, 405);
      c.lineTo(x + s * 76, 388);
      c.stroke();
      c.fillStyle = "#2b1420";
      c.beginPath();
      c.arc(x + s * 32, 415, 6, 0, 7);
      c.fill();
    }
    c.fillStyle = "#d3203f";
    c.beginPath();
    c.ellipse(x, 468, 24, 10, 0, 0, 7);
    c.fill();
    c.fillStyle = "#7a1f4c";
    c.fillRect(x - 110, 520, 220, 60);
    c.fillStyle = "#fff4dc";
    c.textAlign = "center";
    fit(c, "The higher", deco, 104, w * 0.68, 180, w * 0.56);
    fit(c, "the hair", deco, 104, w * 0.68, 290, w * 0.56);
    c.fillStyle = "#7a1f4c";
    fit(c, "the closer to heaven", script, 80, w * 0.68, 420, w * 0.56);
  });
  const crab = wall((c, w, h) => {
    rays(c, w, h, "#f6b62c", "#f0a81a");
    c.fillStyle = "#d32f35";
    c.strokeStyle = "#d32f35";
    c.lineCap = "round";
    for (const s of [-1, 1]) {
      c.lineWidth = 17;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(w / 2 + s * 120, 300 + i * 22);
        c.quadraticCurveTo(w / 2 + s * 270, 240 + i * 44, w / 2 + s * 300, 350 + i * 40);
        c.stroke();
      }
      c.lineWidth = 27;
      c.beginPath();
      c.moveTo(w / 2 + s * 130, 260);
      c.quadraticCurveTo(w / 2 + s * 290, 230, w / 2 + s * 280, 130);
      c.stroke();
      c.beginPath();
      c.ellipse(w / 2 + s * 280, 96, 62, 42, s * -0.6, 0, 7);
      c.fill();
      c.fillStyle = "#f6b62c";
      c.beginPath();
      c.moveTo(w / 2 + s * 274, 104);
      c.lineTo(w / 2 + s * 236, 34);
      c.lineTo(w / 2 + s * 296, 30);
      c.fill();
      c.fillStyle = "#d32f35";
    }
    c.beginPath();
    c.ellipse(w / 2, 300, 190, 104, 0, 0, 7);
    c.fill();
    c.fillStyle = "#fff";
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(w / 2 + s * 44, 226, 19, 0, 7);
      c.fill();
    }
    c.fillStyle = "#24160c";
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(w / 2 + s * 44, 228, 9, 0, 7);
      c.fill();
    }
    c.fillStyle = "#fff4dc";
    c.textAlign = "center";
    fit(c, "HOW BOUT DEM", block, 60, w / 2, 316, 330);
    fit(c, "LIGHTS, HON", block, 60, w / 2, 372, 300);
  });
  // Biggest exposed walls that face a street, spread out.
  const spots: { m: THREE.Matrix4; w: number; x: number; z: number; score: number }[] = [];
  for (const b of map.buildings) {
    if (b.far || b.k) continue;
    const n = b.p.length / 2;
    for (let i = 0; i < n; i++) {
      if (b.e[i] !== "3") continue;
      const j = (i + 1) % n;
      const [ax, az, bx, bz] = [b.p[i * 2], b.p[i * 2 + 1], b.p[j * 2], b.p[j * 2 + 1]].map((v) => v / 10);
      const w = Math.hypot(bx - ax, bz - az);
      if (w < 9 || b.h < 640 || (b.o && b.o[0] > 60)) continue;
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      const near = Math.min(...[...along("West 36th Street", 10)].map((p) => Math.hypot(p.x - x, p.z - z)));
      if (near < 26) spots.push({ m: frame(x, Math.max(groundAt(ax, az), groundAt(bx, bz)), z, (bz - az) / w, -(bx - ax) / w), w, x, z, score: w - near * 0.5 });
    }
  }
  const used: typeof spots = [];
  for (const s of spots.sort((a, b) => b.score - a.score)) {
    if (used.length >= 7 || used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 45)) continue;
    const uv = [welcome, hair, crab][used.length % 3];
    used.push(s);
    const w = Math.min(s.w - 0.8, 8.6);
    const h = (w * 560) / 960;
    kit.batches.signs.quad(s.m, [-w / 2, 1.1, 0.075], [w / 2, 1.1, 0.075], [w / 2, 1.1 + h, 0.075], [-w / 2, 1.1 + h, 0.075], "#b9aec4", uv);
    kit.batches.plain.box(s.m, [-w / 2 - 0.1, 1, 0], [w / 2 + 0.1, 1.2 + h, 0.065], "#f1e8d6", 1, false);
    for (const x of [-w / 3, 0, w / 3]) kit.bulbs.add(s.m, x, 1.45 + h, 0.6, "#ffd9a0", 0.6, -100);
  }
}
