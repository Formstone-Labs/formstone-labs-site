import * as THREE from "three";
import { projects, studio, vacancy } from "@/lib/content";
import { at, ball, cone, cyl, frame, ID, pick, seeded, torus, type V3 } from "./build";
import { dress, planOf, shell, trimmings, type Kit, type Plan } from "./houses";
import { ALONG, frontOf, lotOf, map, type Side } from "./map";
import { HOLIDAY } from "./materials";

/** Local frame of the lit block: x east along the street, z south across it. */
export const BLOCK = frame(0, 0, 0, -ALONG.z, ALONG.x);

type Yard = {
  kit: Kit;
  m: THREE.Matrix4;
  p: Plan;
  north: boolean;
  /** Width of the house, and how far the porch or bay comes out. */
  w: number;
  out: number;
  /** Middle of the yard, clear of the steps. */
  side: number;
  solid: (x: number, o: number, r: number) => void;
};

const homes = [...projects, studio, vacancy];
/** The ids of every building on the lit block. */
export const LIT = new Set([...map.lots.north, ...map.lots.south]);

export function dressHouses() {
  const r = seeded(1947);
  map.lots.north.forEach((id, i) => i && dress(id, { porch: 2.1, floors: 3, awning: null, trim: pick(r, ["#f6f0e6", "#f6f0e6", "#e6ddcd", "#2c5c52", "#7a3030"]) }));
  map.lots.south.forEach((id, i) => i && dress(id, { porch: 0, bay: 0.75, floors: 2, awning: null }));
  const at = (side: Side, index: number) => map.lots[side][index];
  for (const h of homes) {
    const id = at(h.house.side, h.house.index);
    const base = h.house.side === "north" ? { porch: 2.1, floors: 3, awning: null } : { porch: 0, bay: 0.75, floors: 2, awning: null };
    const look =
      h.id === studio.id
        ? { surface: "formstone" as const, tint: "#fff6ea", door: "#7a3030", trim: "#f6f0e6" }
        : h.id === vacancy.id
          ? { surface: "brick" as const, tint: "#7c5a58", dark: true, trim: "#a59c94", door: "#4a4048" }
          : h.id === "indicator-health"
            ? { surface: "siding" as const, tint: "#b9cfe6", trim: "#ffffff", door: "#1f3a8c" }
            : h.id === "lunchbox-league"
              ? { surface: "brick" as const, tint: "#a4503f", trim: "#fff3dc", door: "#138f86" }
              : h.id === "avhana-health"
                ? { surface: "formstone" as const, tint: "#eef2e6", trim: "#2c6a5c", door: "#1d6e4c" }
                : {};
    dress(id, { ...base, ...look });
  }
}

/** Lights along the roofline and down the corners. */
function outline({ kit, m, w, p }: Yard, colors: string | string[]) {
  const x = w / 2 - 0.09;
  kit.bulbs.line(m, [[-x, 0.8, 0.12], [-x, p.h - 0.02, 0.42], [x, p.h - 0.02, 0.42], [x, 0.8, 0.12]], colors, { gap: 0.24, size: 0.24 });
}
const swag = ({ kit, m, w }: Yard, y: number, o: number, colors: string | string[], dips = 3) => {
  const pts: V3[] = [];
  for (let i = 0; i <= dips * 8; i++) {
    const t = i / (dips * 8);
    pts.push([(t - 0.5) * (w - 0.3), y - Math.abs(Math.sin(t * dips * Math.PI)) * 0.3, o]);
  }
  kit.bulbs.line(m, pts, colors, { gap: 0.17, size: 0.22 });
};

/** One tier of a fir: a skirt of drooping branches with snow on the tips. */
const tier = (() => {
  let g: THREE.BufferGeometry | undefined;
  return () => {
    if (g) return g;
    const pos: number[] = [0, 1, 0];
    const idx: number[] = [];
    const n = 26;
    for (let ring = 1; ring <= 2; ring++)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832;
        const r = ring === 1 ? 0.55 : i % 2 ? 1 : 0.78;
        pos.push(Math.cos(a) * r, ring === 1 ? 0.42 : i % 2 ? -0.12 : 0.1, Math.sin(a) * r);
      }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      idx.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + n + i, 1 + j, 1 + n + j, 1 + n + i);
      idx.push(1 + n + i, 1 + n + j, 0);
    }
    g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
})();
const FIR = { deep: "#1b5636", tip: "#3b8258", snow: "#dfeaf2" };

export function tree(kit: Kit, m: THREE.Matrix4, h: number, colors: string | string[] = HOLIDAY, on?: number) {
  const { plain } = kit.batches;
  plain.shape(cyl(1, 10), at(m, 0, h * 0.06, 0, [h * 0.035, h * 0.14, h * 0.035]), "#4a3327");
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const r = h * 0.33 * (1 - i / (tiers + 0.35));
    plain.shape(tier(), at(m, 0, h * (0.13 + i * 0.165), 0, [r, h * 0.27, r], i * 0.7), (p) => (p.y < -0.05 ? FIR.snow : p.y < 0.2 ? FIR.tip : FIR.deep));
  }
  const list = Array.isArray(colors) ? colors : [colors];
  const n = Math.round(h * 34);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a = t * h * 11;
    const r = h * 0.325 * (1 - t) + 0.05;
    kit.bulbs.add(m, Math.cos(a) * r, h * (0.13 + t * 0.85), Math.sin(a) * r, list[i % list.length], 0.2, on);
  }
  star(kit, m, 0, h * 1.03, 0, 0.13 + h * 0.025, "#ffe9a0", on);
  kit.bulbs.add(m, 0, h * 1.03, 0, "#ffe9a0", 0.62, on);
}

function snowman(kit: Kit, m: THREE.Matrix4, scarf = "#d4213a") {
  const { plain } = kit.batches;
  for (const [y, r] of [[0.38, 0.42], [0.98, 0.31], [1.43, 0.225]]) plain.shape(ball(28), at(m, 0, y, 0, [r, r * 0.95, r]), "#f6f9ff");
  plain.shape(cone(12), at(m, 0, 1.43, 0.33, [0.036, 0.26, 0.036], 0, 0, Math.PI / 2), "#ff8420");
  plain.shape(cyl(1.05, 24), at(m, 0, 1.76, 0, [0.165, 0.28, 0.165]), "#1c1624");
  plain.shape(cyl(1, 28), at(m, 0, 1.63, 0, [0.28, 0.03, 0.28]), "#1c1624");
  plain.shape(cyl(1, 24), at(m, 0, 1.68, 0, [0.176, 0.06, 0.176]), scarf);
  plain.shape(torus(0.26, 26), at(m, 0, 1.23, 0, [0.21, 0.21, 0.24], 0, 0, Math.PI / 2), scarf);
  plain.box(at(m, 0.12, 1.22, 0.2, 1, 0.3, 0.1), [-0.05, -0.4, 0], [0.05, 0, 0.04], scarf);
  for (const s of [-1, 1]) {
    plain.shape(ball(10), at(m, s * 0.075, 1.5, 0.202, 0.024), "#15101c");
    plain.shape(cyl(0.6, 6), at(m, s * 0.5, 1.12, 0, [0.018, 0.55, 0.018], 0, -s * 1.05), "#4a3327");
  }
  for (let i = 0; i < 5; i++) plain.shape(ball(8), at(m, (i - 2) * 0.045, 1.355 + (i - 2) ** 2 * 0.011, 0.21, 0.013), "#15101c");
  for (const y of [0.92, 1.07]) plain.shape(ball(10), at(m, 0, y, 0.302, 0.026), "#15101c");
}

function candyCane(kit: Kit, m: THREE.Matrix4, h = 1.4) {
  const n = 46;
  const curve = (t: number): V3 => (t < 0.68 ? [0, (t / 0.68) * h, 0] : [0.22 - Math.cos(((t - 0.68) / 0.32) * Math.PI) * 0.22, h + Math.sin(((t - 0.68) / 0.32) * Math.PI) * 0.22, 0]);
  for (let i = 0; i < n; i++) kit.batches.plain.shape(ball(12), at(m, ...curve(i / (n - 1)), 0.068), i % 6 < 3 ? "#e3243c" : "#ffffff");
}

/** A tribute to the hubcap trees the late Jim Pollock made on this block. */
function hubcapTree(kit: Kit, m: THREE.Matrix4) {
  const { plain } = kit.batches;
  plain.shape(cyl(1, 12), at(m, 0, 1.75, 0, [0.05, 3.5, 0.05]), "#777788");
  for (let row = 0; row < 6; row++) {
    const count = 6 - row;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.5;
      const y = 0.55 + row * 0.5;
      const c = at(m, x, y, 0.08, 1, 0, 0, Math.PI / 2);
      plain.shape(cyl(0.9, 28), at(c, 0, 0, 0, [0.24, 0.05, 0.24]), row % 2 ? "#a9b3c8" : "#8e99b2");
      plain.shape(torus(0.12, 26), at(m, x, y, 0.105, 0.2), "#dfe5f2");
      for (let k = 0; k < 8; k++) plain.shape(ball(6), at(m, x + Math.cos(k * 0.785) * 0.12, y + Math.sin(k * 0.785) * 0.12, 0.108, [0.024, 0.024, 0.01]), "#39425c");
      plain.shape(ball(14), at(m, x, y, 0.11, [0.062, 0.062, 0.035]), "#f6f8ff");
      kit.bulbs.add(m, x + 0.25, y + 0.2, 0.14, HOLIDAY[(i + row) % 6], 0.26);
    }
  }
  star(kit, m, 0, 3.75, 0.08, 0.26, "#ffffff");
  kit.bulbs.add(m, 0, 3.75, 0.08, "#ffffff", 0.9);
}

function star(kit: Kit, m: THREE.Matrix4, x: number, y: number, o: number, r: number, color: string, on?: number) {
  const pts: V3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.42 : r;
    pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k, o]);
  }
  const gap = Math.max(0.06, r * 0.13);
  for (let i = 0; i < 10; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let k = 0; k < n; k++) kit.bulbs.add(m, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, o, color, 0.12 + r * 0.08, on);
  }
}

function crab(kit: Kit, m: THREE.Matrix4, x: number, y: number, o: number) {
  const k = 0.86;
  const b = (dx: number, dy: number) => [x + dx * k, y + dy * k, o] as V3;
  const red = "#ff4636";
  const fine = { gap: 0.115, size: 0.2 };
  const shell: V3[] = [];
  for (let i = 0; i <= 30; i++) shell.push(b(Math.cos((i / 30) * 6.2832) * 1.15, Math.sin((i / 30) * 6.2832) * 0.62));
  kit.bulbs.line(m, shell, red, fine);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) kit.bulbs.line(m, [b(s * 1.05, -0.1 - i * 0.18), b(s * 1.65, 0.05 - i * 0.28), b(s * 1.95, -0.45 - i * 0.26)], red, fine);
    kit.bulbs.line(m, [b(s * 0.95, 0.35), b(s * 1.6, 0.75), b(s * 1.35, 1.35), b(s * 1.75, 1.1), b(s * 1.9, 1.45)], red, fine);
    kit.bulbs.add(m, x + s * 0.27, y + 0.13, o + 0.02, "#ffffff", 0.42);
  }
  kit.bulbs.line(m, [b(-0.6, 0.72), b(0.6, 0.72)], "#ffffff", fine);
  kit.bulbs.line(m, [b(-0.5, 0.85), b(0.35, 1.7), b(0.5, 0.85)], "#36e07a", fine);
  kit.bulbs.add(m, x + 0.36, y + 1.52, o, "#ffffff", 0.6);
}

function menorah(kit: Kit, m: THREE.Matrix4, x: number, y: number, o: number) {
  const blue = "#4aa8ff";
  for (let i = 1; i <= 4; i++) kit.bulbs.ring(m, x, y + 1.35, o, i * 0.36, blue, Math.PI, Math.PI * 2, 0.12);
  kit.bulbs.line(m, [[x, y - 0.5, o], [x, y + 1.5, o]], blue, { gap: 0.12, size: 0.22 });
  kit.bulbs.line(m, [[x - 0.55, y - 0.5, o], [x + 0.55, y - 0.5, o]], blue, { gap: 0.12, size: 0.22 });
  for (let i = -4; i <= 4; i++) kit.bulbs.add(m, x + i * 0.36, y + (i ? 1.52 : 1.72), o, "#ffc46b", 0.52);
}

function marquee(kit: Kit, m: THREE.Matrix4, text: string, y: number, o: number, opts: { bg?: string; fg?: string; w?: number; h?: number } = {}) {
  const w = opts.w ?? 3.9;
  const h = opts.h ?? 0.86;
  const uv = kit.painter.sign(text, { bg: opts.bg, fg: opts.fg, w: 760, h: Math.round((760 * h) / w) });
  kit.batches.plain.box(m, [-w / 2 - 0.09, y - 0.09, o - 0.17], [w / 2 + 0.09, y + h + 0.09, o - 0.02], "#e8b84a");
  kit.batches.signs.quad(m, [-w / 2, y, o], [w / 2, y, o], [w / 2, y + h, o], [-w / 2, y + h, o], "#ffffff", uv);
  const [x, t, b] = [w / 2 + 0.045, y + h + 0.045, y - 0.045];
  kit.bulbs.line(m, [[-x, b, o], [x, b, o], [x, t, o], [-x, t, o], [-x, b, o]], "#ffd98a", { gap: 0.165, size: 0.19 });
}

const LOGO = ["#c4a67d", "#8b8178", "#a69882", "#9b9b82", "#b8a88a", "#7a7268"];

/** The project houses, each dressed for what it makes. */
const displays: Record<string, (y: Yard) => void> = {
  "lunchbox-league": (y) => {
    const { kit, m, side, solid } = y;
    outline(y, ["#ff3b4e", "#ffc93c"]);
    // A lunchbox big enough for a rowhouse.
    const { plain } = kit.batches;
    const b = at(m, side, 0.05, 3.15, 1, 0.16 * Math.sign(-side));
    const teal = "#17a59b";
    plain.box(b, [-0.98, 0, -0.38], [0.98, 0.88, 0.38], teal);
    plain.box(b, [-1.0, 0.86, -0.4], [1.0, 0.93, 0.4], "#fff6e4");
    // Barrel lid.
    for (let i = 0; i < 12; i++) {
      const [a0, a1] = [(i / 12) * Math.PI, ((i + 1) / 12) * Math.PI];
      plain.quad(b, [-0.98, 0.93 + Math.sin(a0) * 0.42, Math.cos(a0) * 0.38], [0.98, 0.93 + Math.sin(a0) * 0.42, Math.cos(a0) * 0.38], [0.98, 0.93 + Math.sin(a1) * 0.42, Math.cos(a1) * 0.38], [-0.98, 0.93 + Math.sin(a1) * 0.42, Math.cos(a1) * 0.38], teal);
      for (const s of [-1, 1]) {
        const p: V3 = [s * 0.98, 0.93, 0];
        const q: V3 = [s * 0.98, 0.93 + Math.sin(a0) * 0.42, Math.cos(a0) * 0.38];
        const u: V3 = [s * 0.98, 0.93 + Math.sin(a1) * 0.42, Math.cos(a1) * 0.38];
        if (s > 0) plain.quad(b, p, u, q, q, "#128c83");
        else plain.quad(b, p, q, u, u, "#128c83");
      }
    }
    plain.shape(torus(0.16, 24, Math.PI), at(b, 0, 1.33, 0, [0.3, 0.26, 0.3]), "#ffc93c");
    for (const s of [-1, 1]) plain.box(b, [s * 0.55 - 0.09, 0.76, 0.38], [s * 0.55 + 0.09, 1.02, 0.45], "#ffc93c");
    star(kit, b, 0, 0.43, 0.42, 0.3, "#ffe28a");
    kit.bulbs.line(b, [[-0.96, 0.05, 0.42], [0.96, 0.05, 0.42], [0.96, 0.82, 0.42], [-0.96, 0.82, 0.42], [-0.96, 0.05, 0.42]], "#ff5fa2", { gap: 0.16, size: 0.2 });
    const a = at(m, side + Math.sign(-side) * 1.42, 0.05, 3.45);
    plain.shape(ball(26), at(a, 0, 0.27, 0, [0.3, 0.27, 0.3]), "#dc2238");
    plain.shape(cyl(0.7, 8), at(a, 0.02, 0.57, 0, [0.022, 0.18, 0.022], 0, -0.25), "#4a3327");
    plain.shape(ball(12), at(a, 0.12, 0.6, 0, [0.11, 0.022, 0.055], 0, 0.35), "#3c9a4e");
    solid(side, 3.15, 1);
    marquee(kit, m, "Lunchbox League", 3.72, 2.3, { bg: "#c2313f" });
  },
  "indicator-health": (y) => {
    const { kit, m, side, solid, p } = y;
    outline(y, ["#3aa0ff", "#ffffff"]);
    // A pulse across the roofline, and a bar chart made of Christmas trees.
    const h = p.h + 0.75;
    kit.bulbs.line(m, [[-2, h, 0.3], [-0.95, h, 0.3], [-0.66, h + 0.35, 0.3], [-0.36, h - 0.35, 0.3], [0, h + 1.4, 0.3], [0.36, h - 0.55, 0.3], [0.66, h + 0.25, 0.3], [0.95, h, 0.3], [2, h, 0.3]], "#ff4a6a", { gap: 0.1, size: 0.3 });
    const s = -Math.sign(side);
    [0.85, 1.4, 2.05].forEach((t, i) => tree(kit, at(m, side + s * (i - 1) * 0.82, 0.05, 1.75), t, ["#3aa0ff", "#31e07a", "#ffc93c"][i]));
    solid(side, 1.75, 1.05);
    marquee(kit, m, "Indicator Health", 3.22, 0.98, { bg: "#26408f" });
  },
  "avhana-health": (y) => {
    const { kit, m, side, solid, p } = y;
    outline(y, ["#31e07a", "#ffffff"]);
    kit.bulbs.line(m, [[-1, p.h - 2.1, 0.45], [-0.25, p.h - 2.85, 0.45], [1.25, p.h - 0.95, 0.45]], "#31e07a", { gap: 0.1, size: 0.36 });
    // Realtor's sign.
    const { plain, signs } = kit.batches;
    const s = at(m, side - 0.25, 0.05, 3.2);
    plain.box(s, [-0.74, 0, -0.045], [-0.65, 1.9, 0.045], "#f6f0e6");
    plain.box(s, [-0.74, 1.72, -0.04], [1.08, 1.8, 0.04], "#f6f0e6");
    plain.shape(ball(12), at(s, -0.695, 1.94, 0, 0.065), "#f6f0e6");
    for (const x of [-0.42, 0.9]) plain.box(s, [x - 0.006, 1.58, -0.006], [x + 0.006, 1.72, 0.006], "#5a6070");
    const uv = kit.painter.paint(420, 290, (c, w, hh) => {
      c.fillStyle = "#fff6e4";
      c.fillRect(0, 0, w, hh);
      c.fillStyle = "#c2313f";
      c.fillRect(0, 0, w, 172);
      c.textAlign = "center";
      c.fillStyle = "#fff6e4";
      c.font = `400 136px ${kit.painter.fonts.deco}`;
      c.fillText("Sold", w / 2, 133, w - 40);
      c.fillStyle = "#2b1a2a";
      c.font = `700 47px ${kit.painter.fonts.sans}`;
      c.fillText("Amalgam Rx, 2021", w / 2, 248, w - 36);
    });
    for (const f of [s, at(s, 0.24 * 2, 0, 0, 1, Math.PI)]) signs.quad(f, [-0.52, 0.5, 0.02], [1.0, 0.5, 0.02], [1.0, 1.56, 0.02], [-0.52, 1.56, 0.02], "#ffffff", uv);
    solid(side - 0.1, 3.2, 0.7);
    marquee(kit, m, "Avhana Health", 3.72, 2.3, { bg: "#1b6b66" });
  },
  [studio.id]: (y) => {
    const { kit, m, side, solid, p } = y;
    outline(y, "#ffd98a");
    // The logo, as nine panes with six of them lit.
    const { glow, plain } = kit.batches;
    const c = 0.86;
    const h = p.h + 0.15;
    plain.box(m, [-1.47, h, -0.5], [1.47, h + 2.9, -0.3], "#2b1a2a");
    for (const s of [-1, 1]) plain.box(m, [s * 1.2 - 0.05, h - 0.2, -1.4], [s * 1.2 + 0.05, h + 2, -0.5], "#4a4048");
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [0, 2]].forEach(([x, q], i) => {
      const x0 = -1.38 + x * (c + 0.09);
      const y0 = h + 1.98 - q * (c + 0.09);
      glow.box(m, [x0, y0, -0.3], [x0 + c, y0 + c, -0.2], new THREE.Color(LOGO[i]).multiplyScalar(1.25));
      kit.bulbs.line(m, [[x0, y0, -0.17], [x0 + c, y0, -0.17], [x0 + c, y0 + c, -0.17], [x0, y0 + c, -0.17], [x0, y0, -0.17]], "#ffdca0", { gap: 0.145, size: 0.18 });
    });
    tree(kit, at(m, side, 0.05, 3.2), 2.3, ["#ffd98a", "#ff5fa2"]);
    solid(side, 3.2, 0.6);
    marquee(kit, m, studio.name, 3.72, 2.3, { bg: "#7a3030", fg: "#ffe2a8" });
  },
  [vacancy.id]: ({ kit, m, side, solid }) => {
    const { plain, signs } = kit.batches;
    const s = at(m, side, 0.05, 1.7);
    for (const x of [-1, 1]) plain.box(s, [x * 0.86 - 0.04, 0, -0.05], [x * 0.86 + 0.04, 1.75, 0.05], "#f6f0e6");
    const uv = kit.painter.paint(420, 248, (c) => {
      c.scale(0.75, 0.75);
      const [w, h] = [560, 330];
      c.fillStyle = "#ffc93c";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "#2b1a2a";
      c.lineWidth = 8;
      c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = "#2b1a2a";
      c.textAlign = "center";
      c.font = `400 92px ${kit.painter.fonts.deco}`;
      c.fillText("Your project", w / 2, 112, w - 56);
      c.fillText("here", w / 2, 192, w - 56);
      c.font = `400 78px ${kit.painter.fonts.script}`;
      c.fillText("inquire within, hon", w / 2, 280, w - 60);
    });
    plain.box(s, [-0.98, 0.6, -0.02], [0.98, 1.76, 0.05], "#2b1a2a");
    signs.quad(s, [-0.95, 0.63, 0.06], [0.95, 0.63, 0.06], [0.95, 1.73, 0.06], [-0.95, 1.73, 0.06], "#ffffff", uv);
    // One bulb, so you can read it.
    kit.bulbs.add(s, 0, 2, 0.2, "#ffe2b0", 0.8);
    solid(side, 1.7, 0.9);
  },
};

/** The 700 block. Porches on the north side and bay windows on the south, as in life. */
export function thirtyFourthStreet(kit: Kit) {
  const r = seeded(1948);
  const names = new Map(homes.map((p) => [p.house.side + p.house.index, p.id]));
  let theme = 0;
  for (const side of ["north", "south"] as const) {
    const north = side === "north";
    map.lots[side].forEach((lot, i) => {
      const f = frontOf(lotOf({ side, index: i }));
      const m = frame(f.x, 0, f.z, f.nx, f.nz);
      const p = planOf(lot);
      shell(kit, lot);
      trimmings(kit, lot);
      const wide = f.w > 8;
      const y: Yard = {
        kit, m, p, north, w: f.w,
        out: north ? p.porch : (p.bay ?? 0),
        side: -p.flip * (north ? 0.95 : 0.78),
        solid: (x, o, rad) => {
          const e = m.elements;
          kit.solids.post(e[0] * x + e[8] * o + e[12], e[2] * x + e[10] * o + e[14], rad);
        },
      };
      const id = names.get(side + i);
      if (id) {
        const show = displays[id];
        if (show) return show(y);
        // A project without a display of its own still gets its name in lights.
        outline(y, HOLIDAY);
        return marquee(kit, m, projects.find((q) => q.id === id)!.name, north ? 3.72 : 3.22, north ? 2.3 : 0.98);
      }
      const pair = pick(r, [HOLIDAY, ["#ff3b4e", "#31e07a"], ["#ff3b4e", "#ffffff"], ["#ffd98a"], ["#3aa0ff", "#ffffff"], ["#ff5fa2", "#31e07a"]]);
      outline(y, pair);
      if (wide) {
        for (let k = 1; k < p.floors + 1; k++) swag(y, k * 3 + 0.5, 0.3, k % 2 ? HOLIDAY : ["#ffd98a"], 7);
        const n = Math.floor(f.w / 5.2);
        for (let k = 0; k < n; k++) {
          const x = ((k + 0.5) / n - 0.5) * f.w;
          star(kit, m, x, p.h + 0.9, 0.2, 0.75, ["#ffe28a", "#ff5fa2", "#3aa0ff"][k % 3]);
          if (north && Math.abs(x) > 2) {
            if (k % 2) snowman(kit, at(m, x, 0.05, 1.3), pick(r, ["#d4213a", "#1f8a5c"]));
            else tree(kit, at(m, x, 0.05, 1.3), 2, HOLIDAY);
            y.solid(x, 1.3, 0.55);
          }
        }
        return;
      }
      if (north) swag(y, 3.38, 2.26, pick(r, [HOLIDAY, ["#ffd98a"], ["#ff5fa2"]]));
      else swag(y, 3.5, 0.82, pair, 2);
      const o = north ? 3.15 : 1.75;
      const up = north ? 6.6 : p.h + 0.9;
      const face = north ? 0.5 : 0.35;
      const s = y.side;
      const yard = (dx: number) => at(m, dx, 0.05, o);
      switch (theme++ % 11) {
        case 0:
          if (north) hubcapTree(kit, at(m, s, 0.05, o + 0.1, 0.72));
          else hubcapTree(kit, at(m, s, 0.05, o, 0.62));
          y.solid(s, o, 0.8);
          break;
        case 1:
          snowman(kit, yard(s));
          snowman(kit, at(yard(s), -Math.sign(s) * -0.72, 0, 0.12, 0.62), "#1f8a5c");
          y.solid(s, o, 0.62);
          break;
        case 2:
          star(kit, m, 0, up + (north ? 0.6 : 0.4), face, 1.15, "#ffe28a");
          star(kit, m, 0, up + (north ? 0.6 : 0.4), face, 0.7, "#ff5fa2");
          tree(kit, yard(s), 1.9);
          y.solid(s, o, 0.55);
          break;
        case 3:
          crab(kit, m, 0, north ? 6.3 : p.h + 0.85, face);
          candyCane(kit, yard(s - 0.5));
          candyCane(kit, yard(s + 0.35));
          break;
        case 4:
          for (let k = 0; k < 3; k++) candyCane(kit, yard(s - 0.75 + k * 0.62), 0.95 + (k % 2) * 0.45);
          break;
        case 5:
          menorah(kit, m, 0, north ? 5.5 : p.h + 0.6, face);
          break;
        case 6: {
          const cy = north ? 6.9 : p.h + 1.25;
          kit.bulbs.ring(m, 0, cy, face, 1.15, "#ffffff", 0, Math.PI * 2, 0.11);
          kit.bulbs.line(m, [[0, cy + 1.15, face], [0, cy - 1.15, face]], "#ffffff", { gap: 0.12, size: 0.22 });
          for (const q of [-1, 1]) kit.bulbs.line(m, [[0, cy, face], [q * 0.81, cy - 0.81, face]], "#ffffff", { gap: 0.12, size: 0.22 });
          tree(kit, yard(s), 1.7, "#ffffff");
          y.solid(s, o, 0.5);
          break;
        }
        case 7:
          for (let k = 0; k < 5; k++) {
            const [x, yy] = [(k - 2) * 0.76, up + (k % 2) * 0.62];
            kit.bulbs.ring(m, x, yy, face, 0.28, HOLIDAY[k], 0, Math.PI * 2, 0.09);
            kit.bulbs.add(m, x, yy + 0.35, face, "#ffe9a0", 0.24);
          }
          snowman(kit, yard(s));
          y.solid(s, o, 0.5);
          break;
        case 8:
          for (let q = north ? 4.1 : 3.9; q < p.h - 0.6; q += 0.42) kit.bulbs.line(m, [[-1.95, q, north ? 0.32 : 0.85], [1.95, q, north ? 0.32 : 0.85]], pair, { gap: 0.3, size: 0.2 });
          break;
        case 9:
          tree(kit, yard(s - 0.55), 2.2, ["#ff5fa2"]);
          tree(kit, yard(s + 0.6), 1.4, ["#3aa0ff"]);
          y.solid(s, o, 0.9);
          break;
        default:
          marquee(kit, m, pick(r, ["Merry Christmas, hon", "Peace on 34th", "Santa parks here"]), north ? 3.72 : 3.22, north ? 2.3 : 0.98, { bg: "#1f5a3d", w: 3.7, h: 0.72 });
      }
    });
  }

  // Strings of lights from roof to roof.
  for (let i = 0; i <= 26; i++) {
    const x = -44 + i * 3.7;
    const pts: V3[] = [];
    const skew = i % 3 === 2 ? 3.7 : 0;
    for (let k = 0; k <= 22; k++) {
      const t = k / 22;
      pts.push([x + t * skew, 9.9 - 2.6 * t - Math.sin(t * Math.PI) * 1.25, -11.4 + 21.2 * t]);
    }
    kit.bulbs.line(BLOCK, pts, i % 4 === 1 ? ["#ffd98a"] : HOLIDAY, { gap: 0.36, size: 0.28 });
  }
  // The gateway, for people coming up from Chestnut.
  for (const [x, turn] of [[-51, Math.PI], [52.5, 0]] as const) {
    const g = at(BLOCK, x, 0, 0, 1, turn + Math.PI / 2);
    for (const s of [-1, 1]) {
      kit.batches.plain.shape(cyl(1, 14), at(g, s * 6, 3, 0, [0.12, 6, 0.12]), "#c2313f");
      for (let k = 0; k < 6; k++) kit.batches.plain.shape(torus(0.32, 18), at(g, s * 6, 0.6 + k * 0.95, 0, 0.12, 0, 0.35, Math.PI / 2), "#fff6e4");
      kit.solids.post(g.elements[0] * s * 6 + g.elements[12], g.elements[2] * s * 6 + g.elements[14], 0.25);
      kit.bulbs.add(g, s * 6, 6.2, 0, "#ffe9a0", 1.1, -100);
    }
    const arc = (y: number): V3[] => Array.from({ length: 31 }, (_, k) => [-6 + k * 0.4, y + Math.sin((k / 30) * Math.PI) * 1.35, 0]);
    kit.bulbs.line(g, arc(6), HOLIDAY, { gap: 0.2, size: 0.26 });
    for (let k = 0; k <= 30; k++) kit.batches.plain.shape(ball(8), at(g, ...arc(5.95)[k], [0.22, 0.07, 0.07], 0, Math.cos((k / 30) * Math.PI) * 0.33), "#1f5a3d");
    marquee(kit, g, "Merry Christmas, hon", 5.75, 0.12, { bg: "#a8202f", fg: "#fff1d0", w: 6.4, h: 1.05 });
    const back = at(g, 0, 0, 0, 1, Math.PI);
    marquee(kit, back, "Merry Christmas, hon", 5.75, 0.12, { bg: "#a8202f", fg: "#fff1d0", w: 6.4, h: 1.05 });
  }
}

/** The New Year's pole at the Keswick end. */
export function ballPole(kit: Kit, p: { x: number; z: number }) {
  const m = at(ID, p.x, 0, p.z);
  const { plain } = kit.batches;
  plain.shape(cyl(0.6, 16), at(m, 0, 6.5, 0, [0.13, 13, 0.13]), "#d9deea");
  plain.box(m, [-0.62, 0, -0.62], [0.62, 0.42, 0.62], "#7a3030");
  plain.box(m, [-0.5, 0.42, -0.5], [0.5, 0.56, 0.5], "#f6f0e6");
  plain.shape(ball(14), at(m, 0, 13.05, 0, 0.16), "#e8b84a");
  kit.solids.post(p.x, p.z, 0.75);
}
