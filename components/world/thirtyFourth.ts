import * as THREE from "three";
import { projects, studio, vacancy } from "@/lib/content";
import { at, facing, pick, seeded } from "./build";
import { HOUSE_W, houseX, type Circle } from "./layout";
import { HOLIDAY } from "./materials";
import { houseHeight, randomStyle, rowhouse, type Kit } from "./rowhouse";

type P3 = [number, number, number];
const FRONT = 12;

/** Lights along the roofline and down the corners. */
function outline(kit: Kit, m: THREE.Matrix4, h: number, colors: string | string[], o = 0.5) {
  const x = HOUSE_W / 2 - 0.15;
  kit.bulbs.line(m, [[-x, 0.8, 0.2], [-x, h - 0.1, o], [x, h - 0.1, o], [x, 0.8, 0.2]], colors);
}
const swag = (kit: Kit, m: THREE.Matrix4, y: number, o: number, colors: string | string[], dips = 3) => {
  const pts: P3[] = [];
  for (let i = 0; i <= dips * 6; i++) {
    const t = i / (dips * 6);
    pts.push([(t - 0.5) * (HOUSE_W - 0.4), y - Math.abs(Math.sin(t * dips * Math.PI)) * 0.4, o]);
  }
  kit.bulbs.line(m, pts, colors, { gap: 0.28 });
};

export function tree(kit: Kit, m: THREE.Matrix4, h: number, colors: string | string[] = HOLIDAY, on?: number) {
  const { plain } = kit.batches;
  plain.shape(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 8), at(m, 0, 0.2, 0), "#4a3327");
  for (let i = 0; i < 3; i++) {
    const r = h * (0.32 - i * 0.075);
    plain.shape(new THREE.ConeGeometry(r, h * 0.42, 12), at(m, 0, h * (0.32 + i * 0.24), 0), "#1f5a3d");
  }
  const list = Array.isArray(colors) ? colors : [colors];
  const n = Math.round(h * 22);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a = t * h * 9;
    const r = h * 0.34 * (1 - t) + 0.05;
    kit.bulbs.add(m, Math.cos(a) * r, h * (0.14 + t * 0.84), Math.sin(a) * r, list[i % list.length], 0.3, on);
  }
  kit.bulbs.add(m, 0, h * 1.04, 0, "#ffe9a0", 0.85, on);
}

function snowman(kit: Kit, m: THREE.Matrix4) {
  const { plain } = kit.batches;
  for (const [y, r] of [[0.45, 0.5], [1.12, 0.36], [1.62, 0.25]])
    plain.shape(new THREE.SphereGeometry(r, 14, 10), at(m, 0, y, 0), "#f4f7ff");
  plain.shape(new THREE.ConeGeometry(0.05, 0.3, 8).rotateX(Math.PI / 2), at(m, 0, 1.62, 0.36), "#ff8a2b");
  plain.shape(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12), at(m, 0, 1.98, 0), "#1a1420");
  plain.shape(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), at(m, 0, 1.84, 0), "#1a1420");
  for (const x of [-0.08, 0.08]) plain.shape(new THREE.SphereGeometry(0.03, 6, 6), at(m, x, 1.7, 0.23), "#1a1420");
}

function candyCane(kit: Kit, m: THREE.Matrix4, h = 1.7) {
  const n = 14;
  const curve = (t: number): P3 =>
    t < 0.65 ? [0, (t / 0.65) * h, 0] : [0.3 - Math.cos(((t - 0.65) / 0.35) * Math.PI) * 0.3, h + Math.sin(((t - 0.65) / 0.35) * Math.PI) * 0.3, 0];
  for (let i = 0; i < n; i++) {
    const p = curve(i / (n - 1));
    kit.batches.plain.shape(new THREE.SphereGeometry(0.1, 8, 6), at(m, ...p), i % 2 ? "#e02c3e" : "#ffffff");
  }
}

/** Tributes to the sculptures the late Jim Pollock made on this block. */
function hubcapTree(kit: Kit, m: THREE.Matrix4) {
  const { plain } = kit.batches;
  plain.shape(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 8), at(m, 0, 2.1, 0), "#777788");
  for (let row = 0; row < 6; row++) {
    const count = 6 - row;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.62;
      const y = 0.75 + row * 0.62;
      const disc = new THREE.CylinderGeometry(0.29, 0.31, 0.06, 18).rotateX(Math.PI / 2);
      plain.shape(disc, at(m, x, y, 0.1), row % 2 ? "#98a2b8" : "#7f8aa3");
      plain.shape(new THREE.TorusGeometry(0.19, 0.022, 6, 16), at(m, x, y, 0.14), "#525c78");
      plain.shape(new THREE.SphereGeometry(0.08, 8, 6), at(m, x, y, 0.14), "#f6f8ff");
      kit.bulbs.add(m, x + 0.31, y + 0.2, 0.18, HOLIDAY[(i + row) % 6], 0.3);
    }
  }
  kit.bulbs.add(m, 0, 4.45, 0.1, "#ffffff", 1.3);
}

function star(kit: Kit, m: THREE.Matrix4, x: number, y: number, o: number, r: number, color: string) {
  const pts: P3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.42 : r;
    pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k, o]);
  }
  kit.bulbs.line(m, pts, color, { gap: 0.22 });
}

function crab(kit: Kit, m: THREE.Matrix4, x: number, y: number, o: number) {
  const b = (dx: number, dy: number) => [x + dx, y + dy, o] as P3;
  const red = "#ff4a3a";
  const shell: P3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    shell.push(b(Math.cos(a) * 1.15, Math.sin(a) * 0.62));
  }
  kit.bulbs.line(m, shell, red, { gap: 0.2 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      kit.bulbs.line(m, [b(s * 1.05, -0.1 - i * 0.18), b(s * 1.65, 0.05 - i * 0.28), b(s * 1.95, -0.45 - i * 0.26)], red, { gap: 0.22 });
    kit.bulbs.line(m, [b(s * 0.95, 0.35), b(s * 1.6, 0.75), b(s * 1.35, 1.35), b(s * 1.75, 1.1), b(s * 1.9, 1.45)], red, { gap: 0.2 });
    kit.bulbs.add(m, x + s * 0.3, y + 0.15, o + 0.02, "#ffffff", 0.5);
  }
  // Santa hat, slightly askew.
  kit.bulbs.line(m, [b(-0.6, 0.72), b(0.6, 0.72)], "#ffffff", { gap: 0.17 });
  kit.bulbs.line(m, [b(-0.5, 0.85), b(0.35, 1.7), b(0.5, 0.85)], "#ff2a3c", { gap: 0.18 });
  kit.bulbs.add(m, x + 0.42, y + 1.78, o, "#ffffff", 0.7);
}

function menorah(kit: Kit, m: THREE.Matrix4, x: number, y: number, o: number) {
  const blue = "#4aa8ff";
  for (let i = 1; i <= 4; i++)
    kit.bulbs.ring(m, x, y + 1.5, o, i * 0.42, blue, Math.PI, Math.PI * 2, 0.2);
  kit.bulbs.line(m, [[x, y - 0.6, o], [x, y + 1.7, o]], blue, { gap: 0.2 });
  kit.bulbs.line(m, [[x - 0.6, y - 0.6, o], [x + 0.6, y - 0.6, o]], blue, { gap: 0.2 });
  for (let i = -4; i <= 4; i++) kit.bulbs.add(m, x + i * 0.42, y + (i ? 1.72 : 1.95), o, "#ffc46b", 0.7);
}

function marquee(kit: Kit, m: THREE.Matrix4, text: string, y: number, o: number, opts: { bg?: string; fg?: string; w?: number; h?: number } = {}) {
  const w = opts.w ?? 5.2;
  const h = opts.h ?? 1.05;
  const uv = kit.painter.sign(text, { bg: opts.bg, fg: opts.fg, w: 500, h: Math.round((500 * h) / w) });
  kit.batches.plain.box(m, [-w / 2 - 0.1, y - 0.1, o - 0.16], [w / 2 + 0.1, y + h + 0.1, o - 0.02], "#2b1a2a");
  kit.signs.quad(m, [-w / 2, y, o], [w / 2, y, o], [w / 2, y + h, o], [-w / 2, y + h, o], "#ffffff", uv);
  const [x, t, b] = [w / 2 + 0.08, y + h + 0.08, y - 0.08];
  kit.bulbs.line(m, [[-x, b, o], [x, b, o], [x, t, o], [-x, t, o], [-x, b, o]], "#ffd98a", { gap: 0.3, size: 0.28 });
}

const LOGO = ["#c4a67d", "#8b8178", "#a69882", "#9b9b82", "#b8a88a", "#7a7268"];

/** The project houses, each dressed for what it makes. */
const displays: Record<string, (kit: Kit, m: THREE.Matrix4, h: number, solid: (x: number, o: number, r: number) => void) => void> = {
  "lunchbox-league": (kit, m, h, solid) => {
    marquee(kit, m, "Lunchbox League", 3.95, 2.72, { bg: "#c2313f" });
    outline(kit, m, h, ["#ff3b4e", "#ffc93c"]);
    // A lunchbox big enough for a rowhouse.
    const { plain, glow } = kit.batches;
    const b = at(m, -1.3, 0.1, 4.3);
    plain.box(b, [-1.1, 0, -0.45], [1.1, 1.45, 0.45], "#1fa39a");
    plain.box(b, [-1.14, 0.98, -0.49], [1.14, 1.08, 0.49], "#fff6e4");
    plain.shape(new THREE.TorusGeometry(0.36, 0.07, 8, 16, Math.PI), at(b, 0, 1.45, 0), "#ffc93c");
    glow.box(b, [-0.14, 0.88, 0.45], [0.14, 1.16, 0.55], "#ffc93c");
    star(kit, b, 0, 0.48, 0.5, 0.42, "#ffe28a");
    kit.bulbs.line(b, [[-1.1, 0, 0.5], [1.1, 0, 0.5], [1.1, 1.45, 0.5], [-1.1, 1.45, 0.5], [-1.1, 0, 0.5]], "#ff5fa2", { gap: 0.3 });
    plain.shape(new THREE.SphereGeometry(0.36, 14, 10), at(m, 0.5, 0.36, 4.5, [1, 0.92, 1]), "#d8283a");
    plain.shape(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 6), at(m, 0.5, 0.78, 4.5), "#4a3327");
    solid(-1.3, 4.3, 1.2);
  },
  "indicator-health": (kit, m, h, solid) => {
    marquee(kit, m, "Indicator Health", 3.05, 0.3, { bg: "#26408f" });
    outline(kit, m, h, ["#3aa0ff", "#ffffff"]);
    // A pulse across the roofline, and a bar chart made of Christmas trees.
    const y = h + 1;
    kit.bulbs.line(m, [[-2.9, y, 0.3], [-1.3, y, 0.3], [-0.9, y + 0.4, 0.3], [-0.5, y - 0.4, 0.3], [0, y + 1.7, 0.3], [0.5, y - 0.8, 0.3], [0.9, y + 0.3, 0.3], [1.3, y, 0.3], [2.9, y, 0.3]], "#ff4a6a", { gap: 0.17, size: 0.42 });
    [1.1, 1.7, 2.4].forEach((t, i) => tree(kit, at(m, -2.1 + i * 1.25, 0, 4.1), t, ["#3aa0ff", "#31e07a", "#ffc93c"][i]));
    solid(-0.9, 4.1, 1.5);
  },
  "avhana-health": (kit, m, h, solid) => {
    marquee(kit, m, "Avhana Health", 3.95, 2.72, { bg: "#1b6b66" });
    outline(kit, m, h, ["#31e07a", "#ffffff"]);
    kit.bulbs.line(m, [[-1.1, h - 2.2, 0.5], [-0.3, h - 3, 0.5], [1.3, h - 1, 0.5]], "#31e07a", { gap: 0.16, size: 0.44 });
    // Realtor's sign.
    const { plain } = kit.batches;
    const s = at(m, -1.6, 0, 4.4);
    plain.box(s, [-0.9, 0, -0.05], [-0.8, 2.1, 0.05], "#f4ede1");
    plain.box(s, [-0.9, 1.95, -0.05], [1.35, 2.05, 0.05], "#f4ede1");
    const uv = kit.painter.paint(260, 170, (c, w, hh) => {
      c.fillStyle = "#fff6e4";
      c.fillRect(0, 0, w, hh);
      c.fillStyle = "#c2313f";
      c.fillRect(0, 0, w, 96);
      c.textAlign = "center";
      c.fillStyle = "#fff6e4";
      c.font = `700 72px ${kit.painter.sans}`;
      c.fillText("Sold", w / 2, 73);
      c.fillStyle = "#2b1a2a";
      c.font = `700 32px ${kit.painter.sans}`;
      c.fillText("Amalgam Rx, 2021", w / 2, 142, w - 24);
    });
    kit.signs.quad(s, [-0.75, 0.5, 0.06], [1.3, 0.5, 0.06], [1.3, 1.84, 0.06], [-0.75, 1.84, 0.06], "#ffffff", uv);
    solid(-1.6, 4.4, 0.8);
  },
  [studio.id]: (kit, m, h, solid) => {
    marquee(kit, m, studio.name, 3.95, 2.72, { bg: "#7a3030", fg: "#ffe2a8" });
    outline(kit, m, h, "#ffd98a");
    // The logo, as nine panes with six of them lit.
    const { glow, plain } = kit.batches;
    const c = 0.92;
    plain.box(m, [-1.6, h + 0.12, -0.5], [1.6, h + 3.3, -0.3], "#2b1a2a");
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [0, 2]].forEach(([x, y], i) => {
      const x0 = -1.45 + x * (c + 0.07);
      const y0 = h + 2.2 - y * (c + 0.07);
      glow.box(m, [x0, y0, -0.3], [x0 + c, y0 + c, -0.2], new THREE.Color(LOGO[i]).multiplyScalar(1.5));
      kit.bulbs.line(m, [[x0, y0, -0.15], [x0 + c, y0, -0.15], [x0 + c, y0 + c, -0.15], [x0, y0 + c, -0.15], [x0, y0, -0.15]], "#ffdca0", { gap: 0.3, size: 0.26 });
    });
    tree(kit, at(m, -2, 0, 4.1), 2.3, ["#ffd98a", "#ff5fa2"]);
    tree(kit, at(m, 2, 0, 4.1), 2.3, ["#ffd98a", "#ff5fa2"]);
    solid(-2, 4.1, 0.7);
    solid(2, 4.1, 0.7);
  },
  [vacancy.id]: (kit, m, _h, solid) => {
    const { plain } = kit.batches;
    const s = at(m, 1.2, 0, 4.2);
    for (const x of [-1, 1]) plain.box(s, [x - 0.05, 0, -0.05], [x + 0.05, 1.8, 0.05], "#f4ede1");
    const uv = kit.painter.paint(380, 210, (c, w, h) => {
      c.fillStyle = "#ffc93c";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#2b1a2a";
      c.textAlign = "center";
      c.font = `700 60px ${kit.painter.sans}`;
      c.fillText("Your project here", w / 2, 88, w - 30);
      c.font = `400 58px ${kit.painter.script}`;
      c.fillText("inquire within, hon", w / 2, 164, w - 30);
    });
    kit.signs.quad(s, [-1.2, 0.8, 0.07], [1.2, 0.8, 0.07], [1.2, 2.1, 0.07], [-1.2, 2.1, 0.07], "#ffffff", uv);
    plain.box(s, [-1.25, 0.75, -0.02], [1.25, 2.15, 0.05], "#2b1a2a");
    solid(1.2, 4.2, 1.2);
  },
};

export type Blinker = { train: THREE.Vector3[] };

/** The 700 block. Porches on the north side and bay windows on the south, as in life. */
export function thirtyFourthStreet(kit: Kit) {
  const r = seeded(1947);
  const circles: Circle[] = [];
  const homes = new Map([...projects, studio, vacancy].map((p) => [`${p.house.side}${p.house.index}`, p.id]));
  let theme = 0;

  for (const side of ["north", "south"] as const) {
    const north = side === "north";
    for (let i = 0; i < 18; i++) {
      const x = houseX(i);
      const m = facing(x, 0, north ? -FRONT : FRONT, north ? "s" : "n");
      const id = homes.get(side + i);
      const over = north
        ? { floors: 3 as const, porch: true }
        : { floors: 2 as const, bay: true };
      const style = randomStyle(r, HOUSE_W, over);
      if (id === studio.id) Object.assign(style, { surface: "formstone", tint: "#ffffff", door: "#7a3030", trim: "#f4ede1" });
      if (id === vacancy.id) Object.assign(style, { dark: true, bay: true, surface: "brick", tint: "#6d4a4a" });
      if (id === "indicator-health") Object.assign(style, { bay: false, surface: "siding", tint: "#c9d6e4", trim: "#f4ede1" });
      const h = houseHeight(style.floors);
      rowhouse(kit, m, style, r);
      const solid = (lx: number, o: number, rad: number) => {
        const p = new THREE.Vector3(lx, 0, o).applyMatrix4(m);
        circles.push({ x: p.x, z: p.z, r: rad });
      };
      if (id) {
        displays[id]?.(kit, m, h, solid);
        if (!displays[id]) {
          const p = projects.find((q) => q.id === id)!;
          marquee(kit, m, p.name, north ? 3.95 : 3.05, north ? 2.72 : 0.3);
          outline(kit, m, h, HOLIDAY);
        }
        continue;
      }

      const pair = pick(r, [HOLIDAY, ["#ff3b4e", "#31e07a"], ["#ff3b4e", "#ffffff"], ["#ffd98a"], ["#3aa0ff", "#ffffff"], ["#ff5fa2", "#31e07a"]]);
      outline(kit, m, h, pair);
      if (north) swag(kit, m, 3.5, 2.75, pick(r, [HOLIDAY, ["#ffd98a"], ["#ff5fa2"]]));
      else swag(kit, m, 3.4, 0.3, pair, 2);
      const up = north ? 7 : 5.2;
      const yard = (dx: number) => at(m, dx, 0, 4.1);
      switch (theme++ % 11) {
        case 0:
          hubcapTree(kit, yard(0));
          solid(0, 4.1, 1.1);
          break;
        case 1:
          snowman(kit, yard(-1.7));
          snowman(kit, at(yard(-0.4), 0, 0, 0, 0.7));
          candyCane(kit, yard(1.6));
          solid(-1.2, 4.1, 1.1);
          break;
        case 2:
          star(kit, m, 0, up + 0.8, north ? 0.4 : 1.2, 1.5, "#ffe28a");
          tree(kit, yard(1.8), 2.2);
          solid(1.8, 4.1, 0.7);
          break;
        case 3:
          crab(kit, m, 0, north ? 6.6 : h + 1, north ? 0.4 : 0.3);
          candyCane(kit, yard(-2));
          candyCane(kit, yard(1.5));
          break;
        case 4:
          for (let k = 0; k < 4; k++) candyCane(kit, yard(-2.3 + k * 1.3), 1.1 + (k % 2) * 0.5);
          break;
        case 5:
          menorah(kit, m, 0, north ? 5.6 : h + 0.7, north ? 0.4 : 0.2);
          break;
        case 6: {
          kit.bulbs.ring(m, 0, north ? 7 : h + 1.4, 0.35, 1.3, "#ffffff");
          const cy = north ? 7 : h + 1.4;
          kit.bulbs.line(m, [[0, cy + 1.3, 0.35], [0, cy - 1.3, 0.35]], "#ffffff");
          for (const s of [-1, 1]) kit.bulbs.line(m, [[0, cy, 0.35], [s * 0.92, cy - 0.92, 0.35]], "#ffffff");
          tree(kit, yard(-1.8), 1.8, "#ffffff");
          solid(-1.8, 4.1, 0.6);
          break;
        }
        case 7:
          for (let k = 0; k < 5; k++) kit.bulbs.ring(m, -2 + k, up + (k % 2) * 0.9, north ? 0.35 : 1.2, 0.36, HOLIDAY[k]);
          snowman(kit, yard(1.7));
          solid(1.7, 4.1, 0.55);
          break;
        case 8:
          for (let y = 4.4; y < h - 0.6; y += 0.75) kit.bulbs.line(m, [[-2.7, y, north ? 0.3 : 1], [2.7, y, north ? 0.3 : 1]], pair, { gap: 0.55 });
          break;
        case 9:
          tree(kit, yard(-1.9), 2.6, ["#ff5fa2"]);
          tree(kit, yard(1.9), 1.7, ["#3aa0ff"]);
          solid(-1.9, 4.1, 0.8);
          solid(1.9, 4.1, 0.6);
          break;
        default:
          marquee(kit, m, pick(r, ["Merry Christmas, hon", "Peace on 34th", "Santa parks here"]), north ? 3.95 : h - 2.9, north ? 2.72 : 1.15, { bg: "#1f5a3d", w: 4.6, h: 0.9 });
      }
    }
  }

  // Strings of lights from roof to roof.
  const I = new THREE.Matrix4();
  for (let i = 0; i <= 18; i++) {
    const x = -54 + i * 6;
    for (const s of [-1, 1]) {
      const pts: P3[] = [];
      for (let k = 0; k <= 14; k++) {
        const t = k / 14;
        const z = -11.5 + 23 * t;
        const top = 10.2 + (7.2 - 10.2) * t;
        pts.push([x + (s < 0 ? 0 : t * 6 * (i < 18 ? 1 : 0)), top - Math.sin(t * Math.PI) * 1.9, z]);
      }
      if (s < 0 || i % 2) kit.bulbs.line(I, pts, HOLIDAY, { gap: 0.62, size: 0.42 });
    }
  }
  return { circles };
}
