import * as THREE from "three";
import { rooms, guests } from "@/lib/rooms";
import { at, ball, Batch, cone, cyl, ID, pick, seeded, torus, type V3 } from "./build";
import { Figure } from "./figures";
import { Interior, ROOM } from "./interior";
import { Bulbs, HOLIDAY, type Materials, type SignPainter } from "./materials";

export type RoomEvents = {
  /** Open the game that goes with this room. */
  play(id: string): void;
  say(who: string, text: string): void;
  leave(): void;
  still: boolean;
};
type Person = { figure: Figure; x: number; z: number; name: string };
export type Room = Interior & { people: Person[] };

const ease = (t: number) => t * t * (3 - 2 * t);

/** Repeating finishes. */
const checks = (a: string, b: string) => (c: CanvasRenderingContext2D, w: number) => {
  const r = seeded(3);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      c.fillStyle = (i + j) % 2 ? a : b;
      c.fillRect((i * w) / 4, (j * w) / 4, w / 4, w / 4);
    }
  for (let i = 0; i < 900; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.07)";
    c.fillRect(r() * w, r() * w, 2 + r() * 16, 1 + r() * 2);
  }
  c.strokeStyle = "rgba(20,10,20,.3)";
  c.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    c.strokeRect((i * w) / 4, 0, w / 4, w);
    c.strokeRect(0, (i * w) / 4, w, w / 4);
  }
};
const planks = (base: string, n = 12) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  const r = seeded(17);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  const s = w / n;
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? "30,12,4" : "255,214,160"},${r() * 0.2})`;
    c.fillRect(i * s, 0, s, h);
    for (let k = 0; k < 26; k++) {
      c.strokeStyle = `rgba(40,16,6,${0.05 + r() * 0.13})`;
      c.lineWidth = 0.6 + r() * 1.4;
      const x = i * s + r() * s;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + (r() - 0.5) * 7, h * 0.3, x + (r() - 0.5) * 7, h * 0.7, x, h);
      c.stroke();
    }
    c.fillStyle = "rgba(20,8,4,.6)";
    c.fillRect(i * s, 0, 2, h);
    c.fillRect(i * s, r() * h, s, 2);
  }
};
const knotty = (c: CanvasRenderingContext2D, w: number, h: number) => {
  planks("#a8672f", 8)(c, w, h);
  const r = seeded(6);
  for (let i = 0; i < 34; i++) {
    const [x, y, q] = [r() * w, r() * h, 3 + r() * 6];
    for (let k = 3; k >= 0; k--) {
      c.fillStyle = ["#3b1a0a", "#6e3a17", "#8b5022", "#99591f"][k];
      c.globalAlpha = k ? 0.55 : 0.9;
      c.beginPath();
      c.ellipse(x, y, q * (0.4 + k * 0.25), q * (0.6 + k * 0.5), 0, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
};
const damask = (bg: string, fg: string, dot: string) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  for (const [ox, oy] of [[0, 0], [w / 2, h / 2], [w, 0], [0, h], [w, h]]) {
    c.save();
    c.translate(ox, oy);
    c.fillStyle = fg;
    for (let k = 0; k < 4; k++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(w * 0.13, -h * 0.05, w * 0.12, -h * 0.17, 0, -h * 0.23);
      c.bezierCurveTo(-w * 0.12, -h * 0.17, -w * 0.13, -h * 0.05, 0, 0);
      c.fill();
    }
    c.fillStyle = dot;
    c.beginPath();
    c.arc(0, 0, w * 0.045, 0, 7);
    c.fill();
    c.restore();
  }
  c.fillStyle = dot;
  for (const [x, y] of [[0.5, 0], [0, 0.5], [0.5, 1], [1, 0.5]]) {
    c.beginPath();
    c.arc(x * w, y * h, w * 0.02, 0, 7);
    c.fill();
  }
};
const stripes = (a: string, b: string, line: string) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  for (let i = 0; i < 6; i++) {
    c.fillStyle = i % 2 ? a : b;
    c.fillRect((i * w) / 6, 0, w / 6, h);
    c.fillStyle = line;
    c.fillRect((i * w) / 6 - 1, 0, 3, h);
  }
};
const page = (c: CanvasRenderingContext2D, w: number, h: number, bg = "#fbf6ec") => {
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
};
const words = (c: CanvasRenderingContext2D, font: string, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 400) => {
  c.font = `${weight} ${size}px ${font}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(text, x, y);
};
/** Handwriting nobody can read. */
const scrawl = (c: CanvasRenderingContext2D, x: number, y: number, w: number, rows: number, gap: number, color: string, seed = 1) => {
  const r = seeded(seed);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1, gap * 0.12);
  for (let i = 0; i < rows; i++) {
    c.beginPath();
    const end = x + w * (0.5 + r() * 0.5);
    for (let q = x; q < end; q += gap * 0.4) c.lineTo(q, y + i * gap + (r() - 0.5) * gap * 0.4);
    c.stroke();
  }
};

type Set = (room: Interior, e: RoomEvents) => { host?: { x: number; z: number; ry: number }; game: { x: number; z: number; r?: number }; looks: Record<string, { x: number; z: number; r?: number }> };

// ---- Avhana Health: a front parlor somebody turned into a doctor's office ----
const doctor: Set = (o) => {
  const F = o.painter.fonts;
  o.shell({ wall: o.skin(256, damask("#a8cfbd", "#8fbeaa", "#f3ead2")), tile: 0.62, floor: o.skin(512, checks("#f2ead6", "#2c6a5c"), { polish: 0.42, shine: [60, 0.3] }), dado: "#e9f0e2" });
  o.pendant(0, -0.4, "#1d6e4c");
  o.light(-2.4, 2.1, -3.4, "#ffd9a8", 5, 6);
  o.light(2.4, 1.9, 2.4, "#ffcf9a", 4, 6);
  o.light(1.9, 1.5, -3.2, "#9fe8c8", 2.2, 3.2);
  // The exam table, with the paper that never tears where you want it.
  const b = o.plain();
  o.box(-2.95, 0.12, -3.2, -2.15, 0.62, -1.3, "#cfd8d2", true);
  for (let i = 0; i < 3; i++) o.box(-2.15, 0.17, -3.12 + i * 0.62, -2.135, 0.57, -2.58 + i * 0.62, "#e6ece6");
  for (let i = 0; i < 3; i++) b.shape(cyl(1, 8), at(ID, -2.12, 0.45, -2.85 + i * 0.62, [0.012, 0.16, 0.012], 0, 0, Math.PI / 2), "#8c949c");
  o.part("in").on(o.mats.car).box(ID, [-2.98, 0.62, -3.24], [-2.12, 0.76, -1.26], "#1d6e4c");
  o.part("in").on(o.mats.car).box(at(ID, -2.55, 0.79, -3.02, 1, 0, 0, 0.42), [-0.42, 0, -0.32], [0.42, 0.11, 0.28], "#1d6e4c");
  o.box(-2.8, 0.76, -2.75, -2.3, 0.766, -1.24, "#fffdf6");
  o.box(-2.8, 0.2, -1.25, -2.3, 0.766, -1.235, "#fffdf6");
  // Desk and the computer.
  o.table(1.9, -3.75, 2, 0.85, "#8a4a26", "#5f3018");
  o.box(1.05, 0.05, -4.1, 1.45, 0.7, -3.4, "#7a4020");
  for (let i = 0; i < 3; i++) o.box(1.08, 0.1 + i * 0.2, -3.4, 1.42, 0.27 + i * 0.2, -3.385, "#94562e");
  const pc = at(ID, 1.95, 0.76, -3.95);
  b.box(pc, [-0.3, 0, -0.18], [0.3, 0.05, 0.2], "#d8cfb8");
  b.box(pc, [-0.36, 0.07, -0.26], [0.36, 0.66, 0.2], "#e2d9c2");
  b.box(pc, [-0.31, 0.13, 0.2], [0.31, 0.61, 0.215], "#2a2630");
  b.box(at(ID, 1.95, 0.76, -3.55), [-0.27, 0, -0.09], [0.27, 0.03, 0.09], "#d8cfb8");
  for (let i = 0; i < 4; i++) for (let k = 0; k < 12; k++) b.box(at(ID, 1.95 - 0.245 + k * 0.041, 0.79, -3.61 + i * 0.038), [0, 0, 0], [0.034, 0.012, 0.03], "#f4eedd");
  const screen = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const q = new Batch();
    q.quad(pc, [-0.29, 0.15, 0.218], [0.29, 0.15, 0.218], [0.29, 0.59, 0.218], [-0.29, 0.59, 0.218], "#ffffff", o.painter.paint(320, 240, draw));
    return new THREE.Mesh(q.geometry(), o.screen);
  };
  const before = screen((c, w, h) => {
    page(c, w, h, "#0d2b22");
    words(c, F.sans, "Loretta, 66", 18, 24, 22, "#a8ffd0", "left", 700);
    scrawl(c, 18, 58, w - 40, 11, 16, "#4fae85", 4);
  });
  const after = screen((c, w, h) => {
    page(c, w, h, "#f3f8f2");
    c.fillStyle = "#1d6e4c";
    c.fillRect(0, 0, w, 44);
    words(c, F.sans, "Due for Loretta", 16, 24, 24, "#ffffff", "left", 700);
    ["Colon screening", "Bone density", "Lung scan"].forEach((t, i) => {
      c.fillStyle = "#1fae6a";
      c.fillRect(18, 64 + i * 56, 34, 34);
      words(c, F.sans, "✓", 35, 82 + i * 56, 28, "#ffffff", "center", 700);
      words(c, F.sans, t, 66, 82 + i * 56, 25, "#20352c", "left", 700);
    });
  });
  after.visible = false;
  o.add(before, after);
  o.chair(1.35, -2.95, Math.PI + 0.3, "#1d6e4c");
  o.lamp(2.72, 0.76, -3.8, "#ffd9a0", 3);
  // The binders. All of them.
  o.box(2.62, 0, 0.2, 3.08, 2.1, 2.1, "#7a4020", true, "e");
  const r = seeded(12);
  for (let s = 0; s < 4; s++) {
    o.box(2.6, 0.1 + s * 0.5, 0.24, 2.66, 0.13 + s * 0.5, 2.06, "#94562e", false, "e");
    for (let z = 0.26; z < 1.95; ) {
      const [t, h] = [0.06 + r() * 0.07, 0.34 + r() * 0.09];
      const color = pick(r, ["#c2313f", "#26408f", "#f4f1ea", "#e0a021", "#2f6b46", "#2b1a2a", "#1fa39a"]);
      o.box(2.55, 0.13 + s * 0.5, z, 2.7, 0.13 + s * 0.5 + h, z + t, color, false, "e");
      o.box(2.545, 0.13 + s * 0.5 + h * 0.55, z + 0.012, 2.552, 0.13 + s * 0.5 + h * 0.85, z + t - 0.012, "#fffdf6", false, "e");
      z += t + 0.006;
    }
  }
  for (let i = 0; i < 9; i++) b.box(at(ID, 2.45, i * 0.085, -0.25, 1, (r() - 0.5) * 0.5), [-0.17, 0, -0.14], [0.17, 0.08, 0.14], ["#c2313f", "#f4f1ea", "#26408f", "#e0a021"][i % 4]);
  o.solids.circles.push({ x: 2.45, z: -0.25, r: 0.2 });
  // Eye chart.
  o.picture("n", -0.25, 1.72, 0.72, 1.05, (c, w, h) => {
    page(c, w, h);
    [["B", 0.24], ["A L", 0.17], ["T I M", 0.125], ["O R E", 0.1], ["M E R R Y", 0.075], ["C H R I S T M A S", 0.05], ["H O N", 0.036]].reduce((y, [t, k]) => {
      words(c, F.deco, t as string, w / 2, y + h * (k as number) * 0.55, h * (k as number), "#1a1420");
      return y + h * (k as number) + h * 0.024;
    }, h * 0.035);
  }, "#f6efe2");
  // The clipping.
  o.picture("w", 0.55, 1.75, 1.05, 0.8, (c, w, h) => {
    page(c, w, h, "#efe5cc");
    words(c, F.deco, "Hampden health startup sold", w / 2, h * 0.14, h * 0.115, "#2b1a2a");
    c.fillStyle = "#2b1a2a";
    c.fillRect(w * 0.05, h * 0.24, w * 0.9, 2);
    c.fillStyle = "#9fb8a8";
    c.fillRect(w * 0.06, h * 0.31, w * 0.42, h * 0.4);
    c.fillStyle = "#7a3030";
    for (let i = 0; i < 4; i++) c.fillRect(w * (0.08 + i * 0.1), h * (0.45 - (i % 2) * 0.04), w * 0.085, h * 0.26);
    c.fillStyle = "#ffd98a";
    for (let i = 0; i < 8; i++) c.fillRect(w * (0.095 + (i % 4) * 0.1), h * (0.49 + Math.floor(i / 4) * 0.1), w * 0.025, h * 0.05);
    scrawl(c, w * 0.54, h * 0.34, w * 0.4, 9, h * 0.065, "#5a4a44", 8);
    scrawl(c, w * 0.06, h * 0.78, w * 0.4, 3, h * 0.065, "#5a4a44", 9);
  }, "#2b1a2a");
  o.picture("e", -1.7, 1.75, 0.62, 0.8, (c, w, h) => {
    page(c, w, h, "#1d6e4c");
    words(c, F.script, "Say", w / 2, h * 0.22, h * 0.15, "#ffe9b0");
    words(c, F.deco, "“Ahhh”", w / 2, h * 0.47, h * 0.18, "#fff6e4");
    words(c, F.script, "not “Aw, hon”", w / 2, h * 0.76, h * 0.12, "#ffb0cf");
  });
  // A scale, and a skeleton who has been here a while.
  const s = at(ID, -2.65, 0, -0.55);
  b.box(s, [-0.2, 0, -0.25], [0.2, 0.09, 0.25], "#e6ece6");
  b.box(s, [-0.04, 0.09, -0.2], [0.04, 1.45, -0.14], "#cfd8d2");
  b.box(s, [-0.26, 1.4, -0.22], [0.26, 1.47, -0.12], "#e6ece6");
  o.solids.circles.push({ x: -2.65, z: -0.55, r: 0.28 });
  bones(o, -2.55, 2.5, 1.05);
  o.tree(2.45, 3.4, 1.75);
  o.present(1.75, 0, 3.6, 0.36, "#1d6e4c", "#ffd98a", 0.4);
  o.front("#1d6e4c", () => {});
  o.garland("n", o.against("n", 0, 2.62), [[-3, 0, 0.1], [-1.5, 0, 0.1], [0, 0, 0.1], [1.5, 0, 0.1], [3, 0, 0.1]]);
  o.rug(-0.2, 1, 2.2, 1.5, ["#7a3030", "#efe2c6", "#1d6e4c", "#7a3030"], true);
  o.onFinish = () => {
    before.visible = false;
    after.visible = true;
  };
  return { host: { x: -1.5, z: -2.1, ry: 0.5 }, game: { x: 1.9, z: -2.8, r: 1.2 }, looks: { binders: { x: 2.1, z: 1.2 }, paper: { x: -2.5, z: 0.6 }, chart: { x: -0.25, z: -3.7 } } };
};

function bones(o: Interior, x: number, z: number, ry: number) {
  const m = at(ID, x, 0, z, 1, ry);
  const b = o.plain();
  const c = "#f1ead6";
  b.shape(cyl(1, 8), at(m, 0, 0.9, -0.1, [0.012, 1.7, 0.012]), "#4a4050");
  b.shape(cyl(1, 20), at(m, 0, 0.02, -0.1, [0.2, 0.04, 0.2]), "#4a4050");
  for (let i = 0; i < 12; i++) b.shape(cyl(1, 8), at(m, 0, 0.92 + i * 0.043, -0.02, [0.028, 0.032, 0.028]), c);
  for (let i = 0; i < 7; i++) b.shape(torus(0.1, 20), at(m, 0, 1.1 + i * 0.042, 0.02, [0.13 - Math.abs(i - 3) * 0.009, 0.1, 0.1], 0, 0, Math.PI / 2 - 0.25), c);
  b.shape(ball(18), at(m, 0, 1.6, 0, [0.1, 0.12, 0.115]), c);
  b.box(m, [-0.055, 1.47, 0], [0.055, 1.53, 0.1], c);
  for (const s of [-1, 1]) {
    b.shape(ball(10), at(m, s * 0.042, 1.605, 0.092, [0.028, 0.032, 0.03]), "#241a28");
    b.shape(ball(10), at(m, s * 0.08, 0.9, 0, [0.085, 0.07, 0.045], 0, s * 0.4), c);
    b.shape(cyl(1, 8), at(m, s * 0.09, 0.67, 0, [0.017, 0.4, 0.017]), c);
    b.shape(cyl(1, 8), at(m, s * 0.09, 0.27, 0, [0.014, 0.38, 0.014]), c);
    b.shape(ball(8), at(m, s * 0.09, 0.05, 0.04, [0.035, 0.025, 0.08]), c);
    for (const y of [0.47, 0.88]) b.shape(ball(8), at(m, s * 0.09, y, 0, 0.026), c);
    b.shape(cyl(1, 8), at(m, s * 0.09, 1.38, 0, [0.012, 0.17, 0.012], 0, Math.PI / 2), c);
    b.shape(cyl(1, 8), at(m, s * 0.2, 1.23, 0, [0.013, 0.3, 0.013], 0, s * 0.12), c);
    b.shape(cyl(1, 8), at(m, s * 0.235, 0.94, 0.04, [0.011, 0.28, 0.011], 0, s * 0.1, -0.3), c);
  }
  // Somebody gave him a hat.
  b.shape(cone(20), at(m, 0.02, 1.83, -0.01, [0.115, 0.28, 0.115], 0, -0.16), "#c2313f");
  b.shape(torus(0.24, 24), at(m, 0, 1.695, 0, [0.105, 0.105, 0.13], 0, 0, Math.PI / 2), "#fffaf0");
  b.shape(ball(10), at(m, 0.05, 1.97, -0.01, 0.038), "#fffaf0");
  o.solids.circles.push({ x, z, r: 0.25 });
}

// ---- Indicator Health: a club basement full of paper ----
const den: Set = (o, e) => {
  const F = o.painter.fonts;
  const pine = o.skin(512, knotty, { shine: [40, 0.16] });
  o.shell({ wall: pine, tile: 1.5, floor: o.skin(512, checks("#22356b", "#e8dfcc"), { polish: 0.4, shine: [60, 0.3] }), trim: "#6e3a17", ceiling: "#e2d6bf" });
  o.pendant(0, -1.35, "#1f3a8c", 0.42, 12);
  o.light(2.2, 2.1, 1.8, "#ffbf80", 5, 6);
  o.light(-2.1, 2, -3.4, "#ff9ac4", 3.4, 4.5);
  o.light(-2.3, 1.9, 2, "#ffcf9a", 4, 5);
  const b = o.plain();
  // The table and the pile.
  o.table(0, -1.5, 2.3, 1.15, "#8a4a26", "#5f3018");
  // The board on the back wall: dark until the pile is sorted.
  const M = o.against("n", 0.55, 1.72);
  o.plain("n").box(M, [-1.4, -0.72, 0], [1.4, 0.72, 0.07], "#3a2010");
  const board = (draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const q = new Batch();
    q.quad(M, [-1.32, -0.64, 0.075], [1.32, -0.64, 0.075], [1.32, 0.64, 0.075], [-1.32, 0.64, 0.075], "#ffffff", o.painter.paint(900, 436, draw));
    return new THREE.Mesh(q.geometry(), o.screen);
  };
  const off = board((c, w, h) => {
    page(c, w, h, "#141b33");
    words(c, F.deco, "Who needs a call?", w / 2, h * 0.18, h * 0.13, "#54608c");
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = "#323d66";
      c.lineWidth = 4;
      c.strokeRect(w * 0.06, h * (0.32 + i * 0.215), w * 0.88, h * 0.17);
      words(c, F.deco, "?", w * 0.5, h * (0.41 + i * 0.215), h * 0.12, "#3c4874");
    }
  });
  const on = board((c, w, h) => {
    page(c, w, h, "#141b33");
    words(c, F.deco, "Call today", w / 2, h * 0.17, h * 0.14, "#ffc93c");
    [["Dolores S.", "Sugar’s high, and nobody has seen her in two years"], ["Earl K.", "Back from the hospital, no visit booked"], ["Wanda P.", "Blood thinner, and no test since June"]].forEach(([n, t], i) => {
      c.fillStyle = "#24305c";
      c.fillRect(w * 0.05, h * (0.31 + i * 0.22), w * 0.9, h * 0.185);
      c.fillStyle = ["#ff5fa2", "#ffc93c", "#26d0c0"][i];
      c.fillRect(w * 0.05, h * (0.31 + i * 0.22), w * 0.018, h * 0.185);
      words(c, F.sans, n, w * 0.09, h * (0.363 + i * 0.22), h * 0.078, "#ffffff", "left", 700);
      words(c, F.sans, t, w * 0.09, h * (0.443 + i * 0.22), h * 0.056, "#b9c6ee", "left", 500);
    });
  });
  on.visible = false;
  o.add(off, on);
  const frame = new Bulbs();
  frame.line(M, [[-1.38, -0.7, 0.1], [1.38, -0.7, 0.1], [1.38, 0.7, 0.1], [-1.38, 0.7, 0.1], [-1.38, -0.7, 0.1]], ["#ffd98a", "#ff5fa2"], { gap: 0.13, size: 0.17 });
  const lights = o.lights(frame);
  lights.visible = false;
  o.add(lights);
  // Filing cabinets along the west wall.
  for (let i = 0; i < 4; i++) {
    const z = -3.6 + i * 0.56;
    o.box(ROOM.x0 + 0.02, 0, z, ROOM.x0 + 0.62, 1.34, z + 0.52, ["#4f6a62", "#5a7a70"][i % 2], true);
    for (let k = 0; k < 4; k++) {
      const out = i === 1 && k === 3 ? 0.28 : i === 2 && k === 1 ? 0.16 : 0;
      o.box(ROOM.x0 + 0.62, 0.05 + k * 0.32, z + 0.03, ROOM.x0 + 0.64 + out, 0.34 + k * 0.32, z + 0.49, "#66897d");
      o.box(ROOM.x0 + 0.64 + out, 0.2 + k * 0.32, z + 0.19, ROOM.x0 + 0.665 + out, 0.225 + k * 0.32, z + 0.33, "#c9ced6");
      o.box(ROOM.x0 + 0.64 + out, 0.25 + k * 0.32, z + 0.2, ROOM.x0 + 0.65 + out, 0.3 + k * 0.32, z + 0.32, "#fffdf6");
    }
  }
  // Papers: a heap on the table, drifts on the floor. Sorting sends them to the cabinets.
  const r = seeded(99);
  const N = 170;
  const sheet = new Batch();
  sheet.box(ID, [-0.105, 0, -0.14], [0.105, 0.004, 0.14], "#ffffff");
  for (let i = 0; i < 6; i++) sheet.box(ID, [-0.08, 0.004, -0.1 + i * 0.035], [0.02 + ((i * 7) % 5) * 0.014, 0.0052, -0.09 + i * 0.035], "#8f8c9c");
  const paper = new THREE.InstancedMesh(sheet.geometry(), o.mats.plain, N);
  paper.castShadow = paper.receiveShadow = true;
  paper.frustumCulled = false;
  const tint = new THREE.Color();
  const mess = Array.from({ length: N }, (_, i) => {
    const table = i < 105;
    const a = r() * 6.283;
    const q = Math.sqrt(r());
    const x = table ? Math.cos(a) * q * 0.95 : (r() - 0.45) * 4.6;
    const z = table ? -1.5 + Math.sin(a) * q * 0.44 : -2.9 + r() * 3.6;
    const y = table ? 0.765 + (1 - q * q) * 0.42 * r() + 0.003 : 0.008 + r() * 0.012;
    paper.setColorAt(i, tint.set(pick(r, ["#fffdf6", "#fffdf6", "#f4ecd8", "#ffd6e4", "#fff0a8", "#d6ecff"])));
    const c = i % 4;
    return { p: new THREE.Vector3(x, y, z), e: new THREE.Euler((r() - 0.5) * (table ? 0.5 : 0.08), r() * 6.28, (r() - 0.5) * (table ? 0.5 : 0.08)), to: new THREE.Vector3(ROOM.x0 + 0.34, 1.35 + Math.floor(i / 4) * 0.0055, -3.34 + c * 0.56), wait: r() * 1.5 };
  });
  const [m4, q0, q1, pos, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  const flat = new THREE.Euler(0, Math.PI / 2, 0);
  const place = (clock: number) => {
    mess.forEach((s, i) => {
      const k = ease(THREE.MathUtils.clamp(clock - s.wait, 0, 1));
      pos.lerpVectors(s.p, s.to, k);
      pos.y += Math.sin(k * Math.PI) * 0.9;
      q0.setFromEuler(s.e).slerp(q1.setFromEuler(flat), k);
      paper.setMatrixAt(i, m4.compose(pos, q0, one));
    });
    paper.instanceMatrix.needsUpdate = true;
  };
  place(0);
  o.add(paper);
  let clock = -1;
  o.ticks.push((_, dt) => {
    if (clock < 0 || clock > 2.6) return;
    place((clock += dt));
    if (clock > 2.2) {
      off.visible = false;
      on.visible = lights.visible = true;
    }
  });
  o.onFinish = (_, quick) => {
    clock = quick || e.still ? 2.55 : 0;
    if (clock > 2) {
      place(2.55);
      off.visible = false;
      on.visible = lights.visible = true;
    }
  };
  // Fax machine, still going.
  o.table(2.5, -2.3, 0.8, 0.9, "#6e3a17", "#4a2410", 0.72);
  const f = at(ID, 2.55, 0.72, -2.3, 1, -Math.PI / 2);
  b.box(f, [-0.26, 0, -0.2], [0.26, 0.15, 0.2], "#d8cfb8");
  b.box(at(f, 0, 0.15, -0.06, 1, 0, 0, 0.3), [-0.24, 0, -0.13], [0.24, 0.05, 0.13], "#c5bba2");
  b.box(f, [-0.36, 0, -0.17], [-0.27, 0.09, 0.17], "#2a2630");
  o.glow().shape(ball(8), at(f, 0.2, 0.16, 0.14, 0.012), "#40ff80");
  let last: V3 = [2.33, 0.8, -2.3];
  for (let i = 1; i < 26; i++) {
    const next: V3 = [2.33 - i * 0.045 - Math.sin(i * 0.9) * 0.03, Math.max(0.02 + (i % 3) * 0.02, 0.8 - (i * i) / 60), -2.3 + Math.sin(i * 0.5) * 0.1];
    const mid = at(ID, (last[0] + next[0]) / 2, (last[1] + next[1]) / 2, (last[2] + next[2]) / 2, 1, 0, Math.atan2(next[1] - last[1], next[0] - last[0]));
    const l = Math.hypot(next[0] - last[0], next[1] - last[1]);
    b.box(mid, [-l / 2 - 0.004, -0.002, -0.1], [l / 2 + 0.004, 0.002, 0.1], "#fffdf6");
    last = next;
  }
  // The bar, for afterwards.
  o.box(2.15, 0, 0.1, 2.6, 1.02, 2.4, "#7a4020", true);
  o.part("in").on(pine).box(ID, [2.13, 0.1, 0.12], [2.15, 0.94, 2.38], "#ffffff", 1.2);
  o.part("in").on(o.mats.car).box(ID, [2.02, 1.02, 0.02], [2.68, 1.08, 2.48], "#1f3a8c");
  for (let i = 0; i < 3; i++) {
    const z = 0.55 + i * 0.7;
    b.shape(cyl(1, 24), at(ID, 1.62, 0.72, z, [0.18, 0.08, 0.18]), "#c2313f");
    b.shape(torus(0.09, 24), at(ID, 1.62, 0.69, z, [0.18, 0.18, 0.18], 0, 0, Math.PI / 2), "#c9ced6");
    b.shape(cyl(1, 10), at(ID, 1.62, 0.36, z, [0.025, 0.68, 0.025]), "#c9ced6");
    b.shape(cyl(0.3, 20), at(ID, 1.62, 0.03, z, [0.19, 0.06, 0.19]), "#c9ced6");
    o.solids.circles.push({ x: 1.62, z, r: 0.17 });
  }
  for (let s = 0; s < 2; s++) {
    o.box(2.88, 1.35 + s * 0.42, 0.2, 3.08, 1.38 + s * 0.42, 2.3, "#5f3018", false, "e");
    for (let i = 0; i < 15; i++) {
      const z = 0.3 + i * 0.135;
      const c = pick(r, ["#5a3010", "#1f5a34", "#b8722f", "#7a1f2c", "#d9e4ea"]);
      o.plain("e").shape(cyl(1, 12), at(ID, 2.98, 1.47 + s * 0.42, z, [0.036, 0.18, 0.036]), c);
      o.plain("e").shape(cyl(0.45, 12), at(ID, 2.98, 1.6 + s * 0.42, z, [0.032, 0.09, 0.032]), c);
      o.plain("e").box(ID, [2.942, 1.43 + s * 0.42, z - 0.02], [2.945, 1.5 + s * 0.42, z + 0.02], "#f6e7c4");
    }
  }
  o.neon("w", -0.35, 1.95, 1.35, "Club Basement", "#ff5fa2");
  o.picture("w", 1.2, 1.7, 0.7, 0.9, (c, w, h) => {
    page(c, w, h, "#ffc93c");
    c.fillStyle = "#c2313f";
    c.beginPath();
    c.ellipse(w / 2, h * 0.5, w * 0.3, h * 0.15, 0, 0, 7);
    c.fill();
    c.strokeStyle = "#c2313f";
    c.lineWidth = w * 0.045;
    c.lineCap = "round";
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(w / 2 + s * w * 0.24, h * (0.5 + i * 0.045));
        c.quadraticCurveTo(w / 2 + s * w * 0.42, h * (0.48 + i * 0.05), w / 2 + s * w * 0.4, h * (0.6 + i * 0.045));
        c.stroke();
      }
      c.beginPath();
      c.moveTo(w / 2 + s * w * 0.22, h * 0.44);
      c.quadraticCurveTo(w / 2 + s * w * 0.42, h * 0.38, w / 2 + s * w * 0.3, h * 0.28);
      c.stroke();
      c.fillStyle = "#1a1420";
      c.beginPath();
      c.arc(w / 2 + s * w * 0.08, h * 0.38, w * 0.025, 0, 7);
      c.fill();
    }
    words(c, F.block, "DON’T BE", w / 2, h * 0.12, h * 0.085, "#7a3030");
    words(c, F.block, "CRABBY", w / 2, h * 0.88, h * 0.1, "#7a3030");
  });
  o.lamp(2.35, 1.08, 2.15, "#ffd9a0", 2);
  o.tree(-2.35, 2.95, 1.6, "#23466e");
  o.front("#1f3a8c", () => {}, "#6e3a17");
  o.garland("n", o.against("n", 0, 2.66), [[-3, 0, 0.1], [-1.5, 0, 0.1], [0, 0, 0.1], [1.5, 0, 0.1], [3, 0, 0.1]]);
  return { host: { x: -1.35, z: -0.35, ry: 0.7 }, game: { x: 0.2, z: -0.6, r: 1.15 }, looks: { fax: { x: 1.8, z: -2.5, r: 0.9 }, board: { x: 0.55, z: -3.6, r: 1.2 } } };
};

// ---- Lunchbox League: a kitchen with opinions ----
const kitchen: Set = (o, e) => {
  const F = o.painter.fonts;
  o.shell({ wall: o.skin(256, stripes("#fff3dc", "#ffe3b8", "#f3c98a")), tile: 0.8, floor: o.skin(512, checks("#c2313f", "#fff3e0"), { polish: 0.45, shine: [60, 0.3] }), dado: "#138f86" });
  o.pendant(0, -0.6, "#ffc93c", 0.45, 12);
  o.light(-1, 2.2, -3.5, "#fff0d0", 6, 6);
  o.light(2.3, 2, 2.2, "#ffcf9a", 4, 5.5);
  o.light(-2.3, 2, 1.6, "#ffcf9a", 3.4, 5.5);
  const b = o.plain();
  // Cabinets along the back.
  const teal = "#138f86";
  for (let i = 0; i < 5; i++) {
    const x = -3.05 + i * 0.62;
    if (i === 2) continue;
    o.box(x, 0.1, -4.45, x + 0.6, 0.86, -3.88, teal);
    o.box(x + 0.04, 0.15, -3.88, x + 0.56, 0.62, -3.865, "#19a89d");
    o.box(x + 0.04, 0.66, -3.88, x + 0.56, 0.82, -3.865, "#19a89d");
    b.shape(ball(8), at(ID, x + 0.3, 0.74, -3.85, 0.018), "#f4f1ea");
    b.shape(ball(8), at(ID, x + 0.5, 0.4, -3.85, 0.018), "#f4f1ea");
  }
  o.solids.boxes.push([-3.1, -4.5, 0.05, -3.85]);
  o.part("in").on(o.mats.car).box(ID, [-3.08, 0.86, -4.48], [-1.82, 0.91, -3.84], "#ffc93c");
  o.part("in").on(o.mats.car).box(ID, [-1.2, 0.86, -4.48], [0.06, 0.91, -3.84], "#ffc93c");
  for (let i = 0; i < 5; i++) {
    const x = -3.05 + i * 0.62;
    if (i === 3 || i === 4) continue;
    o.box(x, 1.55, -4.45, x + 0.6, 2.35, -4.12, teal, false, "n");
    o.box(x + 0.04, 1.6, -4.12, x + 0.56, 2.3, -4.105, "#19a89d", false, "n");
    o.plain("n").shape(ball(8), at(ID, x + 0.5, 1.7, -4.09, 0.018), "#f4f1ea");
  }
  // Stove.
  o.box(-1.81, 0.04, -4.45, -1.21, 0.9, -3.84, "#fffaf0");
  o.box(-1.75, 0.2, -3.84, -1.27, 0.62, -3.82, "#2a2630");
  o.box(-1.7, 0.67, -3.84, -1.32, 0.69, -3.79, "#c9ced6");
  for (const [x, z] of [[-1.67, -4.3], [-1.35, -4.3], [-1.67, -4.02], [-1.35, -4.02]]) b.shape(torus(0.2, 22), at(ID, x, 0.905, z, [0.085, 0.085, 0.06], 0, 0, Math.PI / 2), "#2a2630");
  for (let i = 0; i < 4; i++) b.shape(cyl(1, 12), at(ID, -1.71 + i * 0.135, 0.77, -3.825, [0.024, 0.03, 0.024], 0, 0, Math.PI / 2), "#c2313f");
  // A pot with the lid jumping.
  b.shape(cyl(1, 26), at(ID, -1.67, 1.02, -4.3, [0.12, 0.2, 0.12]), "#c2313f");
  const lid = new Batch();
  lid.shape(cyl(0.85, 26), at(ID, 0, 0, 0, [0.125, 0.025, 0.125]), "#9a2330");
  lid.shape(ball(10), at(ID, 0, 0.03, 0, 0.02), "#2a2630");
  const lidMesh = o.solid(lid);
  lidMesh.position.set(-1.67, 1.13, -4.3);
  o.add(lidMesh);
  if (!e.still) o.ticks.push((t) => (lidMesh.position.y = 1.13 + Math.max(0, Math.sin(t * 17)) * 0.012 * (Math.sin(t * 0.8) > 0 ? 1 : 0)));
  // Sink under the window.
  o.window("n", -0.55, 0.95, "#fff3dc", o.view(), "#ffb0cf");
  o.box(-0.86, 0.905, -4.3, -0.24, 0.92, -3.98, "#c9ced6");
  b.shape(torus(0.13, 16, Math.PI), at(ID, -0.55, 1.05, -4.28, [0.07, 0.09, 0.07], Math.PI / 2), "#c9ced6");
  // The refrigerator, and everything on it.
  const pink = "#ff9cc0";
  o.part("in").on(o.mats.car).box(ID, [0.35, 0.05, -4.45], [1.2, 1.78, -3.82], pink);
  o.solids.boxes.push([0.35, -4.5, 1.2, -3.8]);
  o.box(0.36, 1.3, -3.82, 1.19, 1.315, -3.8, "#d8709a");
  o.box(0.43, 0.7, -3.81, 0.46, 1.2, -3.77, "#e6ebf0");
  o.box(0.43, 1.38, -3.81, 0.46, 1.62, -3.77, "#e6ebf0");
  const r = seeded(21);
  const note = (x: number, y: number, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, tilt = 0) => {
    const uv = o.painter.paint(Math.round(w * 700), Math.round(h * 700), draw);
    o.part("in").on(o.print).quad(at(ID, x, y, -3.81, 1, 0, tilt), [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], "#ffffff", uv);
    b.shape(ball(8), at(ID, x, y + h / 2 - 0.015, -3.8, 0.014), pick(r, HOLIDAY));
  };
  note(0.62, 1.06, 0.2, 0.26, (c, w, h) => { page(c, w, h); scrawl(c, 12, 20, w - 24, 9, 18, "#26408f", 2); }, 0.05);
  note(0.9, 1.1, 0.24, 0.18, (c, w, h) => { page(c, w, h, "#fff0a8"); scrawl(c, 12, 22, w - 24, 5, 20, "#c2313f", 3); }, -0.07);
  note(1.05, 0.82, 0.17, 0.22, (c, w, h) => { page(c, w, h, "#d6ecff"); scrawl(c, 10, 20, w - 20, 7, 18, "#2f6b46", 5); }, 0.09);
  note(0.72, 0.72, 0.26, 0.2, (c, w, h) => {
    page(c, w, h);
    c.fillStyle = "#ff5a3c";
    c.beginPath();
    c.ellipse(w / 2, h * 0.55, w * 0.2, h * 0.17, 0, 0, 7);
    c.fill();
    c.strokeStyle = "#ff5a3c";
    c.lineWidth = 5;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(w / 2, h * 0.55); c.lineTo(w / 2 + s * w * 0.34, h * (0.3 + i * 0.17)); c.stroke(); }
  }, -0.04);
  // Afterwards: one page instead.
  const pass = new THREE.Group();
  {
    const q = new Batch();
    q.quad(at(ID, 0.8, 0.96, -3.795), [-0.27, -0.33, 0], [0.27, -0.33, 0], [0.27, 0.33, 0], [-0.27, 0.33, 0], "#ffffff", o.painter.paint(330, 404, (c, w, h) => {
      page(c, w, h);
      c.fillStyle = teal;
      c.fillRect(0, 0, w, h * 0.2);
      words(c, F.script, "Frankie", w / 2, h * 0.11, h * 0.12, "#ffffff");
      ["Milk", "Peanuts", "Sesame"].forEach((t, i) => {
        c.fillStyle = "#c2313f";
        c.fillRect(w * 0.08, h * (0.26 + i * 0.16), w * 0.84, h * 0.13);
        words(c, F.sans, t, w / 2, h * (0.33 + i * 0.16), h * 0.085, "#ffffff", "center", 700);
      });
      scrawl(c, w * 0.1, h * 0.8, w * 0.75, 3, h * 0.06, "#4a4050", 3);
    }));
    pass.add(new THREE.Mesh(q.geometry(), o.print));
    pass.visible = false;
    o.add(pass);
  }
  // The table, laid out for packing.
  o.table(0, -0.9, 1.9, 1.05, "#fff3e0", "#c9ced6");
  o.part("in").on(o.mats.car).box(ID, [-0.96, 0.735, -1.435], [0.96, 0.75, -0.365], "#c9ced6");
  for (const [x, z, ry] of [[-0.55, 0.05, Math.PI], [0.55, 0.05, Math.PI], [-1.35, -0.95, Math.PI / 2]]) o.chair(x, z, ry, "#c2313f");
  const box = new THREE.Group();
  {
    const q = new Batch();
    q.box(ID, [-0.24, 0, -0.16], [0.24, 0.13, 0.16], "#c2313f");
    q.box(ID, [-0.225, 0.1, -0.145], [0.225, 0.131, 0.145], "#5a1420");
    for (const s of [-1, 1]) q.shape(ball(8), at(ID, s * 0.14, 0.07, 0.165, 0.016), "#ffd98a");
    const p = o.solid(q);
    const lidB = new Batch();
    lidB.box(ID, [-0.24, 0, 0], [0.24, 0.07, 0.32], "#138f86");
    lidB.shape(torus(0.14, 18, Math.PI), at(ID, 0, 0.07, 0.16, [0.075, 0.075, 0.06]), "#2a2630");
    const top = o.solid(lidB);
    top.position.set(0, 0.13, -0.16);
    top.rotation.x = -1.9;
    box.add(p, top);
    box.position.set(0, 0.76, -0.95);
    o.add(box);
    let shut = 0;
    let closing = false;
    o.ticks.push((_, dt) => {
      if (!closing || shut >= 1) return;
      shut = Math.min(1, shut + dt * 1.8);
      top.rotation.x = -1.9 * (1 - ease(shut));
    });
    o.onFinish = (_, quick) => {
      closing = true;
      pass.visible = true;
      if (quick) {
        shut = 1;
        top.rotation.x = 0;
      }
    };
  }
  // Food on the table.
  const y = 0.76;
  b.shape(ball(16), at(ID, 0.52, y + 0.05, -1.15, [0.055, 0.052, 0.055]), "#d8283a");
  b.shape(ball(16), at(ID, 0.64, y + 0.05, -1.08, [0.055, 0.052, 0.055]), "#8fbf3f");
  for (let i = 0; i < 3; i++) b.shape(torus(0.28, 18, 2.2), at(ID, -0.6 + i * 0.03, y + 0.035, -1.12 + i * 0.045, [0.12, 0.12, 0.09], 0.3, 0.4, Math.PI / 2), "#ffd23c");
  b.shape(cyl(1, 20), at(ID, -0.42, y + 0.07, -0.68, [0.05, 0.14, 0.05]), "#b8722f");
  b.shape(cyl(1, 20), at(ID, -0.42, y + 0.155, -0.68, [0.052, 0.03, 0.052]), "#c2313f");
  for (let i = 0; i < 7; i++) b.box(at(ID, 0.5, y + 0.005, -0.72 + i * 0.024, 1, 0, 0, 0.2), [-0.07, 0, 0], [0.07, 0.13, 0.018], i === 0 || i === 6 ? "#a8672f" : "#f3dcae");
  b.box(at(ID, -0.72, y, -0.75, 1, 0.3), [-0.06, 0, -0.035], [0.06, 0.19, 0.035], "#26408f");
  for (let i = 0; i < 8; i++) b.shape(cyl(0.6, 8), at(ID, 0.22 + i * 0.017, y + 0.014, -0.6 + (i % 3) * 0.02, [0.012, 0.13, 0.012], 0.2 + i * 0.09, Math.PI / 2), "#ff8a2c");
  // Wall phone with the long cord.
  const p = o.against("e", -1.4, 1.5);
  o.plain("e").box(p, [-0.11, -0.16, 0], [0.11, 0.16, 0.07], "#ffc93c");
  o.plain("e").shape(cyl(1, 22), at(p, 0, -0.03, 0.08, [0.07, 0.02, 0.07], 0, 0, Math.PI / 2), "#fffaf0");
  o.plain("e").box(p, [-0.15, 0.08, 0.05], [0.15, 0.14, 0.11], "#e0a021");
  for (const s of [-1, 1]) o.plain("e").shape(ball(12), at(p, s * 0.13, 0.09, 0.09, [0.045, 0.05, 0.05]), "#e0a021");
  const cord = new THREE.CatmullRomCurve3(Array.from({ length: 150 }, (_, i) => {
    const t = i / 149;
    return new THREE.Vector3(ROOM.x1 - 0.08 - Math.cos(i * 1.6) * 0.022, 1.4 - Math.sin(t * Math.PI) * 1.05, -1.4 + t * 1.5 + Math.sin(i * 1.6) * 0.022);
  }));
  o.plain("e").shape(new THREE.TubeGeometry(cord, 460, 0.007, 5), ID, "#e0a021");
  // Clock.
  const k = o.against("e", 0.6, 2.1);
  o.plain("e").shape(cyl(1, 36), at(k, 0, 0, 0.03, [0.2, 0.06, 0.2], 0, 0, Math.PI / 2), "#c2313f");
  o.plain("e").shape(cyl(1, 36), at(k, 0, 0, 0.062, [0.175, 0.01, 0.175], 0, 0, Math.PI / 2), "#fffaf0");
  for (let i = 0; i < 12; i++) o.plain("e").box(at(k, Math.sin(i * 0.5236) * 0.15, Math.cos(i * 0.5236) * 0.15, 0.068, 1, 0, -i * 0.5236), [-0.005, -0.014, 0], [0.005, 0.014, 0.004], "#2b1a2a");
  o.plain("e").box(at(k, 0, 0, 0.074, 1, 0, 2.05), [-0.006, 0, 0], [0.006, 0.09, 0.004], "#2b1a2a");
  o.plain("e").box(at(k, 0, 0, 0.079, 1, 0, 1.05), [-0.004, 0, 0], [0.004, 0.14, 0.004], "#2b1a2a");
  o.picture("w", 1.1, 1.75, 0.95, 0.72, (c, w, h) => {
    page(c, w, h, "#ff9cc0");
    words(c, F.script, "Lunchbox League", w / 2, h * 0.3, h * 0.19, "#7a1f4c");
    words(c, F.sans, "We read the label", w / 2, h * 0.62, h * 0.13, "#ffffff", "center", 700);
    words(c, F.sans, "before the lunch bell.", w / 2, h * 0.79, h * 0.11, "#ffffff", "center", 700);
  }, "#fffaf0");
  // A buffet with a ceramic tree on it.
  o.box(-3.05, 0, -2.6, -2.55, 0.86, -0.9, "#a8672f", true, "w");
  for (let i = 0; i < 3; i++) o.box(-2.55, 0.12, -2.54 + i * 0.55, -2.535, 0.78, -2.05 + i * 0.55, "#bd7b3c", false, "w");
  o.plain("w").shape(cone(26), at(ID, -2.8, 1.12, -1.75, [0.17, 0.5, 0.17]), "#2f8f5a");
  for (let i = 0; i < 28; i++) {
    const t = (i % 7) / 7;
    o.part("w").bulbs.add(ID, -2.8 + Math.cos(i * 2.4) * 0.165 * (1 - t), 0.9 + t * 0.46, -1.75 + Math.sin(i * 2.4) * 0.165 * (1 - t), HOLIDAY[i % 6], 0.09, -100);
  }
  o.plain("w").box(at(ID, -2.8, 0.86, -1.15), [-0.13, 0, -0.17], [0.13, 0.2, 0.17], "#ffc93c");
  o.tree(2.4, 3.35, 1.7);
  o.present(1.7, 0, 3.55, 0.4, "#ff9cc0", "#fffaf0", 0.3);
  o.table(2.55, 1.2, 0.8, 1.2, "#a8672f", "#7a4020", 0.74);
  o.lamp(2.6, 0.74, 1.5, "#ffd9a0", 2);
  o.present(2.5, 0.74, 0.95, 0.26, "#138f86", "#ffc93c", 0.2);
  o.front("#138f86", () => {}, "#fff3dc");
  o.rug(-0.1, 2.2, 1.8, 1.1, ["#138f86", "#fff3dc", "#c2313f", "#fff3dc"], true);
  return { host: { x: 1.35, z: -1.5, ry: -0.4 }, game: { x: 0, z: 0.1, r: 1.15 }, looks: { fridge: { x: 0.8, z: -3.3, r: 1 }, phone: { x: 2.6, z: -1.2, r: 0.85 } } };
};

// ---- Formstone Labs: the workshop ----
const workshop: Set = (o, e) => {
  const F = o.painter.fonts;
  o.shell({ wall: o.mats.formstone, tile: 3.6, floor: o.skin(512, planks("#8a5228"), { polish: 0.32, shine: [40, 0.25] }), floorTile: 1.5, trim: "#7a3030" });
  o.pendant(0.4, -1.4, "#7a3030", 0.42, 12);
  o.light(-2.2, 1.9, 1.8, "#ffbf80", 5, 6);
  o.light(2.3, 2, 1.6, "#ffcf9a", 4, 6);
  o.light(0.6, 2.1, -3.8, "#ff8fc0", 4.5, 5);
  o.light(-2.2, 1, -3.6, "#ff9a40", 5, 4);
  const b = o.plain();
  o.neon("n", 0.75, 2.05, 2.5, "Formstone Labs", "#ff5fa2");
  // The bench.
  o.table(0.95, -3.75, 2.6, 0.95, "#b07a42", "#7a4a22", 0.86);
  o.box(-0.2, 0.2, -4.1, 2.1, 0.25, -3.4, "#94602e");
  const r = seeded(77);
  for (let i = 0; i < 6; i++) o.box(-0.15 + i * 0.37, 0.25, -4, 0.1 + i * 0.37, 0.42 + r() * 0.2, -3.6, pick(r, ["#1fa39a", "#c2313f", "#e0a021", "#26408f", "#c9ced6"]));
  // The vise, a soldering iron, coffee.
  b.box(at(ID, 2.05, 0.86, -3.42), [-0.06, 0, -0.12], [0.06, 0.14, 0.12], "#26408f");
  b.shape(cyl(1, 10), at(ID, 2.05, 0.94, -3.25, [0.012, 0.22, 0.012], 0, Math.PI / 2), "#c9ced6");
  b.shape(cyl(1, 20), at(ID, 0, 0.91, -3.5, [0.045, 0.1, 0.045]), "#fffaf0");
  b.shape(cyl(1, 20), at(ID, 0, 0.955, -3.5, [0.038, 0.012, 0.038]), "#3a201c");
  // The robot: a toaster, a radio, a screen door and the usual hair.
  const bot = new THREE.Group();
  const eyes: THREE.Mesh[] = [];
  {
    const q = new Batch();
    q.box(ID, [-0.17, 0.05, -0.12], [0.17, 0.4, 0.12], "#1fa39a");
    for (let i = 0; i < 7; i++) q.box(ID, [-0.12, 0.1 + i * 0.022, 0.12], [0.02, 0.108 + i * 0.022, 0.128], "#0e5b55");
    q.shape(cyl(1, 18), at(ID, 0.095, 0.16, 0.125, [0.036, 0.02, 0.036], 0, 0, Math.PI / 2), "#ffc93c");
    q.box(ID, [-0.12, 0.3, 0.12], [0.13, 0.36, 0.126], "#fff0c0");
    q.shape(cyl(1, 12), at(ID, 0, 0.43, 0, [0.04, 0.08, 0.04]), "#c9ced6");
    q.box(ID, [-0.15, 0.46, -0.11], [0.15, 0.7, 0.11], "#d7dce3");
    for (const s of [-1, 1]) {
      q.shape(ball(12), at(ID, s * 0.17, 0.57, 0, 0.035), "#ffc93c");
      q.shape(cyl(1, 10), at(ID, s * 0.21, 0.27, 0, [0.022, 0.26, 0.022], 0, s * 0.25), "#c9ced6");
      q.shape(torus(0.3, 12, 4.6), at(ID, s * 0.25, 0.12, 0, 0.035), "#c9ced6");
      q.box(ID, [s * 0.09 - 0.05, 0, -0.09], [s * 0.09 + 0.05, 0.05, 0.13], "#4a4050");
      q.shape(cyl(1, 20), at(ID, s * 0.068, 0.6, 0.112, [0.046, 0.016, 0.046], 0, 0, Math.PI / 2), "#241a28");
    }
    q.box(ID, [-0.07, 0.505, 0.11], [0.07, 0.525, 0.118], "#c91a3e");
    bot.add(o.solid(q));
    const hair = new Batch();
    for (let i = 0; i < 8; i++) hair.shape(torus(0.42, 30), at(ID, 0, 0.73 + i * 0.052, 0, [0.125 - i * 0.011, 0.125 - i * 0.011, 0.075], 0, 0, Math.PI / 2 + 0.06), "#ff5fa2");
    hair.shape(ball(16), at(ID, 0, 1.15, 0, [0.05, 0.05, 0.05]), "#ff5fa2");
    bot.add(o.solid(hair, o.mats.hair));
    for (const s of [-1, 1]) {
      const g = new Batch();
      g.shape(ball(12), at(ID, 0, 0, 0, [0.026, 0.026, 0.012]), "#8affc8");
      const eye = new THREE.Mesh(g.geometry(), o.mats.glow);
      eye.position.set(s * 0.068, 0.6, 0.12);
      eyes.push(eye);
      bot.add(eye);
    }
    bot.position.set(1.05, 0.86, -3.72);
    bot.scale.setScalar(1.15);
    o.add(bot);
  }
  const sparks = new Bulbs();
  for (let i = 0; i < 24; i++) sparks.add(ID, Math.cos(i * 2.4) * (0.17 + (i % 3) * 0.02), 0.72 + i * 0.019, Math.sin(i * 2.4) * 0.17, HOLIDAY[i % 6], 0.09, -100);
  const lit = o.lights(sparks);
  lit.visible = false;
  bot.add(lit);
  let smart = false;
  o.ticks.push((t) => {
    const blink = Math.sin(t * 1.7) > 0.985 ? 0.1 : smart ? 1.25 : 0.62;
    for (const q of eyes) q.scale.y = blink;
    if (e.still) return;
    bot.rotation.y = Math.sin(t * 0.7) * (smart ? 0.35 : 0.12);
    bot.position.y = 0.86 + (smart ? Math.abs(Math.sin(t * 5)) * 0.03 : 0);
  });
  o.onFinish = () => {
    smart = true;
    lit.visible = true;
  };
  // Pegboard, every tool in its outline.
  const g = o.against("e", -2.6, 1.65);
  const peg = o.plain("e");
  peg.box(g, [-1.1, -0.6, 0], [1.1, 0.6, 0.03], "#d9b98a");
  for (let i = 0; i < 20; i++) for (let j = 0; j < 11; j++) peg.box(g, [-1.03 + i * 0.108, -0.54 + j * 0.108, 0.03], [-1.018 + i * 0.108, -0.528 + j * 0.108, 0.032], "#7a5a34");
  for (let i = 0; i < 5; i++) {
    peg.shape(cyl(0.8, 12), at(g, -0.9 + i * 0.16, 0.12, 0.06, [0.02, 0.14, 0.02]), ["#c2313f", "#ffc93c", "#26408f", "#1fa39a", "#ff5fa2"][i]);
    peg.shape(cyl(1, 8), at(g, -0.9 + i * 0.16, -0.04, 0.06, [0.007, 0.2, 0.007]), "#c9ced6");
  }
  peg.box(at(g, 0.25, 0.15, 0.05, 1, 0, 0.15), [-0.02, -0.36, 0], [0.02, 0.2, 0.03], "#b07a42");
  peg.box(at(g, 0.25, 0.15, 0.05, 1, 0, 0.15), [-0.12, 0.17, -0.01], [0.1, 0.24, 0.04], "#6a7078");
  peg.box(at(g, 0.7, 0.1, 0.05, 1, 0, -0.1), [-0.05, -0.32, 0], [0.05, 0.2, 0.012], "#c9ced6");
  peg.box(at(g, 0.7, 0.1, 0.05, 1, 0, -0.1), [-0.055, 0.18, -0.01], [0.055, 0.34, 0.03], "#7a3030");
  for (let i = 0; i < 3; i++) peg.shape(torus(0.12, 26), at(g, -0.7 + i * 0.32, -0.38, 0.05, 0.085 + i * 0.012), ["#ffc93c", "#26d0c0", "#ff5fa2"][i]);
  // A fireplace, Formstone too.
  const f = o.against("w", -3.1, 0);
  const fw = o.part("w");
  fw.on(o.mats.brick).box(f, [-0.8, 0, 0], [-0.42, 1.15, 0.4], "#a8503f", 2.4);
  fw.on(o.mats.brick).box(f, [0.42, 0, 0], [0.8, 1.15, 0.4], "#a8503f", 2.4);
  fw.on(o.mats.brick).box(f, [-0.8, 0.85, 0], [0.8, 1.15, 0.4], "#a8503f", 2.4);
  o.plain("w").box(f, [-0.42, 0, 0.02], [0.42, 0.85, 0.04], "#1c1014");
  o.plain("w").box(f, [-0.95, 1.15, 0], [0.95, 1.23, 0.52], "#f6efe2");
  o.solids.boxes.push([ROOM.x0, -3.95, ROOM.x0 + 0.5, -2.25]);
  for (let i = 0; i < 3; i++) o.plain("w").shape(cyl(1, 12), at(f, (i - 1) * 0.16, 0.12 + (i === 1 ? 0.1 : 0), 0.22, [0.055, 0.56, 0.055], 0.2, Math.PI / 2), "#4a3024");
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const q = new Batch();
    q.shape(cone(8), at(ID, 0, 0.5, 0), ["#ff7a1a", "#ffb81c", "#ffe08a"][i % 3]);
    const mesh = new THREE.Mesh(q.geometry(), o.mats.glow);
    mesh.position.set(ROOM.x0 + 0.24, 0.2, -3.1 - 0.24 + i * 0.08);
    mesh.scale.set(0.05, 0.28 - Math.abs(i - 3) * 0.05, 0.05);
    flames.push(mesh);
    o.add(mesh);
  }
  if (!e.still) o.ticks.push((t) => flames.forEach((q, i) => (q.scale.y = (0.3 - Math.abs(i - 3) * 0.055) * (0.8 + 0.3 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i)))));
  ["#c2313f", "#1fa39a", "#ffc93c"].forEach((c, i) => {
    const s = at(f, -0.55 + i * 0.55, 1.04, 0.43);
    o.plain("w").box(s, [-0.06, -0.32, 0], [0.06, 0.08, 0.045], c);
    o.plain("w").box(s, [-0.06, -0.38, 0], [0.13, -0.26, 0.045], c);
    o.plain("w").box(s, [-0.07, 0.03, -0.005], [0.07, 0.11, 0.055], "#fffaf0");
  });
  // The little rowhouses on the mantel, one per project.
  ["#eef2e6", "#b9cfe6", "#a4503f", "#fff6ea"].forEach((c, i) => {
    const h = at(f, -0.66 + i * 0.4, 1.23, 0.24);
    const q = o.plain("w");
    q.box(h, [-0.11, 0, -0.1], [0.11, 0.34, 0.1], c);
    q.box(h, [-0.125, 0.34, -0.1], [0.125, 0.37, 0.125], "#f6efe2");
    q.box(h, [-0.09, 0, 0.1], [-0.03, 0.12, 0.106], ["#1d6e4c", "#1f3a8c", "#138f86", "#7a3030"][i]);
    for (const [x, yy] of [[0.045, 0.05], [-0.055, 0.21], [0.045, 0.21]]) o.glow("w").box(h, [x - 0.025, yy, 0.1], [x + 0.025, yy + 0.085, 0.106], "#c98a30");
    for (let k = 0; k < 3; k++) q.box(h, [-0.1, 0, 0.1 + k * 0.022], [-0.02, 0.03 - k * 0.01, 0.122 + k * 0.022], "#f4f1ea");
  });
  // The founder's wall.
  o.picture("w", 0.2, 1.75, 0.8, 0.62, (c, w, h) => {
    page(c, w, h);
    words(c, F.script, "Formstone Labs", w / 2, h * 0.28, h * 0.2, "#7a3030");
    words(c, F.sans, "Useful software for", w / 2, h * 0.55, h * 0.1, "#2b1a2a", "center", 700);
    words(c, F.sans, "healthcare and everyday life", w / 2, h * 0.69, h * 0.1, "#2b1a2a", "center", 700);
  });
  o.picture("w", 1.25, 1.75, 0.9, 0.62, (c, w, h) => {
    page(c, w, h, "#26408f");
    const q = seeded(4);
    // Mess on the left, a list on the right.
    for (let i = 0; i < 26; i++) {
      c.save();
      c.translate(w * (0.06 + q() * 0.32), h * (0.2 + q() * 0.6));
      c.rotate(q() * 6);
      c.fillStyle = pick(q, ["#fffdf6", "#ffd6e4", "#fff0a8", "#d6ecff"]);
      c.fillRect(-w * 0.05, -h * 0.07, w * 0.1, h * 0.14);
      c.restore();
    }
    c.strokeStyle = "#ffc93c";
    c.fillStyle = "#ffc93c";
    c.lineWidth = h * 0.05;
    c.beginPath();
    c.moveTo(w * 0.47, h * 0.5);
    c.lineTo(w * 0.55, h * 0.5);
    c.stroke();
    c.beginPath();
    c.moveTo(w * 0.61, h * 0.5);
    c.lineTo(w * 0.545, h * 0.4);
    c.lineTo(w * 0.545, h * 0.6);
    c.fill();
    for (let i = 0; i < 3; i++) {
      c.fillStyle = "#fffdf6";
      c.fillRect(w * 0.65, h * (0.22 + i * 0.21), w * 0.28, h * 0.14);
      c.fillStyle = ["#ff5fa2", "#ffc93c", "#26d0c0"][i];
      c.fillRect(w * 0.65, h * (0.22 + i * 0.21), w * 0.045, h * 0.14);
    }
  }, "#2b1a2a");
  o.couch(2.62, 0.9, -Math.PI / 2, "#e2468f");
  o.rug(0.3, 0.6, 2.6, 1.8, ["#7a3030", "#efe2c6", "#1fa39a", "#efe2c6", "#7a3030"], true);
  o.tree(-2.4, 2.7, 1.9);
  o.present(-1.75, 0, 1.95, 0.36, "#26408f", "#ffd98a", 0.4);
  o.present(-2.45, 0, 1.8, 0.28, "#e2468f", "#fffaf0", 0.9);
  o.front("#7a3030", () => {});
  o.garland("w", f, [[-0.95, 1.2, 0.5], [0, 1.2, 0.52], [0.95, 1.2, 0.5]]);
  o.garland("n", o.against("n", 0, 2.66), [[-3, 0, 0.1], [-1.5, 0, 0.1], [0, 0, 0.1], [1.5, 0, 0.1], [3, 0, 0.1]]);
  return { game: { x: 0.9, z: -2.75, r: 1.2 }, looks: { stone: { x: 2.6, z: 2.6, r: 0.8 }, wall: { x: -2.5, z: 0.7, r: 1 }, shelf: { x: -2.2, z: -3.1, r: 0.9 } } };
};

// ---- The empty house ----
const empty: Set = (o, e) => {
  o.shell({
    wall: o.skin(512, (c, w, h) => {
      c.fillStyle = "#cbb79a";
      c.fillRect(0, 0, w, h);
      const r = seeded(8);
      // Old layers showing through the new one.
      const layers = [damask("#b7a27c", "#a48d66", "#d9c79c"), stripes("#c7a59a", "#d2b5aa", "#b08a80")];
      for (const [i, draw] of layers.entries()) {
        c.save();
        c.beginPath();
        for (let k = 0; k < 7; k++) {
          const [x, y, q] = [r() * w, r() * h, w * (0.05 + r() * 0.14)];
          for (let a = 0; a <= 12; a++) c[a ? "lineTo" : "moveTo"](x + Math.cos(a * 0.5236) * q * (0.6 + r() * 0.5), y + Math.sin(a * 0.5236) * q * (0.8 + r() * 0.9));
        }
        c.clip();
        c.scale(0.25, 0.25);
        for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { c.save(); c.translate(x * w, y * h); draw(c, w, h); c.restore(); }
        c.restore();
        void i;
      }
      for (let i = 0; i < 40; i++) {
        c.strokeStyle = `rgba(60,40,30,${0.08 + r() * 0.2})`;
        c.lineWidth = 0.6 + r();
        c.beginPath();
        let [x, y] = [r() * w, r() * h];
        c.moveTo(x, y);
        for (let k = 0; k < 6; k++) c.lineTo((x += (r() - 0.5) * 40), (y += r() * 30));
        c.stroke();
      }
    }),
    tile: 2,
    floor: o.skin(512, planks("#7a5a40"), { polish: 0.12 }),
    trim: "#a59c94",
    ceiling: "#b8ab98",
  });
  const b = o.plain();
  // One bare bulb, and it's on an extension cord from next door.
  o.plain("top").shape(cyl(1, 6), at(ID, 0, 2.5, -0.6, [0.006, 0.9, 0.006]), "#2b1a2a");
  o.glow("top").shape(ball(14), at(ID, 0, 2.02, -0.6, [0.045, 0.06, 0.045]), "#ffd98a");
  o.light(0, 1.95, -0.6, "#ffcf90", 6, 8);
  o.light(-1.5, 1.7, 3.4, "#8fa8ff", 3, 5);
  // Lights that come on with the wiring.
  const wired = [-2.2, 2.2].flatMap((x) => [-2.6, 1.8].map((z) => ({ x, y: 2.1, z, color: "#ffc68a", power: 0, reach: 6 })));
  o.lamps.push(...wired);
  o.stairs("#8a5a34", "#cfc4b2", null);
  // Sawhorses and the list.
  for (const x of [0.55, 1.45]) {
    b.box(ID, [x - 0.04, 0.72, -2.7], [x + 0.04, 0.8, -1.9], "#c98f4a");
    for (const z of [-2.62, -1.98]) for (const s of [-1, 1]) b.shape(cyl(1, 6), at(ID, x + s * 0.13, 0.37, z, [0.022, 0.78, 0.022], 0, s * 0.35), "#b07a42");
  }
  o.box(0.3, 0.8, -2.65, 1.7, 0.84, -1.95, "#d9a865");
  o.solids.boxes.push([0.3, -2.7, 1.7, -1.9]);
  o.part("in").on(o.print).quad(at(ID, 1, 0.846, -2.25, 1, 0, 0, -Math.PI / 2), [-0.3, -0.2, 0], [0.3, -0.2, 0], [0.3, 0.2, 0], [-0.3, 0.2, 0], "#ffffff", o.painter.paint(360, 240, (c, w, h) => {
    page(c, w, h, "#2f5a9a");
    c.strokeStyle = "#cfe0ff";
    c.lineWidth = 3;
    c.strokeRect(24, 24, 140, 190);
    c.strokeRect(24, 90, 60, 60);
    c.strokeRect(120, 24, 44, 80);
    scrawl(c, 190, 40, 140, 9, 20, "#cfe0ff", 6);
  }));
  // Ladder, paint cans, dust sheets.
  const l = at(ID, 2.55, 0, -3.6, 1, -0.5);
  for (const s of [-1, 1]) {
    b.box(at(l, s * 0.24, 0, 0.3, 1, 0, 0, -0.2), [-0.025, 0, -0.02], [0.025, 1.9, 0.02], "#ffc93c");
    b.box(at(l, s * 0.24, 0, -0.45, 1, 0, 0, 0.2), [-0.02, 0, -0.02], [0.02, 1.88, 0.02], "#e0a021");
  }
  for (let i = 0; i < 6; i++) b.box(at(l, 0, 0.28 + i * 0.29, 0.245 - i * 0.057), [-0.24, 0, -0.05], [0.24, 0.025, 0.05], "#ffd766");
  o.solids.circles.push({ x: 2.55, z: -3.6, r: 0.5 });
  ["#c2313f", "#1fa39a", "#ff9cc0"].forEach((c, i) => {
    b.shape(cyl(1, 20), at(ID, 1.75 + i * 0.24, 0.1, -4.15 + (i % 2) * 0.2, [0.095, 0.2, 0.095]), "#c9ced6");
    b.shape(cyl(1, 20), at(ID, 1.75 + i * 0.24, 0.202, -4.15 + (i % 2) * 0.2, [0.084, 0.01, 0.084]), c);
  });
  const sheet = (x: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.SphereGeometry(1, 40, 24);
    const p = g.getAttribute("position");
    const q = seeded(Math.round(x * 30 + z * 7));
    const [p1, p2] = [q() * 6, q() * 6];
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const a = Math.atan2(v.z, v.x);
      const y = Math.max(0, v.y);
      const k = 1 + (1 - y) * 0.12 * Math.sin(a * 9 + p1) + 0.04 * Math.sin(a * 17 + p2);
      const s = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 0.55);
      p.setXYZ(i, s(v.x) * w * 0.5 * k, Math.pow(y, 0.4) * h, s(v.z) * d * 0.5 * k);
    }
    g.computeVertexNormals();
    b.shape(g, at(ID, x, 0, z), "#e9e4da");
    o.solids.boxes.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
  };
  sheet(2.45, 2.9, 1, 0.95, 1.1);
  sheet(-2.55, 1.35, 0.8, 0.7, 1.2);
  o.window("s", 1.35, 1.5, "#a59c94", o.view(), null);
  o.front("#4a4048", () => {}, "#a59c94");
  // ---- What the days buy ----
  const extras: Record<string, THREE.Object3D> = {};
  const extra = (id: string, fill: (plain: Batch, glow: Batch, bulbs: Bulbs, g: THREE.Group) => void) => {
    const [p, g, u, group] = [new Batch(), new Batch(), new Bulbs(), new THREE.Group()];
    fill(p, g, u, group);
    if (p.count) group.add(o.solid(p));
    if (g.count) group.add(new THREE.Mesh(g.geometry(), o.mats.glow));
    if (u.count) group.add(o.lights(u));
    group.visible = false;
    extras[id] = group;
    o.add(group);
  };
  extra("wiring", (p, g, u) => {
    for (const w of wired) {
      const s = Math.sign(w.x);
      const m = at(ID, s * (ROOM.x1 - 0.02), 1.95, w.z, 1, -s * Math.PI / 2);
      p.shape(cyl(1, 16), at(m, 0, 0, 0.02, [0.07, 0.04, 0.07], 0, 0, Math.PI / 2), "#b07f2c");
      g.shape(cyl(0.7, 20, true), at(m, 0, 0.12, 0.13, [0.1, 0.16, 0.1]), "#a86a34");
    }
    for (let i = 0; i < 5; i++) u.line(ID, [[-3, 2.7, -4 + i * 1.9], [-1.5, 2.5, -4 + i * 1.9], [0, 2.44, -4 + i * 1.9], [1.5, 2.5, -4 + i * 1.9], [3, 2.7, -4 + i * 1.9]], HOLIDAY, { gap: 0.2, size: 0.16 });
  });
  extra("rail", (p, _, u) => {
    const [a, z] = o.rail(p, "#7a3030");
    u.line(ID, [[a[0] + 0.05, a[1], a[2]], [z[0] + 0.05, z[1], z[2]]], HOLIDAY, { gap: 0.12, size: 0.13 });
  });
  extra("heat", (p, g) => {
    for (const z of [-0.2, 0.5]) {
      for (let i = 0; i < 6; i++) p.shape(ball(12), at(ID, 2.93, 0.42, -0.9 + z + i * 0.1, [0.075, 0.36, 0.04]), "#e2dccf");
      p.box(ID, [2.86, 0, -0.95 + z], [3, 0.07, -0.35 + z], "#cfc8b8");
    }
    g.box(ID, [2.88, 0.02, -1], [2.98, 0.05, 0.1], "#6a2408");
  });
  extra("table", (p, _, u) => {
    p.box(ID, [-0.5, 0.74, 0.9], [2, 0.78, 1.65], "#fffaf0");
    p.box(ID, [-0.52, 0.45, 0.88], [2.02, 0.75, 0.9], "#c2313f");
    p.box(ID, [-0.52, 0.45, 1.65], [2.02, 0.75, 1.67], "#c2313f");
    for (const x of [-0.35, 1.85]) for (const z of [1, 1.55]) p.shape(cyl(1, 8), at(ID, x, 0.37, z, [0.03, 0.74, 0.03]), "#b07a42");
    // Crab dip, a cake, a pile of rolls, punch.
    p.shape(cyl(1.25, 24), at(ID, -0.1, 0.82, 1.25, [0.12, 0.09, 0.12]), "#26408f");
    p.shape(ball(16), at(ID, -0.1, 0.86, 1.25, [0.135, 0.03, 0.135]), "#ffcf9a");
    for (let i = 0; i < 3; i++) p.shape(cyl(1, 30), at(ID, 0.5, 0.83 + i * 0.1, 1.3, [0.2 - i * 0.05, 0.1, 0.2 - i * 0.05]), i % 2 ? "#ff9cc0" : "#fffaf0");
    for (let i = 0; i < 9; i++) p.shape(ball(10), at(ID, 1.05 + (i % 3) * 0.1, 0.81 + Math.floor(i / 6) * 0.06, 1.15 + (Math.floor(i / 3) % 2) * 0.1, [0.055, 0.045, 0.055]), "#d99a4a");
    p.shape(cyl(1.5, 28), at(ID, 1.65, 0.86, 1.3, [0.13, 0.17, 0.13]), "#e6f2ff");
    p.shape(cyl(1, 28), at(ID, 1.65, 0.94, 1.3, [0.18, 0.01, 0.18]), "#ff4f7e");
    u.line(ID, [[-0.5, 0.72, 1.7], [0.3, 0.6, 1.7], [1.2, 0.6, 1.7], [2, 0.72, 1.7]], ["#ffd98a"], { gap: 0.12, size: 0.12 });
  });
  const juke: THREE.Object3D[] = [];
  extra("jukebox", (p, g, u, group) => {
    const m = at(ID, 0.35, 0, -4.15);
    p.box(m, [-0.42, 0, -0.28], [0.42, 0.95, 0.24], "#7a3030");
    p.shape(cyl(1, 40), at(m, 0, 0.95, -0.02, [0.42, 0.52, 0.42], 0, 0, Math.PI / 2), "#7a3030");
    p.box(m, [-0.3, 0.12, 0.24], [0.3, 0.5, 0.26], "#ffc93c");
    for (let i = 0; i < 11; i++) p.box(m, [-0.28 + i * 0.053, 0.14, 0.26], [-0.262 + i * 0.053, 0.48, 0.27], "#7a3030");
    g.box(m, [-0.3, 0.6, 0.24], [0.3, 0.9, 0.262], "#7a4a20");
    p.shape(cyl(1, 30), at(m, 0, 1.03, 0.25, [0.22, 0.012, 0.22], 0, 0, Math.PI / 2), "#1a1420");
    p.shape(cyl(1, 20), at(m, 0, 1.03, 0.26, [0.07, 0.012, 0.07], 0, 0, Math.PI / 2), "#ff5fa2");
    u.line(m, [[-0.4, 0.05, 0.27], [-0.4, 0.95, 0.27]], ["#ff5fa2", "#26d0c0"], { gap: 0.07, size: 0.15 });
    u.ring(m, 0, 0.95, 0.27, 0.4, ["#ffc93c", "#ff5fa2", "#26d0c0"], 0, Math.PI, 0.08);
    u.line(m, [[0.4, 0.95, 0.27], [0.4, 0.05, 0.27]], ["#ff5fa2", "#26d0c0"], { gap: 0.07, size: 0.15 });
    juke.push(group);
  });
  extra("chandelier", (p, g, u) => {
    const y = 2.1;
    p.shape(cyl(1, 8), at(ID, 0, 2.6, 0.9, [0.012, 0.7, 0.012]), "#b07f2c");
    for (const [q, h] of [[0.42, 0], [0.24, 0.2]]) {
      p.shape(torus(0.045, 40), at(ID, 0, y + h, 0.9, [q, q, q], 0, 0, Math.PI / 2), "#d9a441");
      for (let i = 0; i < 12; i++) {
        const [x, z] = [Math.cos(i * 0.5236) * q, 0.9 + Math.sin(i * 0.5236) * q];
        g.shape(ball(8), at(ID, x, y + h + 0.05, z, [0.016, 0.034, 0.016]), "#ffdf9e");
        u.add(ID, x, y + h + 0.06, z, "#ffe9c0", 0.2, -100);
        for (let k = 0; k < 3; k++) p.shape(ball(8), at(ID, x, y + h - 0.05 - k * 0.045, z, 0.016), "#e8f4ff");
      }
    }
  });
  extra("tub", (p, _, u) => {
    p.shape(cyl(1, 40, true), at(ID, 0.7, 0.36, 0.9, [0.95, 0.72, 0.95]), "#94562e");
    for (let i = 0; i < 40; i++) p.box(at(ID, 0.7 + Math.cos(i * 0.157) * 0.95, 0, 0.9 + Math.sin(i * 0.157) * 0.95, 1, -i * 0.157), [0, 0, -0.07], [0.03, 0.74, 0.07], i % 2 ? "#a8672f" : "#94562e");
    p.shape(cyl(1, 40), at(ID, 0.7, 0.62, 0.9, [0.92, 0.02, 0.92]), "#58c8e0");
    p.shape(torus(0.05, 40), at(ID, 0.7, 0.74, 0.9, 0.95, 0, 0, Math.PI / 2), "#c98f4a");
    for (let i = 0; i < 60; i++) u.add(ID, 0.7 + Math.cos(i * 2.4) * 0.85 * Math.sqrt(i / 60), 0.65, 0.9 + Math.sin(i * 2.4) * 0.85 * Math.sqrt(i / 60), "#bff0ff", 0.09, -100);
  });
  // ---- Who comes ----
  const seats: V3[] = [[-1.45, 0, -0.1], [1.9, 0, 0.35], [-0.35, 0, -3.2], [0.9, 0, 2.35], [2.35, 0, -1.2], [-0.95, 0, 2]];
  const crowd = guests.map((g, i) => {
    const figure = new Figure(o.mats, { ...g.look }, 1);
    figure.group.position.set(...seats[i]);
    figure.group.rotation.y = Math.atan2(0.4 - seats[i][0], 0.4 - seats[i][2]);
    if (g.id === "ray") figure.group.scale.setScalar(0.74);
    figure.group.visible = false;
    o.add(figure.group);
    return { id: g.id, figure, dance: g.id === "peaches" };
  });
  o.ticks.push((t, dt) => {
    for (const c of crowd)
      if (c.figure.group.visible) {
        c.figure.animate(dt, 0, !e.still && Math.sin(t * 0.6 + c.figure.group.position.x * 3) > 0.75);
        if (c.dance && !e.still) c.figure.group.rotation.y = Math.PI + Math.sin(t * 2.4) * 0.7;
      }
  });
  const added = new Set<string>();
  const [boxes, circles] = [o.solids.boxes.length, o.solids.circles.length];
  o.onFinish = (result) => {
    for (const [id, g] of Object.entries(extras)) g.visible = result.includes(id);
    for (const w of wired) w.power = result.includes("wiring") ? 5 : 0;
    o.solids.boxes.length = boxes;
    o.solids.circles.length = circles;
    if (result.includes("table")) o.solids.boxes.push([-0.52, 0.88, 2.02, 1.67]);
    if (result.includes("tub")) o.solids.circles.push({ x: 0.7, z: 0.9, r: 1 });
    if (result.includes("jukebox")) o.solids.boxes.push([-0.1, -4.5, 0.8, -3.85]);
    for (const c of crowd) {
      c.figure.group.visible = result.includes(c.id);
      if (c.figure.group.visible) o.solids.circles.push({ x: c.figure.group.position.x, z: c.figure.group.position.z, r: 0.35 });
    }
    added.clear();
  };
  return { host: { x: -0.35, z: -1.6, ry: 0.4 }, game: { x: 1, z: -1.3, r: 1.2 }, looks: { wall: { x: 2.6, z: 1, r: 0.8 } } };
};

const SETS: Record<string, Set> = { "avhana-health": doctor, "indicator-health": den, "lunchbox-league": kitchen, "formstone-labs": workshop, vacancy: empty };

export function buildRoom(id: string, mats: Materials, fonts: SignPainter["fonts"], aniso: number, phone: boolean, done: string[] | undefined, e: RoomEvents): Room | null {
  const text = rooms[id];
  const set = SETS[id];
  if (!text || !set) return null;
  const room = new Interior(mats, fonts, aniso, phone) as Room;
  room.people = [];
  const spots = set(room, e);
  // The door knows where it leads; the rest is told here.
  room.spots[0].act = e.leave;
  room.finish();
  let finished = !!done;
  const inner = room.onFinish;
  room.onFinish = (result, quick) => {
    finished = true;
    inner(result, quick);
  };
  if (done) inner(done, true);
  const talk = { n: 0, was: false };
  const chat = () => {
    if (finished !== talk.was) Object.assign(talk, { n: 0, was: finished });
    const lines = finished ? text.host.after : text.host.lines;
    e.say(text.host.name, lines[talk.n++ % lines.length]);
  };
  if (spots.host) {
    const { x, z, ry } = spots.host;
    const figure = new Figure(mats, { ...text.host.look });
    figure.group.position.set(x, 0, z);
    figure.group.rotation.y = ry;
    room.scene.add(figure.group);
    room.solids.circles.push({ x, z, r: 0.36 });
    room.people.push({ figure, x, z, name: text.host.name });
    room.spots.push({ x, z, r: 1.15, label: () => `Talk to ${text.host.name}`, act: chat });
  } else room.spots.push({ x: spots.game.x - 0.9, z: spots.game.z, r: 0.9, label: () => `Talk to ${text.host.name}`, act: chat });
  room.spots.push({ x: spots.game.x, z: spots.game.z, r: spots.game.r ?? 1.1, label: () => (finished ? `${text.play} again` : text.play), act: () => e.play(id) });
  for (const [k, p] of Object.entries(spots.looks)) {
    const l = text.looks[k];
    room.spots.push({ x: p.x, z: p.z, r: p.r ?? 0.95, label: () => l.label, act: () => e.say(l.who, l.text) });
  }
  return room;
}
