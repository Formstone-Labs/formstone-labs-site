import * as THREE from "three";
import { at, ball, Batch, cone, cyl, frame, pick, seeded, torus } from "./build";
import { CURB, edgeOf, groundAt, map, type Building, type Front, type Solids } from "./map";
import { HOLIDAY, type Bulbs, type SignPainter, type Windows } from "./materials";
import { BIG_FLAMINGO } from "./layout";

export type Surface = "brick" | "formstone" | "siding" | "stucco" | "walk" | "snow" | "plain" | "glow" | "signs";
/** What a stretch of street is assembled from. */
export type Kit = {
  batches: Record<Surface, Batch>;
  windows: Windows;
  bulbs: Bulbs;
  painter: SignPainter;
  screens: [number, number, number, number][];
  solids: Solids;
};
export const newBatches = () =>
  Object.fromEntries((["brick", "formstone", "siding", "stucco", "walk", "snow", "plain", "glow", "signs"] as Surface[]).map((k) => [k, new Batch()])) as Record<Surface, Batch>;

const BRICK = ["#97543f", "#874a3b", "#a5674e", "#74473d", "#91604c"];
const PAINTED = ["#c9d4d8", "#d9c7a0", "#8fa9b8", "#c98f86", "#a8b894", "#e4dccd", "#6f7f94", "#d8a35e", "#b8b2c4"];
const SIDING = ["#a9c4cc", "#e0cf9c", "#c4adc4", "#aec39c", "#dcae98", "#d9d5ca", "#8fa3ba", "#f0ece2"];
const STUCCO = ["#e6dcc8", "#d8cdb8", "#cfd2cc", "#e2cbb0", "#c9b9a4", "#dfe0da"];
const STONE = ["#ffffff", "#fff3e0", "#e9ece4", "#f2e4d8"];
const DOORS = ["#138f86", "#bd2434", "#1f3a8c", "#dd9a18", "#256541", "#d1468a", "#55296a", "#1f1a24", "#7a3b22"];
const TRIM = ["#f6f0e6", "#f6f0e6", "#e6ddcd", "#35564c", "#7a3030", "#2b3350"];
const MARBLE = "#f4f1ea";
const SNOW = "#eef3ff";
const TILE = { brick: 2.4, formstone: 3.6, siding: 1.9, stucco: 3 };

export type Plan = {
  id: number;
  /** The front wall, which on most of these houses is behind a porch. */
  front?: Front;
  /** Top of the front wall, and of the ridge if the roof has one. Metres above the ground at the door, like everything here. */
  h: number;
  ridge: number;
  floors: number;
  /** Height of the first floor, and from one floor to the next. */
  base: number;
  story: number;
  surface: "brick" | "formstone" | "siding" | "stucco";
  tint: string;
  /** Formstone was sold by the front. The sides are what they always were. */
  side: Plan["surface"];
  sideTint: string;
  door: string;
  trim: string;
  flip: 1 | -1;
  /** How far the porch comes out from the wall, and how high its roof is. */
  porch: number;
  eave: number;
  bay: number;
  /** A rounded bay as tall as the house: its middle along the front, width and depth. */
  bow?: { x: number; w: number; d: number };
  dark: boolean;
  awning: string | null;
  screen: number;
};
type Look = Partial<Omit<Plan, "id" | "front" | "h">>;

const looks = new Map<number, Look>();
/** Overrides for particular houses, set before anything is built. */
export const dress = (id: number, look: Look) => looks.set(id, look);

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Where the front wall really stands: the survey found it behind the porch. */
function wallOf(b: Building, e: number): Front {
  const f = edgeOf(b, e);
  const back = (b.o?.[0] ?? 0) / 100;
  let [lo, hi, near] = [Infinity, -Infinity, Infinity];
  for (const [ring] of b.a) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, az, bx, bz] = [ring[i * 2] / 10, ring[i * 2 + 1] / 10, ring[j * 2] / 10, ring[j * 2 + 1] / 10];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      if (((bz - az) * f.nx - (bx - ax) * f.nz) / l < 0.95) continue;
      const v = -(((ax + bx) / 2 - f.x) * f.nx + ((az + bz) / 2 - f.z) * f.nz);
      if (Math.abs(v - back) > 0.45) continue;
      for (const [x, z] of [[ax, az], [bx, bz]]) {
        const u = (x - f.x) * f.nz - (z - f.z) * f.nx;
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
        near = Math.min(near, -((x - f.x) * f.nx + (z - f.z) * f.nz));
      }
    }
  }
  if (hi - lo < 2) [lo, hi] = [-f.w / 2, f.w / 2];
  // Doors and windows hang on the foremost part of it.
  const v = near < Infinity ? near : back;
  const u = (lo + hi) / 2;
  return { x: f.x + f.nz * u - f.nx * v, z: f.z - f.nx * u - f.nz * v, nx: f.nx, nz: f.nz, w: hi - lo };
}

/** From the wall out to the edge of the footprint. */
const footprintEdge = (b: Building, e: number, wall: Front) => {
  const f = edgeOf(b, e);
  return (f.x - wall.x) * f.nx + (f.z - wall.z) * f.nz;
};

const rowSize = map.buildings.reduce((n, b) => (b.r === undefined ? n : n.set(b.r, (n.get(b.r) ?? 0) + 1)), new Map<number, number>());

const plans = new Map<number, Plan>();
export function planOf(id: number): Plan {
  const hit = plans.get(id);
  if (hit) return hit;
  const b = map.buildings[id];
  const r = seeded(id * 7919 + 11);
  const e = b.e.indexOf("2");
  const front = e >= 0 ? wallOf(b, e) : undefined;
  // Neighbours in a row went up together: same brick, same cornice, doors on the same side.
  const row = seeded((b.r ?? 5000 + id) * 131 + 7);
  const [kind, brick, hand, look] = [row(), pick(row, BRICK), row(), row()];
  const alone = b.r === undefined || !!b.t;
  const on = b.m;
  let surface: Plan["surface"];
  if (on) surface = ({ brick: "brick", frame: "siding", formstone: "formstone", stucco: "stucco", stone: "formstone", concrete: "stucco" } as const)[on];
  else if (b.b && b.b !== 1) surface = r() < 0.16 ? "formstone" : "brick";
  else if (alone) surface = kind < 0.55 ? "siding" : kind < 0.7 ? "formstone" : kind < 0.85 ? "stucco" : "brick";
  else {
    // Mostly brick, with a salesman's visit here and there.
    const q = r();
    const long = (rowSize.get(b.r!) ?? 1) > 6;
    surface = kind < 0.1 && !long ? "siding" : kind < 0.18 && !long ? "stucco" : q < (look < 0.4 ? 0.42 : 0.2) ? "formstone" : q > 0.94 ? "siding" : "brick";
  }
  const painted = surface === "brick" && !on && r() < 0.24;
  const side: Plan["surface"] = b.v ? surface : surface === "siding" ? "siding" : surface === "stucco" && alone ? "stucco" : "brick";
  const tint = surface === "brick" ? (painted ? pick(r, PAINTED) : brick) : pick(r, surface === "siding" ? SIDING : surface === "stucco" ? STUCCO : STONE);
  const [, roof, past] = b.o ?? [0, 0, 0];
  const ridge = b.t ? b.t[1] / 100 : b.h / 100;
  // The eaves, at the corners of the wall as drawn.
  const h = b.t?.[0] === 1 && front ? Math.max(2.4, ridge - ((ridge - b.h / 100) * front.w) / edgeOf(b, e).w) : b.h / 100;
  const porch = !b.s && !b.k && roof && front && front.w < 14 ? footprintEdge(b, e, front) + (past ?? 0) / 100 : 0;
  const eave = porch && roof ? Math.min(roof / 100, h - (b.f > 1 ? Math.min(3, h * 0.45) : 1.6), 5) : porch ? Math.min(roof / 100, h - 1.6) : 0;
  // A gable end holds a floor above its eaves.
  const top = b.t?.[0] === 1 ? Math.max(h, ridge - 1.1) : h;
  let floors = b.f;
  let base = porch ? clamp(eave - 3.05, 0.3, 2.3) : clamp(top - 0.5 - floors * 3.05, 0.3, 1.1);
  if (b.s) base = 0.12;
  if (floors > 1) base = clamp(base, 0.3, Math.max(0.3, top - 0.5 - floors * 2.62));
  while (floors > 1 && (top - 0.5 - base) / floors < 2.3) floors--;
  let flip = (hand < 0.45 ? (id % 2 ? 1 : -1) : hand < 0.72 ? 1 : -1) as 1 | -1;
  let bow: Plan["bow"];
  if (front && b.b && b.b !== 1) {
    // The door goes on whichever side the bay leaves room.
    const [x, w, d] = b.b.map((v) => v / 100);
    if (Math.abs(x) > 0.12) flip = x > 0 ? -1 : 1;
    const wide = b.s ? Math.min(w, front.w - 0.3) : Math.min(w, front.w - 1.35);
    bow = { x: b.s ? clamp(x, -(front.w - wide) / 2, (front.w - wide) / 2) : -flip * (front.w / 2 - wide / 2 - 0.12), w: wide, d: Math.min(d, wide * 0.32) };
    if (wide < 1.5) bow = undefined;
  }
  const plan: Plan = {
    id,
    front,
    h,
    ridge,
    floors,
    base,
    story: (top - 0.5 - base) / floors,
    surface,
    tint,
    side,
    sideTint: side === surface ? tint : brick,
    door: pick(r, DOORS),
    trim: pick(r, TRIM),
    flip,
    porch,
    eave,
    bay: b.b === 1 && !b.s ? 0.6 : 0,
    bow,
    dark: !!b.q,
    awning: r() < 0.2 ? pick(r, ["#2b7a5a", "#b8323a", "#2a4a92", "#d08a1a"]) : null,
    screen: r() < 0.3 ? Math.floor(r() * 2) : -1,
    ...looks.get(id),
  };
  plans.set(id, plan);
  return plan;
}

const roofs = new Map<number[], number[]>();
function roofOf(p: number[]) {
  let t = roofs.get(p);
  if (!t) {
    const ring = Array.from({ length: p.length / 2 }, (_, i) => new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
    t = THREE.ShapeUtils.triangulateShape(ring, []).flat();
    roofs.set(p, t);
  }
  return t;
}

/** A frame on the front wall, standing at the height of the front door's ground. */
export const frameOf = (id: number) => {
  const f = planOf(id).front!;
  return frame(f.x, map.buildings[id].g / 100, f.z, f.nx, f.nz);
};
/** Height of the ground in a frame, `x` along and `o` out from it. */
export const footing = (m: THREE.Matrix4) => {
  const e = m.elements;
  return (x: number, o: number) => groundAt(e[0] * x + e[8] * o + e[12], e[2] * x + e[10] * o + e[14]) - e[13];
};

/** Upstairs windows for one bay layout, shared by both levels of detail. */
function bays(w: number) {
  const n = Math.max(1, Math.round(w / 2.15));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * (w - 0.5));
}
const paneWidth = (w: number, n: number) => Math.min(0.95, (w / n) * 0.5);
/** Sill and height of the front windows on floor `k`. */
function sash(p: Plan, k: number): [number, number] {
  let y = p.base + k * p.story + 0.68;
  if (k === 1 && p.porch) y = Math.max(y, p.eave + 0.42);
  const top = Math.min(p.base + (k + 1) * p.story - 0.32, y + (k ? 1.6 : 1.75));
  return [y, Math.max(0.7, top - y)];
}
/** Where the front door and the parlor window go. */
const parlor = (p: Plan) => {
  const w = p.front!.w;
  const half = w / 2;
  if (p.bow) return { dx: p.flip * (half - 0.68), px: p.bow.x, pw: Math.min(1.1, p.bow.w * 0.36) };
  return { dx: p.flip * (half - Math.min(1.05, w * 0.26)), px: -p.flip * (half - w * 0.33), pw: Math.min(1.5, w * 0.36) };
};

/** A frame on the skin of a rounded bay, `t` from -1 at one end to 1 at the other. */
function onBow(m: THREE.Matrix4, { x, w, d }: NonNullable<Plan["bow"]>, t: number, out = 0) {
  const r = (w * w / 4 + d * d) / (2 * d);
  const a = Math.asin(Math.min(1, w / 2 / r)) * t;
  return at(m, x + Math.sin(a) * (r + out), 0, Math.cos(a) * (r + out) - (r - d), 1, a);
}
/** Every window on floor `k` of a house front, each in its own frame with its middle at x = 0. */
function openings(p: Plan, m: THREE.Matrix4, k: number): { m: THREE.Matrix4; w: number; main?: boolean }[] {
  const w = p.front!.w;
  const { dx, px, pw } = parlor(p);
  const xs = bays(w);
  if (p.bow) {
    const list: { m: THREE.Matrix4; w: number; main?: boolean }[] = [-0.6, 0, 0.6].map((t) => ({ m: onBow(m, p.bow!, t), w: p.bow!.w * (t ? 0.2 : 0.3), main: !t }));
    if (k) list.push({ m: at(m, dx, 0, 0), w: 0.72 });
    return list;
  }
  const bay = p.bay && (k || !p.porch);
  const list: { m: THREE.Matrix4; w: number; main?: boolean }[] = [];
  if (!k || bay) list.push({ m: at(m, px, 0, bay ? p.bay - 0.01 : 0), w: k ? pw - 0.12 : pw, main: true });
  for (const x of xs) {
    // Wide fronts have a row of windows downstairs too.
    if (!k && (w < 8 || Math.abs(x - dx) < 1.25 || Math.abs(x - px) < 1.6)) continue;
    if (!bay || x * px < 0) list.push({ m: at(m, x, 0, 0), w: paneWidth(w, xs.length) });
  }
  return list;
}
/** The wall of a rounded bay, with the cornice bent around it. */
function bowWall(kit: Kit, m: THREE.Matrix4, p: Plan, foot: number, top: number) {
  const n = 10;
  const tile = TILE[p.surface];
  const step = p.bow!.w / n / tile;
  const point = (i: number, out = 0): [number, number] => {
    const { x, w, d } = p.bow!;
    const r = (w * w / 4 + d * d) / (2 * d);
    const a = Math.asin(Math.min(1, w / 2 / r)) * ((i / n) * 2 - 1);
    return [x + Math.sin(a) * (r + out), Math.max(0, Math.cos(a) * (r + out) - (r - d))];
  };
  const { plain, snow } = kit.batches;
  for (let i = 0; i < n; i++) {
    const strip = (batch: Batch, out: number, y0: number, y1: number, color: string, uv?: [number, number, number, number]) => {
      const [[ax, az], [bx, bz]] = [point(i, out), point(i + 1, out)];
      batch.quad(m, [ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], color, uv);
    };
    strip(kit.batches[p.surface], 0, foot, top, p.tint, [i * step, foot / tile, (i + 1) * step, top / tile]);
    strip(plain, 0.16, top - 0.62, top - 0.46, p.trim);
    strip(plain, 0.3, top - 0.46, top + 0.02, p.trim);
    strip(snow, 0.34, top + 0.02, top + 0.1, SNOW);
    for (const [o0, o1, y, batch, color] of [[0.02, 0.3, top - 0.46, plain, "#8a8590"], [0.02, 0.16, top - 0.62, plain, "#8a8590"]] as const) {
      const [a, b, c, d] = [point(i, o0), point(i + 1, o0), point(i + 1, o1), point(i, o1)];
      batch.quad(m, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]], color);
    }
    const [a, b] = [point(i, 0.34), point(i + 1, 0.34)];
    snow.quad(m, [a[0], top + 0.1, a[1]], [b[0], top + 0.1, b[1]], [b[0], top + 0.1, -0.1], [a[0], top + 0.1, -0.1], SNOW);
  }
}

/** Walls, roof, windows, doors: everything that has to be there from far off. */
export function shell(kit: Kit, id: number) {
  const b = map.buildings[id];
  const p = planOf(id);
  const r = seeded(id * 31 + 5);
  const lit = (chance = 0.62) => (p.dark ? 0 : r() < chance ? 1 : 0) as 0 | 1;
  const g = b.g / 100;
  const f = p.front;
  let u = 0;
  for (const [ring, tops, feet] of b.a) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      if (feet[i] === -2) continue;
      const j = (i + 1) % n;
      const [ax, az, bx, bz] = [ring[i * 2] / 10, ring[i * 2 + 1] / 10, ring[j * 2] / 10, ring[j * 2 + 1] / 10];
      const w = Math.hypot(bx - ax, bz - az);
      if (w < 0.05) continue;
      const [nx, nz] = [(bz - az) / w, -(bx - ax) / w];
      const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
      const facade = !!f && nx * f.nx + nz * f.nz > 0.95 && Math.abs((mx - f.x) * f.nx + (mz - f.z) * f.nz) < 0.45;
      const [skin, tint] = facade ? [p.surface, p.tint] : [p.side, p.sideTint];
      const [ta, tb] = [g + tops[i] / 100, g + tops[j] / 100];
      const [ga, gb] = [groundAt(ax, az), groundAt(bx, bz)];
      const low = feet[i] === -1 ? 0 : g + feet[i] / 100;
      const [la, lb] = feet[i] === -1 ? [Math.min(ta, ga - 0.5), Math.min(tb, gb - 0.5)] : [Math.min(ta, low), Math.min(tb, low)];
      // Seen from outside a wall runs from b to a.
      kit.batches[skin].wall([bx, bz], [ax, az], [lb, la, ta, tb], tint, TILE[skin], u);
      u += 3.7;
      if (!facade && f && !b.k && nx * f.nx + nz * f.nz > 0.95 && w > 2.2 && feet[i] >= 0 && Math.min(ta, tb) - low > 2.3) {
        // Floors set back over a shop or a porch still look at the street.
        const up = frame(mx, low, mz, nx, nz);
        const n = Math.max(1, Math.round(w / 2.4));
        for (let y = 0.75; y + 1.9 < Math.min(ta, tb) - low; y += 3)
          for (let k = 0; k < n; k++) {
            const x = ((k + 0.5) / n - 0.5) * (w - 0.6);
            kit.windows.add(up, x, y, 0.05, 1, 1.55, lit(0.4), Math.floor(r() * 900) + r(), p.trim);
            kit.batches.plain.box(up, [x - 0.66, y + 1.63, 0], [x + 0.66, y + 1.8, 0.13], p.trim, 1, false);
            kit.batches.plain.box(up, [x - 0.64, y - 0.2, 0], [x + 0.64, y - 0.08, 0.16], p.trim, 1, false);
          }
        kit.batches.plain.box(up, [-w / 2, Math.min(ta, tb) - low - 0.4, 0], [w / 2, Math.min(ta, tb) - low, 0.28], p.trim, 1, false);
        continue;
      }
      if (facade || feet[i] !== -1 || b.k === "shed" || w < 2.2 || (b.v && f && nx * f.nx + nz * f.nz > 0.95)) continue;
      const ground = Math.max(ga, gb);
      const tall = Math.min(ta, tb) - ground;
      const m = frame(mx, ground, mz, nx, nz);
      if (b.k === "church") {
        const high = clamp(tall - 3.4, 1.4, 5.5);
        for (let x = -w / 2 + 1.8; x < w / 2 - 1; x += 3.4) kit.windows.add(m, x, 1.6, 0.03, 0.95, high, 3, id + x, "#e6ddcd");
        continue;
      }
      const hall = b.k === "hall";
      const step = hall ? 3.3 : p.story;
      const count = Math.floor(w / (hall ? 3 : 3.3));
      for (let q = 0; q < 6; q++) {
        const y = (hall ? 1.2 : Math.max(0.9, p.base - (ground - g) + 0.72)) + q * step;
        const high = hall ? 1.5 : 1.4;
        if (y + high > tall - 0.35) break;
        for (let k = 0; k < count; k++) {
          if (r() < 0.22) continue;
          kit.windows.add(m, ((k + 0.5) / count - 0.5) * w, y, 0.02, hall ? 1.5 : 0.82, high, lit(0.42), Math.floor(r() * 900) + r(), p.trim);
        }
      }
    }
    kit.batches.snow.floor(ring, roofOf(ring), tops.map((t) => g + t / 100 + 0.015), SNOW, 6);
  }
  if (b.far || b.k === "shed" || !f) return;

  const m = frameOf(id);
  if (b.v === "portico") return portico(kit, m, p, b);
  if (b.k === "church") return churchFront(kit, m, p, b);
  if (b.v === "castle") return castle(kit, m, p, b, lit);
  if (b.v === "bank") return bank(kit, m, p, b);
  if (b.k === "hall") return hallFront(kit, m, p, b, lit);
  const y0 = footing(m);
  if (b.s) return shopFront(kit, m, p, b, r, lit, y0);

  const { plain, snow, brick } = kit.batches;
  const w = f.w;
  const half = w / 2;
  const { base, porch: out, eave } = p;
  const { dx, px, pw } = parlor(p);
  // Door, transom and the marble steps every Baltimorean is supposed to scrub.
  plain.box(m, [dx - 0.6, base, 0], [dx + 0.6, base + 2.62, 0.09], p.trim, 1, false);
  plain.box(m, [dx - 0.46, base, 0.02], [dx + 0.46, base + 2.08, 0.13], p.door, 1, false);
  kit.windows.add(m, dx, base + 2.2, 0.12, 0.84, 0.3, p.dark ? 0 : 3, id, p.trim);
  const end = stoop(kit, m, dx, base, out, y0);
  const yard = (b.y ?? 0) / 10 + (b.o?.[0] ?? 0) / 100;
  // A path down to the sidewalk, in steps where the yard is steep.
  for (let o = end; o < yard - 0.05; o += 0.42) {
    const t = Math.min(o + 0.42, yard);
    const y = Math.max(y0(dx, o), y0(dx, t)) + 0.15;
    kit.batches.walk.box(m, [dx - 0.55, Math.min(y0(dx, o), y0(dx, t)) - 0.2, o], [dx + 0.55, y, t], "#c4bfc9", 3, false);
  }
  if (out) {
    const low = Math.min(y0(-half, out), y0(half, out), y0(0, 0.2)) - 0.3;
    brick.box(m, [-half + 0.02, low, 0], [half - 0.02, base - 0.13, out - 0.06], p.side === "brick" ? p.sideTint : "#8f4034", 2.4, false);
    plain.box(m, [-half, base - 0.13, 0], [half, base, out + 0.05], "#8d8890", 1, false);
    // Posts, a beam, and a roof that runs down from the wall.
    const top = eave - 0.28;
    const posts = w > 6.5 ? [-1, 0, 1] : [-1, 1];
    for (const s of posts) plain.box(m, [s * (half - 0.2) - 0.09, base, out - 0.3], [s * (half - 0.2) + 0.09, top, out - 0.12], p.trim);
    plain.box(m, [-half + 0.02, top - 0.02, out - 0.32], [half - 0.02, top + 0.2, out + 0.02], p.trim);
    plain.quad(m, [-half, top + 0.02, 0], [half, top + 0.02, 0], [half, top + 0.02, out], [-half, top + 0.02, out], "#a7a2ae");
    const [hi, lo] = [Math.min(eave + 0.24, p.base + p.story + 0.75), eave - 0.1];
    plain.box(m, [-half - 0.02, top + 0.02, out - 0.05], [half + 0.02, lo + 0.02, out + 0.2], p.trim);
    snow.quad(m, [-half - 0.03, lo + 0.06, out + 0.22], [half + 0.03, lo + 0.06, out + 0.22], [half + 0.03, hi + 0.06, 0], [-half - 0.03, hi + 0.06, 0], SNOW, [0, 0, w / 3, out / 3]);
    snow.quad(m, [-half - 0.03, lo - 0.03, out + 0.22], [half + 0.03, lo - 0.03, out + 0.22], [half + 0.03, lo + 0.06, out + 0.22], [-half - 0.03, lo + 0.06, out + 0.22], SNOW, [0, 0, w / 3, 0.05]);
    for (const s of [-1, 1]) {
      const x = s * (half + 0.02);
      const gable: [number, number, number][] = [[x, top, 0], [x, top, out + 0.18], [x, lo + 0.04, out + 0.2], [x, hi + 0.04, 0]];
      if (s < 0) plain.quad(m, gable[0], gable[1], gable[2], gable[3], p.trim);
      else plain.quad(m, gable[1], gable[0], gable[3], gable[2], p.trim);
    }
    const e = m.elements;
    const pt = (x: number, o: number) => [e[0] * x + e[8] * o + e[12], e[2] * x + e[10] * o + e[14]] as const;
    kit.solids.wall(...pt(-half, out), ...pt(half, out));
  }
  const xs = bays(w);
  if (p.bay) {
    // Canted bay. Under a porch it only starts upstairs.
    const d = p.bay;
    const wall = kit.batches[p.surface];
    const tile = TILE[p.surface];
    const c = 0.4;
    const [x0, x1] = [px - pw / 2 - 0.42, px + pw / 2 + 0.42];
    const [foot, top] = [out ? eave + 0.2 : y0(px, d) - 0.3, p.h - 0.62];
    const uw = (x1 - x0 - 2 * c) / tile;
    const uh = (top - foot) / tile;
    wall.quad(m, [x0 + c, foot, d], [x1 - c, foot, d], [x1 - c, top, d], [x0 + c, top, d], p.tint, [0, 0, uw, uh]);
    wall.quad(m, [x0, foot, 0], [x0 + c, foot, d], [x0 + c, top, d], [x0, top, 0], p.tint, [0, 0, 0.72 / tile, uh]);
    wall.quad(m, [x1 - c, foot, d], [x1, foot, 0], [x1, top, 0], [x1 - c, top, d], p.tint, [0, 0, 0.72 / tile, uh]);
    snow.quad(m, [x0 - 0.06, top, 0], [x0 + c - 0.05, top, d + 0.1], [x1 - c + 0.05, top, d + 0.1], [x1 + 0.06, top, 0], SNOW);
    plain.box(m, [x0 + c - 0.04, top - 0.24, d - 0.05], [x1 - c + 0.04, top, d + 0.1], p.trim, 1, false);
  }
  if (p.bow) {
    bowWall(kit, m, p, out ? base : Math.min(y0(p.bow.x, p.bow.d), 0) - 0.3, p.h);
    const e = m.elements;
    const pt = (x: number, o: number) => [e[0] * x + e[8] * o + e[12], e[2] * x + e[10] * o + e[14]] as const;
    if (!out) kit.solids.wall(...pt(p.bow.x - p.bow.w * 0.35, p.bow.d), ...pt(p.bow.x + p.bow.w * 0.35, p.bow.d));
  }
  for (let k = 0; k < p.floors; k++) {
    const [y, high] = sash(p, k);
    // The top of a gable has room for one window, or two close together.
    const attic = k > 0 && b.t?.[0] === 1 && y + high > p.h - 0.3;
    if (attic) for (const x of w > 5 ? [-0.75, 0.75] : [0]) kit.windows.add(m, x, y, 0.05, paneWidth(w, xs.length), Math.min(high, 1.2), lit(), Math.floor(r() * 900) + r(), p.trim);
    else for (const q of openings(p, m, k)) kit.windows.add(q.m, 0, y, 0.05, q.w, high, lit(q.main ? 0.78 : 0.62), Math.floor(r() * 900) + r(), p.trim);
  }
  if (b.t?.[0] === 1) {
    // Boards along the gable, and eaves that hang over a little.
    for (const s of [-1, 1]) {
      const q = Math.atan2(p.ridge - p.h, half);
      const l = Math.hypot(half, p.ridge - p.h) + 0.35;
      const k = at(m, 0, p.ridge + 0.06, 0, 1, 0, -s * q);
      plain.box(k, s > 0 ? [0, -0.26, 0] : [-l, -0.26, 0], s > 0 ? [l, 0, 0.3] : [0, 0, 0.3], p.trim);
      snow.box(k, s > 0 ? [0, 0, -0.1] : [-l, 0, -0.1], s > 0 ? [l, 0.09, 0.33] : [0, 0.09, 0.33], SNOW, 3);
    }
  } else if (b.t) {
    plain.box(m, [-half - 0.05, p.h - 0.2, 0], [half + 0.05, p.h, 0.32], p.trim, 1, false);
    snow.box(m, [-half - 0.05, p.h, -0.2], [half + 0.05, p.h + 0.1, 0.35], SNOW, 3);
  } else {
    plain.box(m, [-half, p.h - 0.5, 0], [half, p.h, 0.34], p.trim, 1, false);
    plain.box(m, [-half, p.h - 0.66, 0], [half, p.h - 0.5, 0.18], p.trim, 1, false);
    snow.box(m, [-half, p.h, -0.25], [half, p.h + 0.1, 0.38], SNOW, 3);
  }
}

/** Steps from a door or porch down to wherever the ground is. Returns how far out they reach. */
function stoop(kit: Kit, m: THREE.Matrix4, x: number, base: number, out: number, y0: (x: number, o: number) => number, wide = 0.68) {
  let o = out;
  let y = base;
  let n = 0;
  if (!out) {
    kit.batches.plain.box(m, [x - wide, y0(x, 0.4) - 0.4, 0], [x + wide, base, (o = 0.5)], MARBLE, 1, false);
  }
  while (n++ < 40) {
    y -= 0.185;
    if (y < y0(x, o + 0.15) + 0.06) break;
    kit.batches.plain.box(m, [x - wide, y0(x, o) - 0.4, o - 0.02], [x + wide, y, o + 0.28], MARBLE, 1, false);
    o += 0.28;
  }
  return o;
}

/** Carpentry that only matters up close. */
export function trimmings(kit: Kit, id: number) {
  const b = map.buildings[id];
  const p = planOf(id);
  if (!p.front || b.far || b.k || b.v) return;
  const m = frameOf(id);
  const y0 = footing(m);
  const { plain, brick, snow, glow } = kit.batches;
  const w = p.front.w;
  const half = w / 2;
  const { base, porch: out, eave } = p;
  const r = seeded(id * 17 + 3);
  const top = b.s ? p.h : p.h - 0.5;
  if (!b.t) {
    // Brackets and dentils under the cornice.
    const n = Math.max(3, Math.round(w / 0.95));
    for (let i = 0; i <= n; i++) {
      const x = -half + 0.09 + ((w - 0.18) * i) / n;
      plain.box(m, [x - 0.055, top - 0.42, 0], [x + 0.055, top + 0.02, 0.27], p.trim, 1, false);
      plain.box(m, [x - 0.045, top - 0.62, 0], [x + 0.045, top - 0.42, 0.15], p.trim, 1, false);
    }
    if (!b.s) for (let x = -half + 0.12; x < half - 0.05; x += 0.2) plain.box(m, [x, top - 0.1, 0.1], [x + 0.1, top, 0.3], p.trim, 1, false);
  }
  // Chimney.
  const cx = p.flip * (half - 0.55);
  const stack = (b.t?.[0] === 1 ? p.ridge - 0.4 : Math.max(p.h, p.ridge - 0.6)) + 1.1;
  brick.box(m, [cx - 0.36, p.h - 0.6, -3.6], [cx + 0.36, stack, -2.9], "#8f4034", 2.4);
  plain.box(m, [cx - 0.42, stack, -3.66], [cx + 0.42, stack + 0.11, -2.84], "#b9b2ac");
  snow.box(m, [cx - 0.42, stack + 0.11, -3.66], [cx + 0.42, stack + 0.2, -2.84], SNOW, 3);
  // Lintels and sills.
  const lintel = p.surface === "brick" ? "#e3dccf" : p.trim;
  const hood = (q: THREE.Matrix4, y: number, ww: number, h: number) => {
    plain.box(q, [-ww / 2 - 0.16, y + h + 0.08, 0], [ww / 2 + 0.16, y + h + 0.24, 0.13], lintel, 1, false);
    plain.box(q, [-ww / 2 - 0.15, y - 0.2, 0], [ww / 2 + 0.15, y - 0.08, 0.17], lintel, 1, false);
    snow.box(q, [-ww / 2 - 0.14, y - 0.08, 0.02], [ww / 2 + 0.14, y - 0.03, 0.17], SNOW, 3, false);
  };
  const { dx, px, pw } = parlor(p);
  for (let k = 0; k < p.floors; k++) {
    if (!k && (b.s || (p.bay && !out))) continue;
    const [y, h] = b.s ? shopSash(p, k) : sash(p, k);
    if (k && b.t?.[0] === 1 && y + h > p.h - 0.3) continue;
    for (const q of b.s ? shopOpenings(p, m) : openings(p, m, k)) if (!(p.bay && q.main && k)) hood(q.m, y, q.w, h);
  }
  // Downspout.
  const gx = -p.flip * (half - 0.07);
  const foot = b.s ? 4.3 : y0(gx, 0.1);
  plain.shape(cyl(1, 8), at(m, gx, (foot + top) / 2, 0.08, [0.045, top - foot, 0.045]), "#cfd3dc");
  if (b.s) return;

  // Door panels, knob, letterbox, light, wreath.
  const deep = new THREE.Color(p.door).multiplyScalar(0.62);
  for (const [x0, x1, y0, y1] of [[-0.36, -0.05, 0.16, 0.82], [0.05, 0.36, 0.16, 0.82], [-0.36, -0.05, 1.05, 1.92], [0.05, 0.36, 1.05, 1.92]]) {
    plain.quad(m, [dx + x0, base + y0, 0.134], [dx + x1, base + y0, 0.134], [dx + x1, base + y1, 0.134], [dx + x0, base + y1, 0.134], deep);
    plain.box(m, [dx + x0 + 0.05, base + y0 + 0.05, 0.13], [dx + x1 - 0.05, base + y1 - 0.05, 0.155], p.door, 1, false);
  }
  plain.shape(ball(10), at(m, dx + p.flip * -0.38, base + 0.96, 0.18, 0.045), "#e8b84a");
  plain.box(m, [dx - 0.1, base + 0.9, 0.15], [dx + 0.1, base + 0.97, 0.165], "#e8b84a", 1, false);
  if (!p.dark) {
    const lx = dx - p.flip * 0.78;
    plain.box(m, [lx - 0.06, base + 1.75, 0], [lx + 0.06, base + 2.12, 0.1], "#1d1a22", 1, false);
    glow.shape(ball(10), at(m, lx, base + 1.92, 0.15, [0.065, 0.1, 0.065]), "#ffd9a0");
    kit.bulbs.add(m, lx, base + 1.92, 0.2, "#ffc27a", 0.62, -100);
    if (r() < 0.62) wreath(kit, at(m, dx, base + 1.5, 0.19, 0.24));
  }
  if (p.screen >= 0 && !p.dark && !p.bow && (!p.bay || out)) {
    const y = sash(p, 0)[0] + 0.04;
    kit.batches.signs.quad(m, [px - pw / 2 + 0.03, y, 0.085], [px + pw / 2 - 0.03, y, 0.085], [px + pw / 2 - 0.03, y + 0.84, 0.085], [px - pw / 2 + 0.03, y + 0.84, 0.085], "#cfc8dc", kit.screens[p.screen]);
  }
  const iron = "#1d1a22";
  if (out) {
    const [x0, x1] = p.flip > 0 ? [-half + 0.28, dx - 0.72] : [dx + 0.72, half - 0.28];
    const rails: [number, number][] = [[x0, x1]];
    const beside: [number, number] = p.flip > 0 ? [dx + 0.72, half - 0.28] : [-half + 0.28, dx - 0.72];
    if (beside[1] - beside[0] > 0.25) rails.push(beside);
    for (const [a, c] of rails) {
      plain.box(m, [a, base + 0.78, out - 0.25], [c, base + 0.85, out - 0.15], p.trim);
      plain.box(m, [a, base + 0.1, out - 0.23], [c, base + 0.15, out - 0.17], p.trim);
      snow.box(m, [a, base + 0.85, out - 0.25], [c, base + 0.89, out - 0.15], SNOW, 3);
      for (let x = a + 0.07; x < c; x += 0.145) plain.box(m, [x - 0.02, base + 0.15, out - 0.22], [x + 0.02, base + 0.78, out - 0.18], p.trim, 1, false);
    }
    // One post beside the steps, and a divider between neighbours.
    plain.box(m, [dx - p.flip * 0.72 - 0.06, base, out - 0.27], [dx - p.flip * 0.72 + 0.06, base + 0.98, out - 0.13], p.trim);
    if (b.r !== undefined && out > 1.2) {
      const x = -p.flip * (half - 0.04);
      plain.box(m, [x - 0.03, base + 0.78, 0.05], [x + 0.03, base + 0.84, out - 0.3], p.trim);
      for (let o = 0.15; o < out - 0.3; o += 0.16) plain.box(m, [x - 0.018, base, o], [x + 0.018, base + 0.78, o + 0.036], p.trim);
    }
    const cap = eave - 0.3;
    for (const s of w > 6.5 ? [-1, 0, 1] : [-1, 1]) {
      const c = s * (half - 0.2);
      plain.box(m, [c - 0.14, base, out - 0.35], [c + 0.14, base + 0.18, out - 0.07], p.trim);
      plain.box(m, [c - 0.14, cap - 0.18, out - 0.35], [c + 0.14, cap, out - 0.07], p.trim);
      if (s) plain.box(at(m, c - s * 0.22, cap - 0.14, out - 0.21, 1, 0, s * 0.78), [-0.2, -0.03, -0.03], [0.2, 0.03, 0.03], p.trim);
    }
    for (let x = -half + 0.2; x < half - 0.1; x += 0.24) plain.box(m, [x, cap + 0.02, out - 0.02], [x + 0.1, cap + 0.12, out + 0.05], p.trim, 1, false);
    if (r() < 0.6) glider(kit, at(m, px, base, Math.min(0.62, out * 0.4)), pick(r, ["#138f86", "#d1468a", "#f0ead8", "#2a4a92"]));
  } else if (p.awning && !p.bay && !p.bow) awning(kit, m, px, base + 2.62, pw + 0.4, 0.7, 0.45, p.awning);
  else if (p.surface === "siding" || r() < 0.3) awning(kit, m, dx, base + 2.86, 1.5, 0.8, 0.4, p.door);
  // Iron rails down the steps.
  const start = out || 0.5;
  let last = start;
  while (last < start + 4 && base - ((last - start) / 0.28) * 0.185 > y0(dx, last) + 0.2) last += 0.28;
  if (last > start + 0.3)
    for (const s of [-1, 1]) {
      const x = dx + s * 0.64;
      const drop = ((last - start) / 0.28) * 0.185;
      const l = Math.hypot(last - start, drop);
      const k = at(m, x, base + 0.86, start, 1, 0, 0, Math.atan2(drop, last - start));
      plain.box(k, [-0.02, -0.02, 0], [0.02, 0.02, l], iron);
      plain.box(k, [-0.012, -0.55, 0], [0.012, -0.53, l], iron);
      const n = Math.ceil(l / 0.42);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y = base - drop * t;
        plain.box(m, [x - 0.012, y - 0.05, start + (last - start) * t - 0.012], [x + 0.012, y + 0.86, start + (last - start) * t + 0.012], iron);
      }
    }
  // Front yards held up by a wall, as half of Hampden's are.
  const yard = (b.y ?? 0) / 10 + (b.o?.[0] ?? 0) / 100;
  if (yard > out + 1) {
    const [inner, walk] = [y0(0, Math.max(out + 0.4, yard - 1.6)), y0(0, yard + 0.5)];
    if (inner - walk > 0.45)
      for (const [a, c] of [[-half, dx - 0.6], [dx + 0.6, half]]) {
        if (c - a < 0.3) continue;
        const t = Math.max(y0(a, yard - 0.4), y0(c, yard - 0.4)) + 0.22;
        kit.batches.formstone.box(m, [a, walk - 0.4, yard - 0.42], [c, t, yard - 0.12], "#b8b0a8", 2.6);
        snow.box(m, [a, t, yard - 0.44], [c, t + 0.08, yard - 0.1], SNOW, 3);
      }
    else if (r() < 0.3)
      for (const [a, c] of [[-half, dx - 0.6], [dx + 0.6, half]])
        for (let x = a + 0.1; x < c; x += 0.17) {
          const y = y0(x, yard - 0.2);
          plain.box(m, [x - 0.012, y, yard - 0.212], [x + 0.012, y + 0.92, yard - 0.188], iron);
          if (x + 0.17 < c) for (const q of [0.12, 0.8]) plain.box(m, [x, y + q, yard - 0.21], [x + 0.17, y + q + 0.03, yard - 0.19], iron);
        }
  }
  for (let i = 0; i < 2; i++) if (r() < 0.5) planter(kit, at(m, dx + (i ? 0.95 : -0.95), out ? base : y0(dx, 0.3), out ? 0.35 : 0.3));
}

function wreath(kit: Kit, m: THREE.Matrix4) {
  kit.batches.plain.shape(torus(0.3, 18), m, "#1d5a37");
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698;
    kit.batches.plain.shape(ball(8), at(m, Math.cos(a), Math.sin(a), 0.28, 0.11), i % 3 ? "#d4213a" : "#f0c04a");
  }
  for (const s of [-1, 1]) kit.batches.plain.shape(cone(8), at(m, s * 0.3, -0.98, 0.3, [0.24, 0.6, 0.12], 0, s * 1.35), "#d4213a");
}

/** The metal porch glider every one of these porches has had since 1955. */
function glider(kit: Kit, m: THREE.Matrix4, color: string) {
  const { plain } = kit.batches;
  plain.box(m, [-0.62, 0.36, -0.24], [0.62, 0.42, 0.24], color);
  for (let i = 0; i < 6; i++) plain.box(m, [-0.6 + i * 0.205, 0.42, -0.27], [-0.43 + i * 0.205, 0.9, -0.23], color);
  for (const s of [-1, 1]) {
    plain.box(m, [s * 0.62 - 0.03, 0, -0.22], [s * 0.62 + 0.03, 0.62, -0.17], color);
    plain.box(m, [s * 0.62 - 0.03, 0, 0.17], [s * 0.62 + 0.03, 0.62, 0.22], color);
    plain.box(m, [s * 0.62 - 0.05, 0.62, -0.26], [s * 0.62 + 0.05, 0.67, 0.26], color);
  }
}
function planter(kit: Kit, m: THREE.Matrix4) {
  kit.batches.plain.shape(cyl(1.25, 14), at(m, 0, 0.17, 0, [0.15, 0.34, 0.15]), "#a4553c");
  for (let i = 0; i < 3; i++) kit.batches.plain.shape(cone(9), at(m, 0, 0.5 + i * 0.2, 0, [0.23 - i * 0.06, 0.36, 0.23 - i * 0.06]), "#1f5c3b");
}
/** Striped aluminium. */
function awning(kit: Kit, m: THREE.Matrix4, x: number, y: number, w: number, out: number, drop: number, color: string) {
  const n = Math.max(3, Math.round(w / 0.24)) | 1;
  const { plain } = kit.batches;
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + (w * i) / n;
    const b = a + w / n;
    const c = i % 2 ? "#f6f0e6" : color;
    plain.quad(m, [a, y - drop, out], [b, y - drop, out], [b, y, 0.02], [a, y, 0.02], c);
    plain.quad(m, [b, y - drop, out], [a, y - drop, out], [a, y, 0.02], [b, y, 0.02], c);
    plain.quad(m, [a, y - drop - 0.17, out], [b, y - drop - 0.17, out], [b, y - drop, out], [a, y - drop, out], c);
    plain.quad(m, [b, y - drop - 0.17, out - 0.01], [a, y - drop - 0.17, out - 0.01], [a, y - drop, out - 0.01], [b, y - drop, out - 0.01], c);
  }
}

const shopBays = (w: number) => {
  const n = Math.max(1, Math.round(w / 2.3));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * (w - 0.6));
};
const signWidth = (id: number, n: number) => Math.min(planOf(id).front!.w / Math.max(1, n) - 0.3, 7.2);
function shopSign(painter: SignPainter, id: number, i: number) {
  const s = map.buildings[id].s!;
  const [bg, fg] = SHOP[(id * 5 + i * 7) % SHOP.length];
  const font = (["script", "deco", "sans", "block"] as const)[(id + i * 3) % 4];
  return painter.sign(s[i][0], { bg, fg, w: Math.round(Math.min(620, signWidth(id, s.length) * 96)), h: 78, font });
}
const hallSign = (painter: SignPainter, name: string) => painter.sign(name, { bg: "#1b2c4a", fg: "#fbeecf", w: 620, h: 78, font: "deco" });

/** Painted all together at the start, so the texture is only sent to the graphics card once. */
export function paintSigns(painter: SignPainter) {
  map.buildings.forEach((b, id) => {
    if (b.far || !b.e.includes("2")) return;
    if (b.k || b.v) {
      const label = b.n ?? b.s?.[0]?.[0];
      if (label) hallSign(painter, label);
    } else b.s?.forEach((s, i) => s && shopSign(painter, id, i));
  });
}

const SHOP = [
  ["#7a2430", "#ffe9c4"], ["#123f5c", "#f9f1df"], ["#1c5c4c", "#ffe9b0"], ["#f0e6d2", "#8a1f2e"], ["#d1468a", "#fff4e6"], ["#e09a1c", "#2b1420"],
  ["#2a2233", "#ff9fca"], ["#0f7f7a", "#fff1d6"], ["#5a2a6c", "#ffd98a"], ["#c8402c", "#fff1d6"], ["#dfe8ea", "#1b3f73"], ["#274a2c", "#f6d9a0"],
];

/** What is in the window, for the shader. */
function stock(kind: string | undefined) {
  if (!kind) return 2;
  if (/Restaurant|Bar|Caf|Coffee|Food|Tea|Brew|Conven/.test(kind)) return 2.1;
  if (/Cloth/.test(kind)) return 2.2;
  return /Book/.test(kind) ? 2.3 : 2;
}
/** Height of the shopfront, and the windows on the floors over it. */
const shopDeck = (p: Plan) => Math.min(3.9, p.h - 0.55);
const shopOpenings = (p: Plan, m: THREE.Matrix4) =>
  p.bow
    ? [-0.6, 0, 0.6].map((t) => ({ m: onBow(m, p.bow!, t), w: p.bow!.w * (t ? 0.2 : 0.28), main: !t }))
    : shopBays(p.front!.w).map((x) => ({ m: at(m, x, 0, 0), w: 1.05, main: false }));
const shopSash = (p: Plan, k: number): [number, number] => {
  const step = (p.h - 0.5 - shopDeck(p)) / Math.max(1, p.floors - 1);
  return [shopDeck(p) + (k - 1) * step + Math.min(0.75, step * 0.26), Math.min(1.7, step - 1.15)];
};
function shopFront(kit: Kit, wall: THREE.Matrix4, p: Plan, b: Building, r: () => number, lit: (c?: number) => 0 | 1, y0: (x: number, o: number) => number) {
  const w = p.front!.w;
  const { plain, snow } = kit.batches;
  // Some shops were built out over what used to be the front yard.
  const [inset, tall] = b.o ?? [0, 0];
  const ahead = tall ? inset / 100 : 0;
  const m = ahead ? at(wall, 0, 0, ahead) : wall;
  if (ahead) {
    kit.batches[p.side].box(wall, [-w / 2, -1, 0], [w / 2, shopDeck(p) + 0.05, ahead], p.sideTint, 2.4, false);
    snow.box(wall, [-w / 2, shopDeck(p) + 0.05, 0], [w / 2, shopDeck(p) + 0.16, ahead + 0.05], SNOW, 3, false);
  }
  // Sidewalk right up to the door.
  const apron = (b.y ?? 0) / 10 + (ahead ? 0 : inset / 100);
  if (apron > 0.05)
    for (let x = -w / 2; x < w / 2 - 0.01; x += w / 4) {
      const y = Math.max(y0(x, ahead), y0(x + w / 4, ahead + apron), y0(x + w / 4, ahead), y0(x, ahead + apron));
      kit.batches.walk.box(m, [x, y - 0.6, 0], [x + w / 4, y + CURB + 0.01, apron], "#b9b4c0", 3, false);
    }
  const shops = b.s!;
  const n = Math.max(1, shops.length);
  const deck = shopDeck(p);
  for (let i = 0; i < n; i++) {
    const bw = w / n;
    const c = -w / 2 + bw * (i + 0.5);
    const half = bw / 2 - 0.06;
    const [bg, fg] = SHOP[(p.id * 5 + i * 7) % SHOP.length];
    plain.box(m, [c - half, -0.6, 0], [c + half, deck, 0.12], bg, 1, false);
    const wide = bw > 6.4;
    const door = wide ? c : c + p.flip * (half - 0.72);
    const inside = b.q ? 0 : stock(shops[i]?.[1]);
    kit.windows.add(m, door, 0.16, 0.16, 0.95, 2.3, inside, p.id + i * 3.3, bg);
    plain.box(m, [door - 0.55, 0, 0.1], [door + 0.55, 0.1, 0.42], "#b9b2ac", 1, false);
    const glass = (x0: number, x1: number) => {
      if (x1 - x0 < 0.7) return;
      kit.windows.add(m, (x0 + x1) / 2, 0.62, 0.16, x1 - x0, 2.15, inside, p.id * 1.7 + x0, bg);
      plain.box(m, [x0 - 0.06, 0.42, 0.1], [x1 + 0.06, 0.52, 0.26], fg, 1, false);
      if (!b.q) kit.bulbs.line(m, [[x0, 2.86, 0.26], [x1, 2.86, 0.26]], (p.id + i) % 3 ? ["#ffc268"] : HOLIDAY, { gap: 0.3, size: 0.24 });
    };
    if (wide) {
      glass(c - half + 0.2, door - 0.72);
      glass(door + 0.72, c + half - 0.2);
    } else if (p.flip > 0) glass(c - half + 0.2, door - 0.7);
    else glass(door + 0.7, c + half - 0.2);
    const shop = shops[i];
    const sw = signWidth(p.id, n);
    if (shop) {
      const uv = shopSign(kit.painter, p.id, i);
      kit.batches.signs.quad(m, [c - sw / 2, deck - 0.87, 0.17], [c + sw / 2, deck - 0.87, 0.17], [c + sw / 2, deck - 0.07, 0.17], [c - sw / 2, deck - 0.07, 0.17], "#ffffff", uv);
      // Gooseneck lamps over the sign.
      for (const x of [-0.3, 0.3]) {
        plain.shape(cyl(1, 8), at(m, c + x * sw, deck + 0.22, 0.3, [0.018, 0.62, 0.018], 0, 0, 1.25), "#1d1a22");
        kit.bulbs.add(m, c + x * sw, deck + 0.1, 0.58, "#ffc27a", 0.6, -100);
      }
    } else if (r() < 0.6) awning(kit, m, c, deck - 0.15, bw - 0.4, 1.1, 0.7, bg);
    plain.box(m, [c - half - 0.06, deck, 0], [c + half + 0.06, deck + 0.18, 0.3], fg, 1, false);
    snow.box(m, [c - half - 0.06, deck + 0.18, 0], [c + half + 0.06, deck + 0.27, 0.32], SNOW, 3, false);
  }
  for (let k = 1; k < p.floors; k++) for (const q of shopOpenings(p, wall)) kit.windows.add(q.m, 0, shopSash(p, k)[0], 0.05, q.w, shopSash(p, k)[1], lit(0.5), Math.floor(r() * 900) + r(), p.trim);
  if (p.bow && p.floors > 1) {
    // Upstairs bays hang out over the shop.
    bowWall(kit, wall, p, deck + 0.24, p.h);
    const { x, w: bw, d } = p.bow;
    plain.quad(wall, [x - bw / 2, deck + 0.24, 0], [x + bw / 2, deck + 0.24, 0], [x + bw * 0.36, deck + 0.24, d * 0.94], [x - bw * 0.36, deck + 0.24, d * 0.94], p.trim);
  }
  plain.box(wall, [-w / 2, p.h - 0.4, 0], [w / 2, p.h, 0.32], p.trim, 1, false);
  snow.box(wall, [-w / 2, p.h, -0.25], [w / 2, p.h + 0.1, 0.36], SNOW, 3);
  if (shops.some((s) => s[0] === BIG_FLAMINGO)) flamingoOnTheFireEscape(kit, m, w);
}

/** Set by the game, which owns the flamingo geometry. */
let flamingo: THREE.BufferGeometry | undefined;
export const lendFlamingo = (g: THREE.BufferGeometry) => (flamingo = g);
/** For years a two-storey pink flamingo stood on this corner. It still does here. */
function flamingoOnTheFireEscape(kit: Kit, m: THREE.Matrix4, w: number) {
  if (!flamingo) return;
  kit.batches.plain.box(m, [-w * 0.3, 4.25, 0], [w * 0.3, 4.33, 1.7], "#2a2a34");
  kit.batches.plain.shape(flamingo, at(m, 0, 4.3, 0.95, [6, 6, 4.2]), "#ff5fa2");
  kit.bulbs.line(m, [[-w * 0.3, 4.4, 1.72], [w * 0.3, 4.4, 1.72]], "#ff4a9c", { gap: 0.2, size: 0.36 });
}

function hallFront(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building, lit: (c?: number) => 0 | 1) {
  const w = p.front!.w;
  const { plain, snow } = kit.batches;
  const n = Math.max(1, Math.floor(w / 3));
  const floors = Math.max(1, Math.round((p.h - 0.9) / 3.5));
  const rise = (p.h - 0.7) / floors;
  for (let i = 0; i < n; i++)
    for (let f = 0; f < floors; f++) {
      if (!f && i === n >> 1) continue;
      kit.windows.add(m, ((i + 0.5) / n - 0.5) * w, 1.1 + f * rise, 0.04, 1.5, Math.min(2.2, rise - 1.5), f ? lit(0.5) : b.s ? 2 : lit(0.7), p.id + i * 1.3 + f * 7, p.trim);
    }
  const d = (((n >> 1) + 0.5) / n - 0.5) * w;
  plain.box(m, [d - 1.05, 0, 0], [d + 1.05, 2.95, 0.22], p.trim, 1, false);
  if (b.s) kit.windows.add(m, d, 0.14, 0.24, 1.6, 2.4, 2, p.id, p.trim);
  else for (const s of [-1, 1]) {
    plain.box(m, [d + s * 0.41 - 0.39, 0.14, 0.2], [d + s * 0.41 + 0.39, 2.5, 0.3], "#7a2a2e", 1, false);
    wreath(kit, at(m, d + s * 0.41, 1.75, 0.36, 0.26));
  }
  plain.box(m, [d - 1.4, 0, 0], [d + 1.4, 0.12, 1], MARBLE, 1, false);
  plain.box(m, [-w / 2, p.h - 0.45, 0], [w / 2, p.h, 0.36], p.trim, 1, false);
  snow.box(m, [-w / 2, p.h, -0.25], [w / 2, p.h + 0.1, 0.4], SNOW, 3);
  const label = b.n ?? b.s?.[0]?.[0];
  if (label) {
    const sw = Math.min(w - 0.6, 7);
    const uv = hallSign(kit.painter, label);
    kit.batches.signs.quad(m, [d - sw / 2, 3.05, 0.26], [d + sw / 2, 3.05, 0.26], [d + sw / 2, 3.88, 0.26], [d - sw / 2, 3.88, 0.26], "#ffffff", uv);
    plain.box(m, [d - sw / 2 - 0.07, 2.98, 0], [d + sw / 2 + 0.07, 3.95, 0.24], "#e8b84a", 1, false);
  }
}

/** Railings, towers and columns shared by the churches and other landmarks. */
function doorway(kit: Kit, m: THREE.Matrix4, z: number, color: string) {
  const { plain } = kit.batches;
  plain.box(m, [-1.2, 0, z], [1.2, 3.1, z + 0.15], "#e6ddcd", 1, false);
  for (const s of [-1, 1]) {
    plain.box(m, [s * 0.5 - 0.47, 0.3, z + 0.1], [s * 0.5 + 0.47, 2.8, z + 0.22], color, 1, false);
    wreath(kit, at(m, s * 0.5, 1.8, z + 0.28, 0.3));
  }
  for (let i = 0; i < 2; i++) plain.box(m, [-1.6, -0.5, z], [1.6, 0.3 - i * 0.15, z + 0.8 + i * 0.35], MARBLE, 1, false);
}
function nameplate(kit: Kit, m: THREE.Matrix4, name: string | undefined, y: number, z: number, wide: number) {
  if (!name) return;
  const uv = hallSign(kit.painter, name);
  const half = Math.min(wide, 5.6) / 2;
  const high = half * 0.252;
  kit.batches.signs.quad(m, [-half, y, z], [half, y, z], [half, y + high, z], [-half, y + high, z], "#ffffff", uv);
}
function gableTrim(kit: Kit, m: THREE.Matrix4, p: Plan) {
  const half = p.front!.w / 2;
  const q = Math.atan2(p.ridge - p.h, half);
  const l = Math.hypot(half, p.ridge - p.h) + 0.3;
  for (const s of [-1, 1]) {
    const k = at(m, 0, p.ridge + 0.1, 0, 1, 0, -s * q);
    kit.batches.plain.box(k, s > 0 ? [0, -0.36, -0.1] : [-l, -0.36, -0.1], s > 0 ? [l, 0, 0.26] : [0, 0, 0.26], "#cfc8bc");
    kit.batches.snow.box(k, s > 0 ? [0, 0, -0.2] : [-l, 0, -0.2], s > 0 ? [l, 0.1, 0.28] : [0, 0.1, 0.28], SNOW, 3);
  }
}
function churchFront(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building) {
  const { plain, snow } = kit.batches;
  const stone = kit.batches[p.surface];
  const w = p.front!.w;
  const gable = b.t?.[0] === 1;
  const rise = Math.min(4.2, (gable ? p.ridge : p.h) * 0.42);
  const sill = Math.min(4.3, p.h * 0.5);
  // Buttresses at the corners.
  for (const s of w > 5 ? [-1, 1] : []) {
    stone.box(m, [s * (w / 2 - 0.35) - 0.35, -1, 0], [s * (w / 2 - 0.35) + 0.35, p.h * 0.8, 0.42], p.tint, TILE[p.surface], false);
    snow.box(m, [s * (w / 2 - 0.35) - 0.38, p.h * 0.8, 0], [s * (w / 2 - 0.35) + 0.38, p.h * 0.8 + 0.1, 0.46], SNOW, 3, false);
  }
  kit.windows.add(m, 0, sill, 0.05, Math.min(2.4, w * 0.24), Math.max(1.2, rise), 3, p.id, "#e6ddcd");
  if (w > 7) for (const s of [-1, 1]) kit.windows.add(m, s * w * 0.3, 1.6, 0.05, 0.95, Math.min(2.8, p.h - 2.2), 3, p.id + s, "#e6ddcd");
  doorway(kit, m, 0.02, "#8a1f2e");
  if (gable) gableTrim(kit, m, p);
  else if (!b.t) {
    plain.box(m, [-w / 2, p.h - 0.4, 0], [w / 2, p.h, 0.3], "#cfc8bc", 1, false);
    snow.box(m, [-w / 2, p.h, -0.25], [w / 2, p.h + 0.1, 0.34], SNOW, 3);
  }
  nameplate(kit, m, b.n, 3.3, 0.2, Math.min(4, w - 0.3));
  if (b.w) {
    // A square stone tower with a low cap, where the survey found it.
    const [u, back, high] = b.w.map((v) => v / 100);
    const t = at(m, u, 0, -back);
    const h = high - 1;
    stone.box(t, [-2.2, 0, -2.2], [2.2, h, 2.2], p.tint, TILE[p.surface]);
    plain.box(t, [-2.4, h, -2.4], [2.4, h + 0.35, 2.4], "#cfc8bc");
    plain.shape(cone(4), at(t, 0, h + 1.35, 0, [3.2, 2, 3.2], Math.PI / 4), "#4a5160");
    for (let q = 0; q < 4; q++) for (const s of [-1, 1]) kit.windows.add(at(t, 0, 0, 0, 1, (q * Math.PI) / 2), s * 0.75, h - 3, 2.22, 0.8, 2.1, 0, p.id + q, "#cfc8bc");
  }
}

/** Columns across the front, a frieze with the name on it, and a pediment. */
function portico(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building) {
  const { plain, snow } = kit.batches;
  const w = Math.min(p.front!.w, 13);
  const [half, deep, floor] = [w / 2 - 0.3, 2.3, 0.75];
  const high = clamp(p.h - 1.6, 4.4, 6.6);
  const white = "#f1ede4";
  plain.box(m, [-half - 0.2, -1, 0], [half + 0.2, floor, deep + 0.3], "#cfc9c2", 1, false);
  for (let i = 1; i < 5; i++) plain.box(m, [-half * 0.8, -1, deep + 0.3], [half * 0.8, floor - i * 0.17, deep + 0.3 + i * 0.32], MARBLE, 1, false);
  const pairs = b.k === "church";
  const n = pairs ? 4 : 6;
  for (let i = 0; i < n; i++) {
    const x = -half + 0.45 + ((half * 2 - 0.9) * i) / (n - 1);
    for (const s of pairs ? [-0.32, 0.32] : [0]) {
      plain.shape(cyl(0.86, 20), at(m, x + s, floor + (high - floor) / 2, deep - 0.25, [0.27, high - floor, 0.27]), white);
      plain.box(m, [x + s - 0.36, floor, deep - 0.61], [x + s + 0.36, floor + 0.2, deep + 0.11], white);
      plain.box(m, [x + s - 0.38, high - 0.24, deep - 0.6], [x + s + 0.38, high, deep + 0.1], white);
      if (!pairs) for (const q of [-1, 1]) plain.shape(ball(10), at(m, x + q * 0.31, high - 0.24, deep + 0.05, [0.13, 0.13, 0.08]), white);
    }
  }
  plain.box(m, [-half - 0.1, high, 0], [half + 0.1, high + 0.85, deep + 0.15], white);
  plain.box(m, [-half - 0.3, high + 0.85, 0], [half + 0.3, high + 1.05, deep + 0.35], white);
  const peak = high + 1.05 + w * 0.17;
  const y = high + 1.05;
  plain.shape(new THREE.BufferGeometry().setFromPoints([[-half - 0.2, y, deep + 0.1], [half + 0.2, y, deep + 0.1], [0, peak - 0.1, deep + 0.1]].map((v) => new THREE.Vector3(...v))).setIndex([0, 1, 2]).setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)).setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)), m, "#e2ddd2");
  const q = Math.atan2(peak - y, half + 0.3);
  const l = Math.hypot(half + 0.3, peak - y);
  for (const s of [-1, 1]) {
    const k = at(m, 0, peak, 0, 1, 0, -s * q);
    plain.box(k, s > 0 ? [0, -0.1, -1] : [-l, -0.1, -1], s > 0 ? [l, 0.18, deep + 0.4] : [0, 0.18, deep + 0.4], white);
    snow.box(k, s > 0 ? [0, 0.18, -1] : [-l, 0.18, -1], s > 0 ? [l, 0.28, deep + 0.42] : [0, 0.28, deep + 0.42], SNOW, 3);
  }
  nameplate(kit, m, b.n, high + 0.12, deep + 0.17, 5);
  const xs = bays(w - 1).filter((x) => Math.abs(x) > 1.5);
  for (const x of xs) kit.windows.add(m, x, floor + 0.9, 0.05, 1.15, high - floor - 1.7, b.k === "church" ? 3 : 1, p.id + x, white);
  doorway(kit, at(m, 0, floor - 0.28, 0), 0.02, "#4a2f22");
  const e = m.elements;
  const pt = (x: number, o: number) => [e[0] * x + e[8] * o + e[12], e[2] * x + e[10] * o + e[14]] as const;
  kit.solids.wall(...pt(-half, deep), ...pt(half, deep));
  for (const s of [-half, half]) kit.solids.wall(...pt(s, 0), ...pt(s, deep));
}

/** The old Northern District police station: brick over granite, turrets on the corners, a steep slate roof. */
function castle(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building, lit: (c?: number) => 0 | 1) {
  const { brick, plain, snow, formstone } = kit.batches;
  const w = p.front!.w;
  const half = w / 2;
  const h = p.h;
  // The entrance stands forward of the rest.
  let ahead = 0;
  let [from, to] = [0, 0];
  const f = p.front!;
  for (let i = 0; i < b.p.length / 2; i++) {
    const q = edgeOf(b, i);
    const o = (q.x - f.x) * f.nx + (q.z - f.z) * f.nz;
    const u = (q.x - f.x) * f.nz - (q.z - f.z) * f.nx;
    if (q.nx * f.nx + q.nz * f.nz > 0.95 && o > ahead + 0.4 && Math.abs(u) < half - 3) [ahead, from, to] = [o, u - q.w / 2, u + q.w / 2];
  }
  const mid = (from + to) / 2;
  const gate = at(m, mid, 0, ahead);
  const slate = "#434a5a";
  const deep = 15;
  formstone.box(m, [-half - 0.08, -1.5, 0], [half + 0.08, 1.5, 0.14], "#c9c4bd", 3, false);
  // Hipped roof over the front block.
  const [y, top] = [h + 0.05, h + 7.2];
  const roof = (a: number[], c: number[], d: number[], e: number[]) => {
    plain.quad(m, a as never, c as never, d as never, e as never, slate);
    const lift = (v: number[]) => [v[0], v[1] + 0.05, v[2]] as [number, number, number];
    const mix = (v: number[], u: number[], t: number) => v.map((q, i) => q + (u[i] - q) * t);
    snow.quad(m, lift(a), lift(c), lift(mix(c, d, 0.72)), lift(mix(a, e, 0.72)), SNOW);
  };
  const [L, R, F, K] = [-half - 0.4, half + 0.4, 0.4, -deep];
  const [l, r, z] = [-half + deep / 2, half - deep / 2, -deep / 2];
  roof([L, y, F], [R, y, F], [r, top, z], [l, top, z]);
  roof([R, y, K], [L, y, K], [l, top, z], [r, top, z]);
  roof([R, y, F], [R, y, K], [r, top, z], [r, top, z - 0.01]);
  roof([L, y, K], [L, y, F], [l, top, z], [l, top, z + 0.01]);
  plain.box(m, [-half - 0.2, h - 0.35, 0], [half + 0.2, h + 0.06, 0.4], "#d8d0c2", 1, false);
  const n = Math.max(3, Math.round(w / 2.9));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (w - 4.4);
    for (let k = 0; k < 3; k++) {
      if (ahead ? x > from - 0.9 && x < to + 0.9 : !k && Math.abs(x) < 1.6) continue;
      const s = 1.9 + k * 4;
      kit.windows.add(m, x, s, 0.05, 1.15, 2.35, lit(0.5), p.id + i + k * 9, "#d8d0c2");
      plain.box(m, [x - 0.8, s + 2.45, 0], [x + 0.8, s + 2.75, 0.16], "#d8d0c2", 1, false);
      plain.box(m, [x - 0.75, s - 0.22, 0], [x + 0.75, s - 0.08, 0.2], "#d8d0c2", 1, false);
    }
    if (i % 3 === 1) {
      // Dormers.
      const d = at(m, x, h + 0.5, -0.9);
      brick.box(d, [-0.85, 0, -2], [0.85, 1.9, 0], p.tint, 2.4);
      kit.windows.add(d, 0, 0.35, 0.03, 0.9, 1.2, lit(0.4), p.id + i * 3, "#d8d0c2");
      plain.shape(cone(4), at(d, 0, 2.45, -0.9, [1.5, 1.1, 1.5], Math.PI / 4), slate);
    }
  }
  for (const s of [-1, 1]) {
    const t = at(m, s * (half - 1.1), 0, -0.9);
    for (let k = 0; k < 20; k++) {
      const [a0, a1] = [(k / 20) * Math.PI * 2, ((k + 1) / 20) * Math.PI * 2];
      const [x0, z0, x1, z1] = [Math.sin(a0) * 2.1, Math.cos(a0) * 2.1, Math.sin(a1) * 2.1, Math.cos(a1) * 2.1];
      brick.quad(t, [x0, -1, z0], [x1, -1, z1], [x1, h + 1.4, z1], [x0, h + 1.4, z0], p.tint, [k * 0.275, 0, (k + 1) * 0.275, (h + 2.4) / 2.4]);
    }
    plain.shape(cyl(1, 24), at(t, 0, h + 1.45, 0, [2.25, 0.35, 2.25]), "#d8d0c2");
    plain.shape(cone(24), at(t, 0, h + 4, 0, [2.5, 4.8, 2.5]), slate);
    plain.shape(ball(10), at(t, 0, h + 6.5, 0, 0.16), "#e8b84a");
    for (let k = 0; k < 3; k++) for (const a of [-0.5, 0.5]) kit.windows.add(at(t, 0, 0, 0, 1, a), 0, 2 + k * 4, 2.12, 0.8, 2.1, lit(0.5), p.id + k + a, "#d8d0c2");
  }
  // A round stone arch to go in by.
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    formstone.box(at(gate, Math.cos(a) * 1.75, 2.5 + Math.sin(a) * 1.75, 0.1, 1, 0, a), [-0.32, -0.36, 0], [0.32, 0.36, 0.42], "#cfc9c0", 2);
  }
  for (const s of [-1, 1]) formstone.box(gate, [s * 1.75 - 0.32, -0.5, 0.1], [s * 1.75 + 0.32, 2.5, 0.52], "#cfc9c0", 2);
  doorway(kit, gate, 0.05, "#5a2a22");
  nameplate(kit, gate, b.n, 5, 0.3, 3.2);
  if (ahead) for (let k = 1; k < 3; k++) for (const x of [-0.8, 0.8]) kit.windows.add(gate, x, 2.6 + k * 4, 0.05, 1, 2.2, lit(0.5), p.id + k + x, "#d8d0c2");
}

/** A one-storey bank from 1915: tall windows, a parapet and a little cupola. */
function bank(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building) {
  const { plain, snow } = kit.batches;
  const w = p.front!.w;
  const half = w / 2;
  plain.box(m, [-half, -1, 0], [half, 0.7, 0.12], "#cfc8bc", 1, false);
  plain.box(m, [-half - 0.1, p.h - 0.7, 0], [half + 0.1, p.h - 0.25, 0.4], "#e6ddcd", 1, false);
  plain.box(m, [-half, p.h - 0.25, 0], [half, p.h + 0.3, 0.2], "#e6ddcd", 1);
  snow.box(m, [-half, p.h + 0.3, -0.2], [half, p.h + 0.4, 0.24], SNOW, 3);
  const n = Math.max(2, Math.round(w / 2.6)) | 1;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (w - 0.6);
    if (i !== n >> 1) kit.windows.add(m, x, 0.95, 0.05, 1.2, p.h - 2.3, 1, p.id + i, "#e6ddcd");
  }
  doorway(kit, m, 0.02, "#1f2c3a");
  nameplate(kit, m, b.s?.[0]?.[0] ?? b.n, 3.2, 0.3, 2.8);
  const c = at(m, 0, Math.max(p.h, p.ridge), -3.4);
  plain.box(c, [-0.8, -0.4, -0.8], [0.8, 0.5, 0.8], "#f1ede4");
  for (let i = 0; i < 8; i++) plain.shape(cyl(1, 8), at(c, Math.cos((i * Math.PI) / 4) * 0.58, 1.05, Math.sin((i * Math.PI) / 4) * 0.58, [0.06, 1.1, 0.06]), "#f1ede4");
  plain.shape(ball(16), at(c, 0, 1.6, 0, [0.78, 0.7, 0.78]), "#5c7a70");
  plain.shape(cyl(0.2, 8), at(c, 0, 2.55, 0, [0.04, 0.8, 0.04]), "#e8b84a");
}

/** The folk-art window screens Baltimore rowhouses are known for. */
export function paintedScreens(p: SignPainter) {
  const scene = (sky: string, roof: string) =>
    p.paint(392, 200, (c, w, h) => {
      c.scale(2, 2);
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff3da";
      for (const [x, y] of [[30, 16], [140, 12]]) {
        c.beginPath();
        c.ellipse(x, y, 16, 5, 0, 0, 7);
        c.ellipse(x + 10, y - 4, 10, 5, 0, 0, 7);
        c.fill();
      }
      c.fillStyle = "#5fa05a";
      c.fillRect(0, 58, w, 42);
      c.fillStyle = "#6db6d8";
      c.beginPath();
      c.ellipse(130, 84, 58, 14, 0, 0, 7);
      c.fill();
      for (const [x, y, s] of [[20, 44, 18], [174, 42, 20], [150, 48, 12]]) {
        c.fillStyle = "#6a4630";
        c.fillRect(x - 2, y, 4, 24);
        c.fillStyle = "#2f6b46";
        c.beginPath();
        c.arc(x, y, s, 0, 7);
        c.fill();
        c.fillStyle = "#4a8a5a";
        c.beginPath();
        c.arc(x - s * 0.3, y - s * 0.3, s * 0.5, 0, 7);
        c.fill();
      }
      c.fillStyle = "#fff6e4";
      c.fillRect(56, 40, 44, 26);
      c.fillStyle = roof;
      c.beginPath();
      c.moveTo(48, 42);
      c.lineTo(78, 18);
      c.lineTo(108, 42);
      c.fill();
      c.fillRect(72, 50, 10, 16);
      c.fillStyle = "#6db6d8";
      c.fillRect(60, 46, 8, 8);
      c.fillRect(87, 46, 8, 8);
      c.fillStyle = "#fff";
      for (const x of [112, 142]) {
        c.beginPath();
        c.ellipse(x, 82, 9, 5, 0, 0, 7);
        c.fill();
        c.fillRect(x + 5, 70, 3, 11);
        c.beginPath();
        c.arc(x + 8, 70, 3, 0, 7);
        c.fill();
      }
    });
  return [scene("#a9d8ef", "#c2313f"), scene("#f6c79a", "#b8323a")];
}
