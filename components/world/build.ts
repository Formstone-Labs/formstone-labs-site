import * as THREE from "three";

/** Small seeded generator, so the neighborhood is the same on every visit. */
export function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, list: readonly T[]) =>
  list[Math.floor(r() * list.length)];

const scratch = new THREE.Vector3();
const scratchN = new THREE.Matrix3();
const scratchC = new THREE.Color();

type V3 = [number, number, number];

/** Collects many shapes into one vertex-coloured mesh, so a street costs one draw call. */
export class Batch {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];

  /** Four corners, counter-clockwise as seen from the front. */
  quad(
    m: THREE.Matrix4,
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    color: THREE.ColorRepresentation,
    uv: [number, number, number, number] = [0, 0, 1, 1],
  ) {
    const p = [a, b, c, d].map((v) => new THREE.Vector3(...v).applyMatrix4(m));
    const n = new THREE.Vector3()
      .subVectors(p[1], p[0])
      .cross(new THREE.Vector3().subVectors(p[3], p[0]))
      .normalize();
    const uvs = [
      [uv[0], uv[1]],
      [uv[2], uv[1]],
      [uv[2], uv[3]],
      [uv[0], uv[3]],
    ];
    scratchC.set(color);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(uvs[i][0], uvs[i][1]);
      this.col.push(scratchC.r, scratchC.g, scratchC.b);
    }
  }

  /** Axis-aligned box in the frame `m`. Texture coordinates follow size: `tile` metres per repeat. */
  box(
    m: THREE.Matrix4,
    [x0, y0, z0]: V3,
    [x1, y1, z1]: V3,
    color: THREE.ColorRepresentation,
    tile = 2,
  ) {
    const w = (x1 - x0) / tile;
    const h = (y1 - y0) / tile;
    const d = (z1 - z0) / tile;
    this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, [0, 0, w, h]);
    this.quad(m, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, [0, 0, w, h]);
    this.quad(m, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, [0, 0, d, h]);
    this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, [0, 0, d, h]);
    this.quad(m, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, [0, 0, w, d]);
    if (y0 > 0.05)
      this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, [0, 0, w, d]);
  }

  shape(geometry: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const u = g.getAttribute("uv");
    scratchN.getNormalMatrix(m);
    scratchC.set(color);
    for (let i = 0; i < p.count; i++) {
      scratch.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(scratch.x, scratch.y, scratch.z);
      scratch.fromBufferAttribute(n, i).applyMatrix3(scratchN).normalize();
      this.nor.push(scratch.x, scratch.y, scratch.z);
      this.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      this.col.push(scratchC.r, scratchC.g, scratchC.b);
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** Local frame for something facing the street: x runs along it, z points out at the viewer. */
export function facing(x: number, y: number, z: number, out: "n" | "s" | "e" | "w") {
  const turn = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[out];
  return new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
}

export const at = (m: THREE.Matrix4, x: number, y: number, z: number, s: number | V3 = 1, ry = 0, rz = 0) =>
  m.clone().multiply(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)),
      typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    ),
  );
