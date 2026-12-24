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
    this.pos.set([x, y, z], i * 3);
    this.nor.set([nx * 32767, ny * 32767, nz * 32767, 0], i * 4);
    this.uv[i * 2] = u;
    this.uv[i * 2 + 1] = w;
    this.col.set([c[0], c[1], c[2], 255], i * 4);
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

  /** Flat ground or roof from a triangle list given counter-clockwise in x,z. */
  floor(points: number[], index: number[], y: number, color: Color, tile: number, scale = 0.1) {
    const base = this.count;
    const k = bytes(color);
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] * scale;
      const z = points[i + 1] * scale;
      this.vertex(x, y, z, 0, 1, 0, x / tile, -z / tile, k);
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
