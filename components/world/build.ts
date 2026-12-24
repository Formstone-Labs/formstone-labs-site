import * as THREE from "three";

/** Small seeded generator, so the neighborhood is the same on every visit. */
export function seeded(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)];

export type V3 = [number, number, number];
export type Color = THREE.ColorRepresentation;
type UV = [number, number, number, number];

const v = new THREE.Vector3();
const nm = new THREE.Matrix3();
const cache = new Map<Color, [number, number, number]>();
const tint = new THREE.Color();
function bytes(c: Color): [number, number, number] {
  const hit = typeof c === "string" ? cache.get(c) : undefined;
  if (hit) return hit;
  tint.set(c);
  const out: [number, number, number] = [tint.r, tint.g, tint.b].map((x) => Math.max(0, Math.min(255, Math.round(x * 255)))) as never;
  if (typeof c === "string") cache.set(c, out);
  return out;
}

/** Collects many shapes into one indexed, vertex-coloured mesh. */
export class Batch {
  private pos = new Float32Array(3 * 512);
  private nor = new Int16Array(4 * 512);
  private uv = new Float32Array(2 * 512);
  private col = new Uint8Array(4 * 512);
  private idx: number[] = [];
  count = 0;

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, c: [number, number, number]) {
    const i = this.count++;
    if (i * 3 >= this.pos.length) {
      const grow = <T extends Float32Array | Int16Array | Uint8Array>(a: T) => {
        const b = new (a.constructor as new (n: number) => T)(a.length * 2);
        b.set(a as never);
        return b;
      };
      this.pos = grow(this.pos);
      this.nor = grow(this.nor);
      this.uv = grow(this.uv);
      this.col = grow(this.col);
    }
    const { pos, nor, col } = this;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    nor[i * 4] = nx * 32767;
    nor[i * 4 + 1] = ny * 32767;
    nor[i * 4 + 2] = nz * 32767;
    this.uv[i * 2] = u;
    this.uv[i * 2 + 1] = w;
    col[i * 4] = c[0];
    col[i * 4 + 1] = c[1];
    col[i * 4 + 2] = c[2];
    col[i * 4 + 3] = 255;
    return i;
  }

  /** Four corners, counter-clockwise as seen from the front. */
  quad(m: THREE.Matrix4, a: V3, b: V3, c: V3, d: V3, color: Color, uv: UV = [0, 0, 1, 1]) {
    const e = m.elements;
    const w = (p: V3): V3 => [
      e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12],
      e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13],
      e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14],
    ];
    const [A, B, C, D] = [w(a), w(b), w(c), w(d)];
    const [ux, uy, uz] = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const [wx, wy, wz] = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    let [nx, ny, nz] = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const k = bytes(color);
    const i = this.vertex(...A, nx, ny, nz, uv[0], uv[1], k);
    this.vertex(...B, nx, ny, nz, uv[2], uv[1], k);
    this.vertex(...C, nx, ny, nz, uv[2], uv[3], k);
    this.vertex(...D, nx, ny, nz, uv[0], uv[3], k);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** An upright wall between two points, in world space. Each end has its own bottom and top. */
  wall([ax, az]: number[], [bx, bz]: number[], y: [a0: number, b0: number, b1: number, a1: number], color: Color, tile: number, u = 0) {
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
    const k = bytes(color);
    const i = this.vertex(ax, y[0], az, nx, 0, nz, u, y[0] / tile, k);
    this.vertex(bx, y[1], bz, nx, 0, nz, u + l / tile, y[1] / tile, k);
    this.vertex(bx, y[2], bz, nx, 0, nz, u + l / tile, y[2] / tile, k);
    this.vertex(ax, y[3], az, nx, 0, nz, u, y[3] / tile, k);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** Axis-aligned box in the frame `m`; `tile` is metres per texture repeat. The back is left off when it sits against a wall. */
  box(m: THREE.Matrix4, [x0, y0, z0]: V3, [x1, y1, z1]: V3, color: Color, tile = 1, back = true) {
    const [w, h, d] = [(x1 - x0) / tile, (y1 - y0) / tile, (z1 - z0) / tile];
    this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, [0, 0, w, h]);
    if (back) this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, [0, 0, w, h]);
    this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, [0, 0, d, h]);
    this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, [0, 0, d, h]);
    this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, [0, 0, w, d]);
    if (y0 > 0.05) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, [0, 0, w, d]);
  }

  shape(g: THREE.BufferGeometry, m: THREE.Matrix4, color: Color | ((p: THREE.Vector3) => Color)) {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const u = g.getAttribute("uv");
    nm.getNormalMatrix(m);
    const base = this.count;
    const fixed = typeof color === "function" ? null : bytes(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const c = fixed ?? bytes((color as (p: THREE.Vector3) => Color)(v));
      v.applyMatrix4(m);
      const { x, y, z } = v;
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.vertex(x, y, z, v.x, v.y, v.z, u ? u.getX(i) : 0, u ? u.getY(i) : 0, c);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  /** Ground or roof from a triangle list given counter-clockwise in x,z. `y` is one height, one per point, or a function. */
  floor(points: number[], index: number[], y: number | number[] | ((x: number, z: number) => number), color: Color, tile: number, scale = 0.1) {
    const base = this.count;
    const k = bytes(color);
    const height = (i: number, x: number, z: number) => (typeof y === "number" ? y : typeof y === "function" ? y(x, z) : y[i]);
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] * scale;
      const z = points[i + 1] * scale;
      let [nx, nz] = [0, 0];
      if (typeof y === "function") [nx, nz] = [(y(x - 0.6, z) - y(x + 0.6, z)) / 1.2, (y(x, z - 0.6) - y(x, z + 0.6)) / 1.2];
      const l = Math.hypot(nx, nz, 1);
      this.vertex(x, height(i / 2, x, z), z, nx / l, 1 / l, nz / l, x / tile, -z / tile, k);
    }
    for (let i = 0; i < index.length; i += 3) this.idx.push(base + index[i], base + index[i + 2], base + index[i + 1]);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    const n = this.count;
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute("color", new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}

/** Reusable primitives, so building a street does not allocate thousands of geometries. */
const shapes = new Map<string, THREE.BufferGeometry>();
const shared = (key: string, make: () => THREE.BufferGeometry) => {
  let g = shapes.get(key);
  if (!g) shapes.set(key, (g = make()));
  return g;
};
export const ball = (seg = 16) => shared(`b${seg}`, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)));
export const cyl = (top = 1, seg = 12, open = false) => shared(`c${top}${seg}${open}`, () => new THREE.CylinderGeometry(top, 1, 1, seg, 1, open));
export const cone = (seg = 12) => shared(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg));
export const torus = (tubeRadius: number, seg = 24, arc = Math.PI * 2) =>
  shared(`t${tubeRadius}${seg}${arc}`, () => new THREE.TorusGeometry(1, tubeRadius, 10, seg, arc));

/**
 * Splits triangles until they follow a surface closely. Whether an edge is cut
 * depends only on that edge, so neighbours always agree and no gaps open.
 */
export function drape(t: { p: number[]; i: number[] }, height: (x: number, z: number) => number, error = 0.035, least = 1.2) {
  const p = t.p.map((v) => v / 10);
  let idx = t.i;
  const cut = new Map<number, number>();
  const middle = (a: number, b: number) => {
    const k = a < b ? a * 2097152 + b : b * 2097152 + a;
    let m = cut.get(k);
    if (m !== undefined) return m;
    // The squares either side of an edge are laid at different times, so measure it the same way round.
    if (p[a * 2] > p[b * 2] || (p[a * 2] === p[b * 2] && p[a * 2 + 1] > p[b * 2 + 1])) [a, b] = [b, a];
    const [ax, az, bx, bz] = [p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1]];
    const l = Math.hypot(bx - ax, bz - az);
    let off = 0;
    if (l > least && l <= 40) {
      const [ya, yb] = [height(ax, az), height(bx, bz)];
      const n = Math.min(24, Math.max(2, Math.ceil(l / 1.5)));
      for (let i = 1; i < n && off <= error; i++) off = Math.max(off, Math.abs(ya + ((yb - ya) * i) / n - height(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)));
    }
    m = -1;
    if (off > error || l > 40) {
      m = p.length / 2;
      p.push((ax + bx) / 2, (az + bz) / 2);
    }
    cut.set(k, m);
    return m;
  };
  for (let pass = 0; pass < 9; pass++) {
    const next: number[] = [];
    let split = false;
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      const n = +(ab >= 0) + +(bc >= 0) + +(ca >= 0);
      if (!n) next.push(a, b, c);
      else {
        split = true;
        if (n === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
        else if (n === 1) {
          if (ab >= 0) next.push(a, ab, c, ab, b, c);
          else if (bc >= 0) next.push(a, b, bc, a, bc, c);
          else next.push(a, b, ca, ca, b, c);
        } else if (ab < 0) next.push(a, b, bc, a, bc, ca, ca, bc, c);
        else if (bc < 0) next.push(ab, b, c, ab, c, ca, a, ab, ca);
        else next.push(ab, b, bc, a, ab, bc, a, bc, c);
      }
    }
    idx = next;
    if (!split) break;
  }
  return { p, i: idx };
}

/** Local frame for a wall: x runs along it, y is up, z points out of it. */
export function frame(x: number, y: number, z: number, nx: number, nz: number) {
  return new THREE.Matrix4().set(nz, 0, nx, x, 0, 1, 0, y, -nx, 0, nz, z, 0, 0, 0, 1);
}

const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
export const at = (m: THREE.Matrix4, x: number, y: number, z: number, s: number | V3 = 1, ry = 0, rz = 0, rx = 0) =>
  m.clone().multiply(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      quat.setFromEuler(euler.set(rx, ry, rz)),
      typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    ),
  );
export const ID = new THREE.Matrix4();
