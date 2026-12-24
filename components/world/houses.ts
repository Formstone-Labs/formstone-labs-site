import * as THREE from "three";
import { at, ball, Batch, cone, cyl, frame, pick, seeded, torus } from "./build";
import { CURB, edgeOf, map, type Building, type Front, type Solids } from "./map";
import { HOLIDAY, type Bulbs, type SignPainter, type Windows } from "./materials";
import { BIG_FLAMINGO } from "./layout";

export type Surface = "brick" | "formstone" | "siding" | "walk" | "snow" | "plain" | "glow" | "signs";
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
  Object.fromEntries((["brick", "formstone", "siding", "walk", "snow", "plain", "glow", "signs"] as Surface[]).map((k) => [k, new Batch()])) as Record<Surface, Batch>;

const BRICK = ["#a4503f", "#8f4034", "#b2654e", "#7c443d", "#b87a62", "#9b5a4a"];
const PAINTED = ["#c9d4d8", "#d9c7a0", "#8fa9b8", "#c98f86", "#a8b894", "#e4dccd", "#6f7f94", "#d8a35e"];
const SIDING = ["#a9c4cc", "#e0cf9c", "#c4adc4", "#aec39c", "#dcae98", "#d9d5ca", "#8fa3ba"];
const DOORS = ["#138f86", "#bd2434", "#1f3a8c", "#dd9a18", "#256541", "#d1468a", "#55296a", "#1f1a24"];
const TRIM = ["#f6f0e6", "#f6f0e6", "#e6ddcd", "#35564c", "#7a3030", "#2b3350"];
const MARBLE = "#f4f1ea";
const SNOW = "#eef3ff";
const TILE = { brick: 2.4, formstone: 3.6, siding: 1.9 };

export type Plan = {
  id: number;
  front?: Front;
  h: number;
  floors: number;
  surface: "brick" | "formstone" | "siding";
  tint: string;
  door: string;
  trim: string;
  flip: 1 | -1;
  porch: number;
  bay?: number;
  dark: boolean;
  awning: string | null;
  screen: number;
};
type Look = Partial<Omit<Plan, "id" | "front" | "h">>;

const looks = new Map<number, Look>();
/** Overrides for particular houses, set before anything is built. */
export const dress = (id: number, look: Look) => looks.set(id, look);

const plans = new Map<number, Plan>();
export function planOf(id: number): Plan {
  const hit = plans.get(id);
  if (hit) return hit;
  const b = map.buildings[id];
  const r = seeded(id * 7919 + 11);
  const e = b.e.indexOf("2");
  const front = e >= 0 ? edgeOf(b, e) : undefined;
  // Neighbours in a row were built together, so they share a porch and a cornice.
  const row = front ? seeded(Math.round(front.x / 58) * 131 + Math.round(front.z / 34) * 977 + Math.round(front.nx * 2) * 13) : r;
  const [a, c] = [row(), row()];
  const surface = pick(r, a < 0.3 ? (["brick", "brick", "brick", "formstone"] as const) : a < 0.65 ? (["formstone", "formstone", "brick", "siding"] as const) : (["brick", "formstone", "siding"] as const));
  const yard = (b.y ?? 0) / 10;
  const plan: Plan = {
    id,
    front,
    floors: b.f,
    h: 0,
    surface,
    tint: surface === "brick" ? pick(r, r() < 0.28 ? PAINTED : BRICK) : surface === "siding" ? pick(r, SIDING) : pick(r, ["#ffffff", "#fff3e0", "#e9ece4", "#f2e4d8"]),
    door: pick(r, DOORS),
    trim: pick(r, TRIM),
    flip: (id % 2 ? 1 : -1) as 1 | -1,
    porch: !b.s && yard > 2.6 && c < 0.72 && front && front.w < 9 ? Math.min(2.1, yard - 0.9) : 0,
    dark: false,
    awning: r() < 0.2 ? pick(r, ["#2b7a5a", "#b8323a", "#2a4a92", "#d08a1a"]) : null,
    screen: r() < 0.3 ? Math.floor(r() * 2) : -1,
    ...looks.get(id),
  };
  const ground = b.s ? 3.9 : 3.15;
  plan.h = b.k === "shed" ? 2.7 : b.k === "church" ? 8.5 : 0.65 + ground + (plan.floors - 1) * 2.95 + 0.55 + (row() < 0.5 ? 0 : 0.3);
  plans.set(id, plan);
  return plan;
}

const roofs = new Map<number, number[]>();
function roofOf(id: number) {
  let t = roofs.get(id);
  if (!t) {
    const p = map.buildings[id].p;
    const ring = Array.from({ length: p.length / 2 }, (_, i) => new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
    t = THREE.ShapeUtils.triangulateShape(ring, []).flat();
    roofs.set(id, t);
  }
  return t;
}

const frameOf = (f: Front, lift = 0) => frame(f.x, lift, f.z, f.nx, f.nz);

/** Upstairs windows for one bay layout, shared by both levels of detail. */
function bays(w: number) {
  const n = Math.max(1, Math.round(w / 2.15));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * (w - 0.5));
}

/** Walls, roof, windows, doors: everything that has to be there from far off. */
export function shell(kit: Kit, id: number) {
  const b = map.buildings[id];
  const p = planOf(id);
  const wall = kit.batches[p.surface];
  const tile = TILE[p.surface];
  const n = b.p.length / 2;
  const r = seeded(id * 31 + 5);
  const lit = (chance = 0.62) => (p.dark ? 0 : r() < chance ? 1 : 0) as 0 | 1;

  for (let i = 0; i < n; i++) {
    const f = edgeOf(b, i);
    const m = frameOf(f);
    const half = f.w / 2;
    const u = i * 3.7;
    wall.quad(m, [-half, 0, 0], [half, 0, 0], [half, p.h, 0], [-half, p.h, 0], p.tint, [u, 0, u + f.w / tile, p.h / tile]);
    const kind = b.e[i];
    if (kind === "0" || b.k === "shed" || f.w < 2.2) continue;
    if (kind !== "2" || !p.front || b.far) {
      if (b.k === "church") {
        for (let x = -half + 1.8; x < half - 1; x += 3.4) kit.windows.add(m, x, 1.8, 0.03, 0.95, 4.2, 3, id + x, "#e6ddcd");
        continue;
      }
      // Side and back windows.
      const floors = b.k === "hall" ? Math.max(1, Math.round((p.h - 1) / 3.3)) : p.floors;
      const count = Math.floor(f.w / (b.k === "hall" ? 3 : 3.4));
      for (let k = 0; k < count; k++)
        for (let q = 0; q < floors; q++) {
          if (kind === "1" && r() < 0.25) continue;
          const x = ((k + 0.5) / count - 0.5) * f.w;
          kit.windows.add(m, x, 1.35 + q * (b.k === "hall" ? 3.3 : 2.95), 0.02, b.k === "hall" ? 1.5 : 0.85, 1.45, lit(0.42), Math.floor(r() * 900) + r(), p.trim);
        }
    }
  }
  kit.batches.snow.floor(b.p, roofOf(id), p.h - 0.02, SNOW, 6);
  if (b.far || b.k === "shed" || !p.front) {
    if (b.k === "church" && !p.front) steeple(kit, frameOf(edgeOf(b, 0)), p.h);
    return;
  }

  const m = frameOf(p.front);
  if (b.k === "church") return churchFront(kit, m, p, b);
  if (b.k === "hall") return hallFront(kit, m, p, b, lit);
  // Shops have sidewalk right up to the door.
  if (b.s && b.y) kit.batches.walk.box(m, [-p.front.w / 2, -0.05, 0], [p.front.w / 2, CURB + 0.004, b.y / 10], "#b9b4c0", 3, false);
  if (b.s) return shopFront(kit, m, p, b, r, lit);

  const { plain } = kit.batches;
  const half = p.front.w / 2;
  const w = p.front.w;
  const base = 0.62;
  const dx = p.flip * (half - Math.min(1.05, w * 0.26));
  // Door, transom and the marble steps every Baltimorean is supposed to scrub.
  plain.box(m, [dx - 0.6, base, 0], [dx + 0.6, base + 2.72, 0.09], p.trim, 1, false);
  plain.box(m, [dx - 0.46, base, 0.02], [dx + 0.46, base + 2.08, 0.13], p.door, 1, false);
  kit.windows.add(m, dx, base + 2.22, 0.12, 0.84, 0.34, p.dark ? 0 : 3, id, p.trim);
  const out = p.porch;
  for (let i = 0; i < 3; i++) plain.box(m, [dx - 0.68, 0, out], [dx + 0.68, base - i * 0.2, out + 0.34 + i * 0.3], MARBLE, 1, false);
  if (p.porch) {
    plain.box(m, [-half + 0.03, 0, 0], [half - 0.03, base, out], "#7d7480", 1, false);
    const top = 3.3;
    for (const s of [-1, 1]) plain.box(m, [s * (half - 0.2) - 0.085, base, out - 0.27], [s * (half - 0.2) + 0.085, top, out - 0.1], p.trim);
    plain.box(m, [-half + 0.02, top, 0], [half - 0.02, top + 0.24, out + 0.12], p.trim, 1, false);
    kit.batches.snow.box(m, [-half + 0.02, top + 0.24, 0], [half - 0.02, top + 0.36, out + 0.16], SNOW, 3, false);
  }
  const px = -p.flip * (half - w * 0.33);
  const pw = Math.min(1.5, w * 0.36);
  const xs = bays(w);
  // Snow on what passes for a front yard.
  const yard = (b.y ?? 0) / 10;
  if (yard > 0.4) kit.batches.snow.box(m, [-half, -0.05, 0], [half, 0.17, yard - 0.1], SNOW, 6, false);
  if (p.porch) {
    const e = m.elements;
    const pt = (x: number, o: number) => [e[0] * x + e[8] * o + e[12], e[2] * x + e[10] * o + e[14]] as const;
    kit.solids.wall(...pt(-half, out), ...pt(half, out));
  }
  if (p.bay) {
    // Canted bay, both floors, the way the south side of 34th has them.
    const d = p.bay;
    const [x0, x1] = [px - pw / 2 - 0.42, px + pw / 2 + 0.42];
    const c = 0.42;
    const top = p.h - 0.62;
    const u = (x1 - x0 - 2 * c) / tile;
    wall.quad(m, [x0 + c, 0, d], [x1 - c, 0, d], [x1 - c, top, d], [x0 + c, top, d], p.tint, [0, 0, u, top / tile]);
    wall.quad(m, [x0, 0, 0], [x0 + c, 0, d], [x0 + c, top, d], [x0, top, 0], p.tint, [0, 0, 0.86 / tile, top / tile]);
    wall.quad(m, [x1 - c, 0, d], [x1, 0, 0], [x1, top, 0], [x1 - c, top, d], p.tint, [0, 0, 0.86 / tile, top / tile]);
    plain.quad(m, [x0 - 0.06, top, 0], [x0 + c - 0.05, top, d + 0.1], [x1 - c + 0.05, top, d + 0.1], [x1 + 0.06, top, 0], SNOW);
    for (const y of [3.02, top - 0.24]) {
      plain.box(m, [x0 + c - 0.04, y, d - 0.05], [x1 - c + 0.04, y + 0.24, d + 0.1], p.trim, 1, false);
    }
    for (let f = 0; f < p.floors; f++) kit.windows.add(m, px, f ? 0.65 + 3.15 + 0.55 : base + 0.62, d + 0.04, pw - 0.12, f ? 1.6 : 1.75, lit(0.85), Math.floor(r() * 900) + r(), p.trim);
  } else kit.windows.add(m, px, base + 0.62, 0.05, pw, 1.75, lit(0.75), Math.floor(r() * 900) + r(), p.trim);
  for (let f = 1; f < p.floors; f++) for (const x of xs) if (!p.bay || x * px < 0) kit.windows.add(m, x, 0.65 + 3.15 + (f - 1) * 2.95 + 0.55, 0.05, Math.min(0.95, (w / xs.length) * 0.5), 1.6, lit(), Math.floor(r() * 900) + r(), p.trim);
  // Cornice.
  plain.box(m, [-half, p.h - 0.5, 0], [half, p.h, 0.34], p.trim, 1, false);
  plain.box(m, [-half, p.h - 0.66, 0], [half, p.h - 0.5, 0.18], p.trim, 1, false);
  kit.batches.snow.box(m, [-half, p.h, -0.25], [half, p.h + 0.1, 0.38], SNOW, 3);
}

/** Carpentry that only matters up close. */
export function trimmings(kit: Kit, id: number) {
  const b = map.buildings[id];
  const p = planOf(id);
  if (!p.front || b.far || b.k) return;
  const m = frameOf(p.front);
  const { plain, brick, snow, glow } = kit.batches;
  const half = p.front.w / 2;
  const w = p.front.w;
  const r = seeded(id * 17 + 3);
  const top = b.s ? p.h : p.h - 0.5;
  // Brackets and dentils under the cornice.
  const n = Math.max(3, Math.round(w / 0.95));
  for (let i = 0; i <= n; i++) {
    const x = -half + 0.09 + ((w - 0.18) * i) / n;
    plain.box(m, [x - 0.055, top - 0.42, 0], [x + 0.055, top + 0.02, 0.27], p.trim, 1, false);
    plain.box(m, [x - 0.045, top - 0.62, 0], [x + 0.045, top - 0.42, 0.15], p.trim, 1, false);
  }
  if (!b.s) for (let x = -half + 0.12; x < half - 0.05; x += 0.2) plain.box(m, [x, top - 0.1, 0.1], [x + 0.1, top, 0.3], p.trim, 1, false);
  // Chimney.
  const cx = p.flip * (half - 0.55);
  brick.box(m, [cx - 0.36, p.h, -3.6], [cx + 0.36, p.h + 1.25, -2.9], "#8f4034", 2.4);
  plain.box(m, [cx - 0.42, p.h + 1.25, -3.66], [cx + 0.42, p.h + 1.36, -2.84], "#b9b2ac");
  snow.box(m, [cx - 0.42, p.h + 1.36, -3.66], [cx + 0.42, p.h + 1.45, -2.84], SNOW, 3);
  // Lintels and sills.
  const lintel = p.surface === "brick" ? "#e3dccf" : p.trim;
  const hood = (x: number, y: number, ww: number, h: number) => {
    plain.box(m, [x - ww / 2 - 0.16, y + h + 0.08, 0], [x + ww / 2 + 0.16, y + h + 0.24, 0.13], lintel, 1, false);
    plain.box(m, [x - ww / 2 - 0.15, y - 0.2, 0], [x + ww / 2 + 0.15, y - 0.08, 0.17], lintel, 1, false);
    snow.box(m, [x - ww / 2 - 0.14, y - 0.08, 0.02], [x + ww / 2 + 0.14, y - 0.03, 0.17], SNOW, 3, false);
  };
  const xs = b.s ? shopBays(w) : bays(w);
  const first = b.s ? 0.65 + 3.9 + 0.1 : 0.65 + 3.15 + 0.55;
  for (let f = 1; f < p.floors; f++) for (const x of xs) if (!p.bay || x * -p.flip < 0) hood(x, first + (f - 1) * 2.95, b.s ? 1.05 : Math.min(0.95, (w / xs.length) * 0.5), 1.6);
  // Downspout.
  const gx = -p.flip * (half - 0.07);
  plain.shape(cyl(1, 8), at(m, gx, (b.s ? 4.3 : 0) / 2 + top / 2, 0.08, [0.045, top - (b.s ? 4.3 : 0), 0.045]), "#cfd3dc");
  if (b.s) return;

  const base = 0.62;
  const dx = p.flip * (half - Math.min(1.05, w * 0.26));
  const px = -p.flip * (half - w * 0.33);
  const pw = Math.min(1.5, w * 0.36);
  if (!p.bay) hood(px, base + 0.62, pw, 1.75);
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
  if (p.screen >= 0 && !p.dark && !p.bay) {
    const y = base + 0.66;
    kit.batches.signs.quad(m, [px - pw / 2 + 0.03, y, 0.085], [px + pw / 2 - 0.03, y, 0.085], [px + pw / 2 - 0.03, y + 0.84, 0.085], [px - pw / 2 + 0.03, y + 0.84, 0.085], "#cfc8dc", kit.screens[p.screen]);
  }
  if (p.porch) {
    const o = p.porch;
    const [x0, x1] = p.flip > 0 ? [-half + 0.28, dx - 0.72] : [dx + 0.72, half - 0.28];
    plain.box(m, [x0, base + 0.78, o - 0.23], [x1, base + 0.85, o - 0.13], p.trim);
    plain.box(m, [x0, base + 0.1, o - 0.21], [x1, base + 0.15, o - 0.15], p.trim);
    snow.box(m, [x0, base + 0.85, o - 0.23], [x1, base + 0.89, o - 0.13], SNOW, 3);
    for (let x = x0 + 0.07; x < x1; x += 0.145) plain.box(m, [x - 0.02, base + 0.15, o - 0.2], [x + 0.02, base + 0.78, o - 0.16], p.trim, 1, false);
    for (const s of [-1, 1]) {
      const c = s * (half - 0.2);
      plain.box(m, [c - 0.13, base, o - 0.315], [c + 0.13, base + 0.18, o - 0.055], p.trim);
      plain.box(m, [c - 0.13, 3.12, o - 0.315], [c + 0.13, 3.3, o - 0.055], p.trim);
      plain.box(m, [c - s * 0.36 - 0.03, 3.05, o - 0.22], [c - s * 0.09 + 0.03, 3.3, o - 0.16], p.trim);
    }
    if (r() < 0.6) glider(kit, at(m, px, base, 0.62), pick(r, ["#138f86", "#d1468a", "#f0ead8", "#2a4a92"]));
  } else {
    // Iron rail beside the steps.
    for (const s of [-1, 1]) {
      const x = dx + s * 0.66;
      for (const [o, y] of [[0.1, base], [0.9, 0.25]]) plain.box(m, [x - 0.018, y, o], [x + 0.018, y + 0.85, o + 0.036], "#1d1a22");
      const a: [number, number, number] = [x - 0.02, base + 0.83, 0.1];
      plain.quad(m, a, [x + 0.02, base + 0.83, 0.1], [x + 0.02, 1.08, 0.94], [x - 0.02, 1.08, 0.94], "#1d1a22");
      plain.quad(m, [x - 0.02, 1.08, 0.94], [x + 0.02, 1.08, 0.94], [x + 0.02, base + 0.87, 0.1], [x - 0.02, base + 0.87, 0.1], "#1d1a22");
    }
    if (p.awning && !p.bay) awning(kit, m, px, base + 2.62, pw + 0.4, 0.7, 0.45, p.awning);
    else if (p.surface === "siding" || r() < 0.3) awning(kit, m, dx, base + 2.86, 1.5, 0.8, 0.4, p.door);
  }
  for (let i = 0; i < 2; i++) if (r() < 0.5) planter(kit, at(m, dx + (i ? 0.95 : -0.95) * 1, p.porch ? base : 0, p.porch ? 0.35 : 0.3));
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
    if (b.k) {
      const label = b.n ?? b.s?.[0]?.[0];
      if (label) hallSign(painter, label);
    } else b.s?.forEach((s, i) => s && shopSign(painter, id, i));
  });
}

const SHOP = [
  ["#7a2430", "#ffe9c4"], ["#123f5c", "#f9f1df"], ["#1c5c4c", "#ffe9b0"], ["#f0e6d2", "#8a1f2e"], ["#d1468a", "#fff4e6"], ["#e09a1c", "#2b1420"],
  ["#2a2233", "#ff9fca"], ["#0f7f7a", "#fff1d6"], ["#5a2a6c", "#ffd98a"], ["#c8402c", "#fff1d6"], ["#dfe8ea", "#1b3f73"], ["#274a2c", "#f6d9a0"],
];

function shopFront(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building, r: () => number, lit: (c?: number) => 0 | 1) {
  const w = p.front!.w;
  const { plain, snow } = kit.batches;
  const shops = b.s!;
  const n = Math.max(1, shops.length);
  const deck = 3.9;
  for (let i = 0; i < n; i++) {
    const bw = w / n;
    const c = -w / 2 + bw * (i + 0.5);
    const half = bw / 2 - 0.06;
    const [bg, fg] = SHOP[(p.id * 5 + i * 7) % SHOP.length];
    plain.box(m, [c - half, 0, 0], [c + half, deck, 0.12], bg, 1, false);
    const wide = bw > 6.4;
    const door = wide ? c : c + p.flip * (half - 0.72);
    kit.windows.add(m, door, 0.16, 0.16, 0.95, 2.3, 2, p.id + i * 3.3, bg);
    plain.box(m, [door - 0.55, 0, 0.1], [door + 0.55, 0.1, 0.42], "#b9b2ac", 1, false);
    const glass = (x0: number, x1: number) => {
      if (x1 - x0 < 0.7) return;
      kit.windows.add(m, (x0 + x1) / 2, 0.62, 0.16, x1 - x0, 2.15, 2, p.id * 1.7 + x0, bg);
      plain.box(m, [x0 - 0.06, 0.42, 0.1], [x1 + 0.06, 0.52, 0.26], fg, 1, false);
      kit.bulbs.line(m, [[x0, 2.86, 0.26], [x1, 2.86, 0.26]], (p.id + i) % 3 ? ["#ffc268"] : HOLIDAY, { gap: 0.3, size: 0.24 });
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
      kit.batches.signs.quad(m, [c - sw / 2, 3.03, 0.17], [c + sw / 2, 3.03, 0.17], [c + sw / 2, 3.83, 0.17], [c - sw / 2, 3.83, 0.17], "#ffffff", uv);
      // Gooseneck lamps over the sign.
      for (const x of [-0.3, 0.3]) {
        plain.shape(cyl(1, 8), at(m, c + x * sw, 4.12, 0.3, [0.018, 0.62, 0.018], 0, 0, 1.25), "#1d1a22");
        kit.bulbs.add(m, c + x * sw, 4.0, 0.58, "#ffc27a", 0.6, -100);
      }
    } else if (r() < 0.6) awning(kit, m, c, 3.75, bw - 0.4, 1.1, 0.7, bg);
    plain.box(m, [c - half - 0.06, deck, 0], [c + half + 0.06, deck + 0.18, 0.3], fg, 1, false);
    snow.box(m, [c - half - 0.06, deck + 0.18, 0], [c + half + 0.06, deck + 0.27, 0.32], SNOW, 3, false);
  }
  for (let f = 1; f < p.floors; f++) for (const x of shopBays(w)) kit.windows.add(m, x, 0.65 + 3.9 + 0.1 + (f - 1) * 2.95, 0.05, 1.05, 1.6, lit(0.5), Math.floor(r() * 900) + r(), p.trim);
  plain.box(m, [-w / 2, p.h - 0.4, 0], [w / 2, p.h, 0.32], p.trim, 1, false);
  snow.box(m, [-w / 2, p.h, -0.25], [w / 2, p.h + 0.1, 0.36], SNOW, 3);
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
  const floors = Math.max(1, Math.round((p.h - 1) / 3.3));
  for (let i = 0; i < n; i++)
    for (let f = 0; f < floors; f++) {
      if (!f && i === n >> 1) continue;
      kit.windows.add(m, ((i + 0.5) / n - 0.5) * w, 1.2 + f * 3.3, 0.04, 1.5, 1.7, f ? lit(0.5) : b.s ? 2 : lit(0.7), p.id + i * 1.3 + f * 7, p.trim);
    }
  const d = (((n >> 1) + 0.5) / n - 0.5) * w;
  plain.box(m, [d - 1.05, 0, 0], [d + 1.05, 2.95, 0.22], p.trim, 1, false);
  kit.windows.add(m, d, 0.14, 0.24, 1.6, 2.4, 2, p.id, p.trim);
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

function steeple(kit: Kit, m: THREE.Matrix4, h: number) {
  const { brick, plain, snow } = kit.batches;
  brick.box(m, [-2, 0, -3.6], [2, h + 6, 0.4], "#8f4034", 2.4);
  plain.box(m, [-2.15, h + 6, -3.75], [2.15, h + 6.35, 0.55], "#e6ddcd");
  plain.shape(cone(8), at(m, 0, h + 11.1, -1.6, [2.3, 9.5, 2.3], Math.PI / 8), "#4a5a78");
  snow.box(m, [-2.15, h + 6.35, -3.75], [2.15, h + 6.45, 0.55], SNOW, 3);
  plain.box(at(m, 0, h + 15.8, -1.6), [-0.06, 0, -0.06], [0.06, 1.5, 0.06], "#e8b84a");
  plain.box(at(m, 0, h + 15.8, -1.6), [-0.42, 0.85, -0.06], [0.42, 0.97, 0.06], "#e8b84a");
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    kit.bulbs.line(m, [[Math.cos(a) * 2.3, h + 6.5, -1.6 + Math.sin(a) * 2.3], [0, h + 15.8, -1.6]], "#ffd98a", { gap: 0.55, size: 0.5 });
  }
}
function churchFront(kit: Kit, m: THREE.Matrix4, p: Plan, b: Building) {
  steeple(kit, m, p.h);
  const { plain } = kit.batches;
  kit.windows.add(m, 0, p.h * 0.62, 0.43, 1.7, 3.6, 3, p.id, "#e6ddcd");
  plain.box(m, [-1.2, 0, 0.4], [1.2, 3.1, 0.55], "#e6ddcd", 1, false);
  for (const s of [-1, 1]) plain.box(m, [s * 0.5 - 0.47, 0.3, 0.5], [s * 0.5 + 0.47, 2.8, 0.62], "#8a1f2e", 1, false);
  for (let i = 0; i < 2; i++) plain.box(m, [-1.6, 0, 0.4], [1.6, 0.3 - i * 0.15, 1.2 + i * 0.35], MARBLE, 1, false);
  wreath(kit, at(m, -0.5, 1.8, 0.68, 0.3));
  wreath(kit, at(m, 0.5, 1.8, 0.68, 0.3));
  if (b.n) {
    const uv = hallSign(kit.painter, b.n);
    kit.batches.signs.quad(m, [-1.95, 3.3, 0.45], [1.95, 3.3, 0.45], [1.95, 3.79, 0.45], [-1.95, 3.79, 0.45], "#ffffff", uv);
  }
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
