import * as THREE from "three";
import { Batch, at, pick } from "./build";
import type { Bulbs, SignPainter, Surface } from "./materials";
import { HOUSE_D } from "./layout";

export type Kit = {
  batches: Record<Surface, Batch>;
  signs: Batch;
  painter: SignPainter;
  bulbs: Bulbs;
  screenUv: [number, number, number, number][];
};

const BRICK = ["#9c4a3c", "#8a3d34", "#a85a48", "#7d4a44", "#b06a55"];
const SIDING = ["#8fb0b8", "#d8c58e", "#b9a0b8", "#9fb58c", "#d4a08a", "#c9c4b8"];
const DOORS = ["#1fa39a", "#c2313f", "#26408f", "#e0a021", "#2f6b46", "#d8528c", "#5a2f6b"];
const TRIM = ["#f4ede1", "#e8dfd0", "#3a5a50", "#7a3030"];
const LIT = ["#f5b04e", "#ee9c3a", "#f7c06a", "#e88f38"];
const DARK = "#1c2547";

export type HouseStyle = {
  w: number;
  floors: 2 | 3;
  surface: "brick" | "formstone" | "siding";
  tint: string;
  door: string;
  trim: string;
  porch: boolean;
  bay: boolean;
  dark?: boolean;
};

export function randomStyle(r: () => number, w: number, over: Partial<HouseStyle> = {}): HouseStyle {
  const surface = pick(r, ["brick", "brick", "formstone", "formstone", "siding"] as const);
  return {
    w,
    floors: r() < 0.35 ? 3 : 2,
    surface,
    tint:
      surface === "brick" ? pick(r, BRICK) : surface === "siding" ? pick(r, SIDING) : pick(r, ["#ffffff", "#f3e6d2", "#dfe0d6"]),
    door: pick(r, DOORS),
    trim: pick(r, TRIM),
    porch: false,
    bay: false,
    ...over,
  };
}

export const houseHeight = (floors: number) => 0.7 + floors * 3.05 + 0.5;

function window_(kit: Kit, m: THREE.Matrix4, x: number, y: number, w: number, h: number, o: number, trim: string, glass: string) {
  const { plain, glow } = kit.batches;
  plain.box(m, [x - w / 2 - 0.12, y - 0.14, o], [x + w / 2 + 0.12, y, o + 0.16], "#f4ede1");
  plain.box(m, [x - w / 2 - 0.1, y, o], [x + w / 2 + 0.1, y + h + 0.14, o + 0.07], trim);
  glow.quad(m, [x - w / 2, y, o + 0.08], [x + w / 2, y, o + 0.08], [x + w / 2, y + h, o + 0.08], [x - w / 2, y + h, o + 0.08], glass);
  plain.box(m, [x - w / 2, y + h / 2 - 0.035, o + 0.07], [x + w / 2, y + h / 2 + 0.035, o + 0.12], trim);
}

/** One rowhouse. The origin of `m` is the middle of the front wall at pavement level. */
export function rowhouse(kit: Kit, m: THREE.Matrix4, s: HouseStyle, r: () => number) {
  const { plain } = kit.batches;
  const half = s.w / 2;
  const h = houseHeight(s.floors);
  const wall = kit.batches[s.surface];
  const glass = () => (s.dark ? "#141a33" : r() < 0.62 ? pick(r, LIT) : DARK);

  wall.box(m, [-half, 0, -HOUSE_D], [half, h, 0], s.tint, s.surface === "formstone" ? 4 : 2.4);
  // Cornice, with snow sitting on it.
  plain.box(m, [-half, h - 0.55, 0], [half, h, 0.38], s.trim);
  plain.box(m, [-half, h - 0.75, 0], [half, h - 0.55, 0.2], s.trim);
  plain.box(m, [-half, h, -HOUSE_D], [half, h + 0.12, 0.42], "#dfe8ff");
  if (r() < 0.6) {
    const cx = -half + 0.8;
    kit.batches.brick.box(m, [cx - 0.4, h, -4], [cx + 0.4, h + 1.4, -3.2], "#8a3d34");
  }

  const flip = r() < 0.5 ? 1 : -1;
  const dx = flip * (half - 1.3);
  const floor = 0.62;
  // Door, transom and the marble steps.
  plain.box(m, [dx - 0.68, floor, 0], [dx + 0.68, floor + 2.95, 0.1], s.trim);
  plain.box(m, [dx - 0.52, floor, 0.1], [dx + 0.52, floor + 2.2, 0.16], s.door);
  kit.batches.glow.box(m, [dx - 0.52, floor + 2.32, 0.1], [dx + 0.52, floor + 2.78, 0.13], s.dark ? DARK : "#ffd58a");
  kit.batches.glow.box(m, [dx + 0.34, floor + 1.02, 0.16], [dx + 0.42, floor + 1.1, 0.22], "#ffdf8a");
  const deck = s.porch ? 2.5 : 0;
  for (let i = 0; i < 3; i++) {
    const top = floor - i * 0.2;
    plain.box(m, [dx - 0.8, 0, deck], [dx + 0.8, top, deck + 0.4 + i * 0.34], "#f7f4ee");
  }
  if (s.porch) {
    plain.box(m, [-half + 0.06, 0, 0], [half - 0.06, floor, deck], "#6d6470");
    const top = 3.55;
    for (const px of [-half + 0.25, half - 0.25])
      plain.box(m, [px - 0.1, floor, deck - 0.3], [px + 0.1, top, deck - 0.1], s.trim);
    plain.box(m, [-half + 0.04, top, 0], [half - 0.04, top + 0.28, deck + 0.12], s.trim);
    plain.box(m, [-half + 0.04, top + 0.28, 0], [half - 0.04, top + 0.42, deck + 0.16], "#dfe8ff");
    const [rx0, rx1] = flip > 0 ? [-half + 0.3, dx - 0.85] : [dx + 0.85, half - 0.3];
    plain.box(m, [rx0, floor + 0.75, deck - 0.24], [rx1, floor + 0.84, deck - 0.14], s.trim);
    for (let x = rx0 + 0.15; x < rx1; x += 0.32)
      plain.box(m, [x - 0.03, floor, deck - 0.22], [x + 0.03, floor + 0.75, deck - 0.16], s.trim);
  }

  // Parlour window, sometimes with a painted screen.
  const px = -flip * 1.1;
  window_(kit, m, px, floor + 0.75, 1.7, 1.75, 0, s.trim, glass());
  if (!s.dark && r() < 0.3) {
    const y = floor + 0.77;
    kit.signs.quad(m, [px - 0.83, y, 0.125], [px + 0.83, y, 0.125], [px + 0.83, y + 0.86, 0.125], [px - 0.83, y + 0.86, 0.125], "#ffffff", pick(r, kit.screenUv));
  }

  for (let f = 1; f < s.floors; f++) {
    const y = 0.7 + f * 3.05 + 0.7;
    if (s.bay && f === 1) {
      const b0 = y - 0.7;
      wall.box(m, [-1.75, b0, 0], [1.75, b0 + 2.7, 0.85], s.tint, s.surface === "formstone" ? 4 : 2.4);
      plain.box(m, [-1.9, b0 + 2.7, 0], [1.9, b0 + 2.9, 1], s.trim);
      plain.box(m, [-1.85, b0 + 2.9, 0], [1.85, b0 + 3, 0.95], "#dfe8ff");
      for (const wx of [-1.1, 0, 1.1]) window_(kit, m, wx, y, 0.8, 1.55, 0.85, s.trim, glass());
    } else {
      for (const wx of [-1.45, 1.45]) window_(kit, m, wx, y, 1.05, 1.6, 0, s.trim, glass());
    }
  }
  // Alley side.
  const back = at(m, 0, 0, -HOUSE_D, 1, Math.PI);
  plain.box(back, [-1.9, 0, 0], [-0.95, 2.2, 0.08], pick(r, DOORS));
  for (let f = 0; f < s.floors; f++)
    window_(kit, back, 1.2, 1.4 + f * 3.05, 1, 1.4, 0, "#e8dfd0", glass());
  return { doorX: dx, height: h, deck };
}

/** The folk-art window screens Baltimore rowhouses are known for. */
export function paintedScreens(p: SignPainter) {
  const scene = (sky: string, roof: string) =>
    p.paint(196, 100, (c, w, h) => {
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#5fa05a";
      c.fillRect(0, 58, w, 42);
      c.fillStyle = "#6db6d8";
      c.beginPath();
      c.ellipse(130, 84, 58, 14, 0, 0, 7);
      c.fill();
      c.fillStyle = "#2f6b46";
      for (const [x, y, s] of [[20, 44, 18], [174, 42, 20], [150, 48, 12]]) {
        c.beginPath();
        c.arc(x, y, s, 0, 7);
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
      c.fillStyle = "#fff";
      for (const x of [112, 142]) {
        c.beginPath();
        c.ellipse(x, 82, 9, 5, 0, 0, 7);
        c.fill();
        c.fillRect(x + 5, 70, 3, 11);
      }
    });
  return [scene("#a9d8ef", "#c2313f"), scene("#f6c79a", "#b8323a")];
}
