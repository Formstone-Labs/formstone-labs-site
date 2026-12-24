import data from "@/lib/hampden-map.json";

/** The real Hampden, baked by scripts/bake_map.py. Metres from the middle of the 700 block of W 34th St. */
export type Shop = [name: string, kind: string, address: string];
export type Building = {
  /** Footprint, flat x,z pairs in decimetres. */
  p: number[];
  /** One digit per edge: 0 party wall, 1 exposed, 2 front, 3 also on a street. */
  e: string;
  f: number;
  k?: "church" | "shed" | "hall";
  far?: 1;
  /** Front yard depth in decimetres. */
  y?: number;
  n?: string;
  s?: Shop[];
};
export type Triangles = { p: number[]; i: number[] };
type Baked = {
  release: string;
  bounds: number[];
  streets: { n: string; w: number; p: number[] }[];
  buildings: Building[];
  lots: { north: number[]; south: number[] };
  road: Triangles;
  walk: Triangles;
  alley: Triangles;
  curb: number[][];
  lamps: number[][];
  poles: number[][];
  cars: number[][];
  trees: number[][];
  crossings: number[][];
  edges: number[][];
};
export const map = data as unknown as Baked;

const [bx0, bz0, bx1, bz1] = map.bounds.map((v) => v / 10);
export const BOUNDS = { x0: bx0 + 8, z0: bz0 + 8, x1: bx1 - 6, z1: bz1 - 8 };

/** 34th Street runs a few degrees off east-west. `along` is east, `across` is south. */
export const ALONG = { x: 0.99873, z: -0.0504 };
export const on34th = (along: number, across: number) => ({
  x: along * ALONG.x - across * ALONG.z,
  z: along * ALONG.z + across * ALONG.x,
});
export const to34th = (x: number, z: number) => ({ along: x * ALONG.x + z * ALONG.z, across: -x * ALONG.z + z * ALONG.x });
export const EAST = Math.atan2(ALONG.x, ALONG.z);
export const HALF_BLOCK = 60;
/** Sidewalks stand this far above the road. */
export const CURB = 0.13;

export type Front = { x: number; z: number; nx: number; nz: number; w: number };
export function edgeOf(b: Building, i: number): Front {
  const n = b.p.length / 2;
  const j = (i + 1) % n;
  const [x0, z0, x1, z1] = [b.p[i * 2] / 10, b.p[i * 2 + 1] / 10, b.p[j * 2] / 10, b.p[j * 2 + 1] / 10];
  const w = Math.hypot(x1 - x0, z1 - z0) || 0.01;
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, nx: (z1 - z0) / w, nz: -(x1 - x0) / w, w };
}
export const frontOf = (b: Building) => edgeOf(b, b.e.indexOf("2"));

export type Side = "north" | "south";
export const lotOf = (h: { side: Side; index: number }) => map.buildings[map.lots[h.side][h.index]];

type Segment = [number, number, number, number];
const CELL = 8;

/** Everything solid: walls and porches as segments, posts and people as circles. */
export class Solids {
  private cells = new Map<number, Segment[]>();
  readonly circles: { x: number; z: number; r: number }[] = [];
  private posts = new Map<number, { x: number; z: number; r: number }[]>();
  private key = (cx: number, cz: number) => (cx + 500) * 1000 + cz + 500;

  constructor() {
    for (const b of map.buildings) {
      const n = b.p.length / 2;
      for (let i = 0; i < n; i++) {
        if (b.e[i] === "0") continue;
        const j = (i + 1) % n;
        this.wall(b.p[i * 2] / 10, b.p[i * 2 + 1] / 10, b.p[j * 2] / 10, b.p[j * 2 + 1] / 10);
      }
    }
  }
  wall(x0: number, z0: number, x1: number, z1: number) {
    const s: Segment = [x0, z0, x1, z1];
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3) + 1;
    const seen = new Set<number>();
    for (let i = 0; i <= steps; i++) {
      const k = this.key(Math.floor((x0 + ((x1 - x0) * i) / steps) / CELL), Math.floor((z0 + ((z1 - z0) * i) / steps) / CELL));
      if (seen.has(k)) continue;
      seen.add(k);
      const list = this.cells.get(k);
      if (list) list.push(s);
      else this.cells.set(k, [s]);
    }
  }
  /** Something small that never moves. */
  post(x: number, z: number, r: number) {
    const k = this.key(Math.floor(x / CELL), Math.floor(z / CELL));
    const list = this.posts.get(k);
    if (list) list.push({ x, z, r });
    else this.posts.set(k, [{ x, z, r }]);
  }
  private *near(x: number, z: number) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = this.cells.get(this.key(cx + i, cz + j));
        if (list) yield* list;
      }
  }
  /** Pushes a circle out of anything it overlaps. */
  resolve(p: { x: number; z: number }, r: number) {
    for (let pass = 0; pass < 2; pass++) {
      for (const [x0, z0, x1, z1] of this.near(p.x, p.z)) {
        const dx = x1 - x0;
        const dz = z1 - z0;
        const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.z - z0) * dz) / (dx * dx + dz * dz || 1)));
        this.push(p, x0 + dx * t, z0 + dz * t, r);
      }
      for (const c of this.circles) this.push(p, c.x, c.z, r + c.r);
      const cx = Math.floor(p.x / CELL);
      const cz = Math.floor(p.z / CELL);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of this.posts.get(this.key(cx + i, cz + j)) ?? []) this.push(p, c.x, c.z, r + c.r);
    }
    p.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, p.x));
    p.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, p.z));
  }
  private push(p: { x: number; z: number }, x: number, z: number, r: number) {
    const ox = p.x - x;
    const oz = p.z - z;
    const d2 = ox * ox + oz * oz;
    if (d2 >= r * r || d2 < 1e-8) return;
    const d = Math.sqrt(d2);
    p.x = x + (ox / d) * r;
    p.z = z + (oz / d) * r;
  }
  /** Is there a pole or a car here? */
  occupied(x: number, z: number, r: number) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) for (const c of this.posts.get(this.key(cx + i, cz + j)) ?? []) if (Math.hypot(c.x - x, c.z - z) < r + c.r) return true;
    return false;
  }
  hits(x: number, z: number, r: number) {
    for (const [x0, z0, x1, z1] of this.near(x, z)) {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
      if ((x - x0 - dx * t) ** 2 + (z - z0 - dz * t) ** 2 < r * r) return true;
    }
    return false;
  }
}

export function insideBuilding(x: number, z: number) {
  const px = x * 10;
  const pz = z * 10;
  return map.buildings.some(({ p }) => {
    let inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > pz !== p[j + 1] > pz && px < ((p[j] - p[i]) * (pz - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    return inside;
  });
}

/** Nearest place to stand, searching outwards. */
export function openSpot(solids: Solids, x: number, z: number) {
  for (let r = 0; r < 30; r += 0.7)
    for (let a = 0; a < 6.28; a += r ? 0.7 / r : 7) {
      const qx = x + Math.cos(a) * r;
      const qz = z + Math.sin(a) * r;
      if (!solids.hits(qx, qz, 0.8) && !solids.occupied(qx, qz, 0.5) && !insideBuilding(qx, qz)) return { x: qx, z: qz };
    }
  return { x, z };
}
