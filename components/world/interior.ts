import * as THREE from "three";
import { at, ball, Batch, cone, cyl, ID, pick, seeded, torus, type Color, type V3 } from "./build";
import { Bulbs, bulbMaterial, HOLIDAY, lit, SignPainter, uniforms, type Materials } from "./materials";

/** A rowhouse is narrow. The street is at +z, the alley at -z. */
export const ROOM = { x0: -3.1, x1: 3.1, z0: -4.5, z1: 4.2, h: 2.95 };
export type Wall = "n" | "s" | "e" | "w";
type Where = Wall | "in" | "top";
type Box = [x0: number, z0: number, x1: number, z1: number];
export type RoomSpot = { x: number; z: number; r: number; label: () => string; act: () => void };
type Lamp = { x: number; y: number; z: number; color: string; power: number; reach: number };
type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** Furniture you can't walk through. */
export class Furnishings {
  readonly boxes: Box[] = [];
  readonly circles: { x: number; z: number; r: number }[] = [];
  resolve(p: { x: number; z: number }, r: number) {
    for (let pass = 0; pass < 2; pass++) {
      for (const [x0, z0, x1, z1] of this.boxes) {
        const cx = Math.max(x0, Math.min(x1, p.x));
        const cz = Math.max(z0, Math.min(z1, p.z));
        const [dx, dz] = [p.x - cx, p.z - cz];
        const d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-5) {
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          // Right inside it: leave by the nearest side.
          const out = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z];
          const i = out.indexOf(Math.min(...out));
          if (i < 2) p.x = i ? x1 + r : x0 - r;
          else p.z = i === 3 ? z1 + r : z0 - r;
        }
      }
      for (const c of this.circles) {
        const [dx, dz] = [p.x - c.x, p.z - c.z];
        const d = Math.hypot(dx, dz) || 1e-5;
        if (d < r + c.r) {
          p.x = c.x + (dx / d) * (r + c.r);
          p.z = c.z + (dz / d) * (r + c.r);
        }
      }
    }
    p.x = Math.max(ROOM.x0 + r, Math.min(ROOM.x1 - r, p.x));
    p.z = Math.max(ROOM.z0 + r, Math.min(ROOM.z1 - r, p.z));
  }
}

/** One mesh per material, for everything that hangs on the same wall. */
class Part {
  readonly group = new THREE.Group();
  readonly bulbs = new Bulbs();
  private batches = new Map<THREE.Material, Batch>();
  on(m: THREE.Material) {
    let b = this.batches.get(m);
    if (!b) this.batches.set(m, (b = new Batch()));
    return b;
  }
  finish(bulbs: THREE.Material, shadowless: Set<THREE.Material>) {
    for (const [m, b] of this.batches) {
      if (!b.count) continue;
      const mesh = new THREE.Mesh(b.geometry(), m);
      mesh.castShadow = mesh.receiveShadow = !shadowless.has(m);
      this.group.add(mesh);
    }
    if (this.bulbs.count) this.group.add(new THREE.Points(this.bulbs.geometry(), bulbs));
    this.batches.clear();
  }
}

/** A pressed tin ceiling: one square, stamped with a flower. */
const tin: Draw = (c, w) => {
  c.fillStyle = "#e4e0d8";
  c.fillRect(0, 0, w, w);
  const stamp = (path: () => void) => {
    for (const [d, color] of [[-3, "rgba(255,255,255,.75)"], [3, "rgba(70,50,40,.4)"]] as const) {
      c.save();
      c.translate(d, d);
      c.strokeStyle = color;
      c.lineWidth = 5;
      c.beginPath();
      path();
      c.stroke();
      c.restore();
    }
  };
  stamp(() => c.rect(8, 8, w - 16, w - 16));
  stamp(() => c.rect(26, 26, w - 52, w - 52));
  stamp(() => c.arc(w / 2, w / 2, w * 0.11, 0, 7));
  for (let i = 0; i < 8; i++) stamp(() => c.ellipse(w / 2 + Math.cos(i * 0.785) * w * 0.2, w / 2 + Math.sin(i * 0.785) * w * 0.2, w * 0.09, w * 0.045, i * 0.785, 0, 7));
};

const dot = (color: number[]) => {
  const t = new THREE.DataTexture(new Uint8Array(color), 1, 1);
  t.needsUpdate = true;
  return t;
};
const dark = dot([0, 0, 0, 255]);
const open = dot([255, 255, 255, 255]);

/** A room of its own, off the map, with its own lamps. */
export class Interior {
  readonly scene = new THREE.Scene();
  readonly solids = new Furnishings();
  readonly spots: RoomSpot[] = [];
  readonly painter: SignPainter;
  readonly lamps: Lamp[] = [];
  /** Called every frame. */
  readonly ticks: ((t: number, dt: number) => void)[] = [];
  /** What the room does once its game has been played. */
  onFinish: (result: string[], quick: boolean) => void = () => {};
  /** Prints and wallpaper, lit by the room. */
  readonly print: THREE.Material;
  /** Screens and neon, which light themselves. */
  readonly screen: THREE.Material;
  readonly key: THREE.DirectionalLight;
  private parts = Object.fromEntries((["n", "s", "e", "w", "in", "top"] as Where[]).map((k) => [k, new Part()])) as Record<Where, Part>;
  private mine: { dispose(): void }[] = [];
  private bulbs = bulbMaterial();
  private r = seeded(410);

  constructor(
    readonly mats: Materials,
    fonts: SignPainter["fonts"],
    aniso: number,
    phone: boolean,
  ) {
    this.painter = new SignPainter(fonts, aniso, 2048, phone ? 1536 : 2048);
    const t = this.painter.texture();
    this.print = lit({ map: t, shine: [30, 0.06] });
    this.screen = this.painter.material();
    this.mine.push(t, this.print, this.screen, this.bulbs);
    this.scene.background = new THREE.Color("#0b0918");
    this.scene.fog = new THREE.Fog("#0b0918", 60, 250);
    this.scene.add(new THREE.HemisphereLight("#ffe9d0", "#6a4636", 0.75));
    this.key = new THREE.DirectionalLight("#ffdcae", 0.9);
    this.key.position.set(1.6, 7, 2.6);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.02;
    Object.assign(this.key.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 14 });
    this.scene.add(this.key, this.key.target);
    for (const p of Object.values(this.parts)) this.scene.add(p.group);
  }

  part(w: Where) {
    return this.parts[w];
  }
  plain(w: Where = "in") {
    return this.parts[w].on(this.mats.plain);
  }
  glow(w: Where = "in") {
    return this.parts[w].on(this.mats.glow);
  }
  /** A frame flat against a wall: x along it, z out of it. `u` is the room's own x or z. */
  against(w: Wall, u: number, y: number, out = 0) {
    if (w === "n") return at(ID, u, y, ROOM.z0 + out);
    if (w === "s") return at(ID, u, y, ROOM.z1 - out, 1, Math.PI);
    if (w === "w") return at(ID, ROOM.x0 + out, y, u, 1, Math.PI / 2);
    return at(ID, ROOM.x1 - out, y, u, 1, -Math.PI / 2);
  }

  /** A finish that repeats, painted here. */
  skin(size: number, draw: Draw, finish: Parameters<typeof lit>[0] = {}) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d")!, size, size);
    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const m = lit({ map, ...finish });
    this.mine.push(map, m);
    return m;
  }

  /**
   * Four walls, a floor and a ceiling. All of it faces in, so a camera outside
   * sees straight through, and all of it runs on past the corners, so there is
   * still a room around a camera that has backed out through the front.
   */
  shell({ wall, tile = 1, floor, floorTile = 1.6, dado, trim = "#f6efe2", ceiling = "#efe6d6", rail = 0.95 }: { wall: THREE.Material; tile?: number; floor: THREE.Material; floorTile?: number; dado?: THREE.Material | string; trim?: string; ceiling?: string; rail?: number }) {
    const { x0, x1, z0, z1, h } = ROOM;
    const [w, d, past] = [x1 - x0, z1 - z0, 6];
    const [l, r, f, n] = [x0 - past, x1 + past, z1 + past, z0 - past];
    this.part("in").on(floor).quad(ID, [l, 0, f], [r, 0, f], [r, 0, n], [l, 0, n], "#ffffff", [-past / floorTile, -past / floorTile, (w + past) / floorTile, (d + past) / floorTile]);
    this.part("top").on(this.skin(256, tin)).quad(ID, [l, h, n], [r, h, n], [r, h, f], [l, h, f], ceiling, [0, 0, (r - l) / 0.62, (f - n) / 0.62]);
    for (const side of ["n", "s", "e", "w"] as Wall[]) {
      const mid = side === "n" || side === "s" ? (x0 + x1) / 2 : (z0 + z1) / 2;
      const half = (side === "n" || side === "s" ? w : d) / 2 + past;
      const m = this.against(side, mid, 0);
      this.part(side).on(wall).quad(m, [-half, 0, 0], [half, 0, 0], [half, h, 0], [-half, h, 0], "#ffffff", [0, 0, (half * 2) / tile, h / tile]);
      const b = this.plain(side);
      if (dado) {
        const on = typeof dado === "string" ? b : this.part(side).on(dado);
        const color = typeof dado === "string" ? dado : "#ffffff";
        on.quad(m, [-half, 0, 0.03], [half, 0, 0.03], [half, rail, 0.03], [-half, rail, 0.03], color, [0, 0, half * 2, rail]);
        if (typeof dado === "string") for (let x = -half + 0.12; x < half; x += 0.12) b.box(m, [x - 0.006, 0.12, 0.03], [x + 0.006, rail, 0.037], new THREE.Color(dado).multiplyScalar(0.72));
        b.box(m, [-half, rail, 0], [half, rail + 0.07, 0.075], trim);
      }
      b.box(m, [-half, 0, 0], [half, 0.16, 0.05], trim);
      b.box(m, [-half, 0.16, 0], [half, 0.185, 0.035], trim);
      b.box(m, [-half, h - 0.13, 0], [half, h, 0.05], trim);
      b.box(m, [-half, h - 0.06, 0], [half, h, 0.11], trim);
    }
  }

  /** The way back to the street, and the window beside it. */
  front(door: string, leave: () => void, trim = "#f6efe2") {
    const m = this.against("s", -1.55, 0);
    const b = this.plain("s");
    b.box(m, [-0.62, 0, 0], [0.62, 2.62, 0.09], trim);
    b.box(m, [-0.5, 0, 0.05], [0.5, 2.08, 0.13], door);
    for (const [x0, y0, x1, y1] of [[-0.4, 0.14, -0.05, 0.92], [0.05, 0.14, 0.4, 0.92]]) {
      b.box(m, [x0, y0, 0.12], [x1, y1, 0.15], new THREE.Color(door).multiplyScalar(0.82));
      b.box(m, [x0 + 0.05, y0 + 0.05, 0.14], [x1 - 0.05, y1 - 0.05, 0.165], door);
    }
    b.shape(ball(14), at(m, 0.41, 1.02, 0.2, 0.045), "#d9a441");
    b.shape(cyl(1, 10), at(m, 0.41, 1.02, 0.15, [0.018, 0.08, 0.018], 0, 0, Math.PI / 2), "#b07f2c");
    const night = this.view();
    const glass = this.part("s").on(this.screen);
    glass.quad(m, [-0.38, 1.08, 0.135], [0.38, 1.08, 0.135], [0.38, 1.95, 0.135], [-0.38, 1.95, 0.135], "#ffffff", night);
    glass.quad(m, [-0.5, 2.18, 0.1], [0.5, 2.18, 0.1], [0.5, 2.52, 0.1], [-0.5, 2.52, 0.1], "#ffffff", night);
    this.wreath("s", -1.55, 1.52, 0.19, 0.26);
    this.window("s", 1.35, 1.5, trim, night);
    this.plain().box(at(ID, -1.55, 0, 3.75), [-0.5, 0.002, -0.3], [0.5, 0.025, 0.3], "#5a4034");
    this.spots.push({ x: -1.55, z: 3.7, r: 1.05, label: () => "Back to the street", act: leave });
  }
  /** 34th Street through the glass, out of focus. */
  view() {
    return this.painter.paint(256, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1a1844");
      g.addColorStop(0.7, "#3d2a58");
      g.addColorStop(1, "#58425f");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const r = seeded(34);
      for (let i = 0; i < 90; i++) {
        c.globalAlpha = 0.35 + r() * 0.5;
        c.fillStyle = r() < 0.4 ? "#ffd98a" : pick(r, HOLIDAY);
        c.beginPath();
        c.arc(r() * w, h * (0.25 + r() * 0.6), 3 + r() * 9, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    });
  }
  window(w: Wall, u: number, wide: number, trim: string, view: [number, number, number, number], curtain: string | null = "#fff4e2") {
    const m = this.against(w, u, 0);
    const b = this.plain(w);
    const [y0, y1, k] = [0.98, 2.42, wide / 2];
    b.box(m, [-k - 0.12, y0 - 0.1, 0], [k + 0.12, y1 + 0.14, 0.05], trim);
    b.box(m, [-k - 0.18, y0 - 0.14, 0], [k + 0.18, y0 - 0.06, 0.2], trim);
    this.part(w).on(this.screen).quad(m, [-k, y0, 0.055], [k, y0, 0.055], [k, y1, 0.055], [-k, y1, 0.055], "#ffffff", view);
    b.box(m, [-k, (y0 + y1) / 2 - 0.03, 0.05], [k, (y0 + y1) / 2 + 0.03, 0.09], trim);
    b.box(m, [-0.018, y0, 0.05], [0.018, y1, 0.075], trim);
    if (curtain) {
      for (const s of [-1, 1])
        for (let i = 0; i < 7; i++) {
          const x = s * (k + 0.06 - i * 0.05);
          b.shape(cyl(1, 8), at(m, x, (y0 + y1) / 2 - 0.05, 0.12 + (i % 2) * 0.025, [0.034, y1 - y0 + 0.2, 0.034]), i % 2 ? curtain : new THREE.Color(curtain).multiplyScalar(0.86));
        }
      b.shape(cyl(1, 10), at(m, 0, y1 + 0.09, 0.13, [0.018, wide + 0.5, 0.018], 0, Math.PI / 2), "#b07f2c");
    }
    this.part(w).bulbs.line(m, [[-k, y1 + 0.02, 0.14], [k, y1 + 0.02, 0.14]], HOLIDAY, { gap: 0.13, size: 0.1 });
    // Candle in the window.
    b.shape(cyl(1, 10), at(m, 0, y0 + 0.06, 0.12, [0.022, 0.24, 0.022]), "#fffaf0");
    this.part(w).bulbs.add(m, 0, y0 + 0.22, 0.12, "#ffcf7a", 0.17, -100);
  }

  wreath(w: Wall, u: number, y: number, out: number, r: number) {
    const m = this.against(w, u, y, out);
    const b = this.plain(w);
    const rand = seeded(7);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * 6.283;
      b.shape(cone(5), at(m, Math.cos(a) * r, Math.sin(a) * r, rand() * 0.03, [0.045, 0.16, 0.045], 0, a + (i % 2 ? 0.7 : 2.4), (rand() - 0.3) * 0.9), i % 3 ? "#1f5a34" : "#2f7a45");
    }
    for (let i = 0; i < 9; i++) b.shape(ball(8), at(m, Math.cos(i * 0.7) * r, Math.sin(i * 0.7) * r, 0.05, 0.024), "#d8283a");
    for (const s of [-1, 1]) b.shape(ball(10), at(m, s * 0.07, -r, 0.06, [0.075, 0.045, 0.03], 0, s * 0.4), "#d8283a");
  }

  /** Something in a frame. Returns where to stand to look at it. */
  picture(w: Wall, u: number, y: number, wide: number, high: number, draw: Draw, frame = "#b07f2c", bright = false) {
    const m = this.against(w, u, y);
    const b = this.plain(w);
    const [x, h] = [wide / 2, high / 2];
    b.box(m, [-x - 0.05, -h - 0.05, 0], [x + 0.05, h + 0.05, 0.045], frame);
    const px = Math.min(900, Math.round(wide * 420));
    const uv = this.painter.paint(px, Math.round((px * high) / wide), draw);
    this.part(w)
      .on(bright ? this.screen : this.print)
      .quad(m, [-x, -h, 0.05], [x, -h, 0.05], [x, h, 0.05], [-x, h, 0.05], "#ffffff", uv);
    return m;
  }

  /** Lettering in glass tube: a dark board and words that glow. */
  neon(w: Wall, u: number, y: number, wide: number, text: string, color: string, font: "script" | "deco" | "block" = "script") {
    const high = wide * 0.3;
    this.picture(
      w,
      u,
      y,
      wide,
      high,
      (c, W, H) => {
        c.fillStyle = "#17111f";
        c.fillRect(0, 0, W, H);
        let size = H * 0.72;
        c.textAlign = "center";
        c.textBaseline = "middle";
        do c.font = `${(size -= 2)}px ${this.painter.fonts[font]}`;
        while (c.measureText(text).width > W * 0.88);
        c.shadowColor = color;
        c.strokeStyle = color;
        c.lineJoin = "round";
        for (const [blur, line, alpha] of [[H * 0.35, H * 0.05, 0.7], [H * 0.12, H * 0.035, 1]]) {
          c.shadowBlur = blur;
          c.lineWidth = line;
          c.globalAlpha = alpha;
          c.strokeText(text, W / 2, H * 0.54);
        }
        c.shadowBlur = 0;
        c.fillStyle = "#fff8f0";
        c.fillText(text, W / 2, H * 0.54);
      },
      "#0e0a14",
      true,
    );
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: Color, solid = false, w: Where = "in") {
    this.plain(w).box(ID, [x0, y0, z0], [x1, y1, z1], color);
    if (solid) this.solids.boxes.push([x0, z0, x1, z1]);
  }

  table(x: number, z: number, w: number, d: number, top: string, leg: string, high = 0.76) {
    const b = this.plain();
    const m = at(ID, x, 0, z);
    b.box(m, [-w / 2, high - 0.05, -d / 2], [w / 2, high, d / 2], top);
    b.box(m, [-w / 2 + 0.06, high - 0.15, -d / 2 + 0.06], [w / 2 - 0.06, high - 0.05, d / 2 - 0.06], leg);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.shape(cyl(1.35, 12), at(m, sx * (w / 2 - 0.1), (high - 0.1) / 2, sz * (d / 2 - 0.1), [0.026, high - 0.1, 0.026]), leg);
    this.solids.boxes.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
  }
  chair(x: number, z: number, ry: number, seat: string, metal = "#c9ced6") {
    const b = this.plain();
    const m = at(ID, x, 0, z, 1, ry);
    b.shape(cyl(1, 22), at(m, 0, 0.45, 0, [0.21, 0.06, 0.21]), seat);
    b.shape(torus(0.09, 22), at(m, 0, 0.42, 0, [0.2, 0.2, 0.2], 0, 0, Math.PI / 2), metal);
    b.box(m, [-0.19, 0.62, -0.21], [0.19, 0.92, -0.165], seat);
    for (const s of [-1, 1]) {
      b.shape(cyl(1, 8), at(m, s * 0.16, 0.66, -0.19, [0.013, 0.5, 0.013]), metal);
      for (const f of [-1, 1]) b.shape(cyl(1, 8), at(m, s * 0.17, 0.21, f * 0.15, [0.013, 0.43, 0.013], 0, s * 0.08, -f * 0.08), metal);
    }
    this.solids.circles.push({ x, z, r: 0.2 });
  }
  /** Still in the plastic. */
  couch(x: number, z: number, ry: number, color: string, wide = 1.9) {
    const m = at(ID, x, 0, z, 1, ry);
    const b = this.part("in").on(this.mats.car);
    const lo = new THREE.Color(color).multiplyScalar(0.82);
    const k = wide / 2;
    const n = Math.round(wide / 0.62);
    b.box(m, [-k, 0.1, -0.42], [k, 0.34, 0.4], lo);
    for (let i = 0; i < n; i++) {
      const c = -k + 0.16 + ((i + 0.5) / n) * (wide - 0.32);
      const s = (wide - 0.34) / n / 2;
      b.shape(ball(18), at(m, c, 0.42, 0.06, [s * 1.12, 0.13, 0.4]), color);
      b.shape(ball(18), at(m, c, 0.72, -0.3, [s * 1.12, 0.29, 0.12], 0, 0, -0.12), color);
      for (const q of [-1, 0, 1]) b.shape(ball(6), at(m, c + q * s * 0.5, 0.74, -0.15, 0.016), lo);
    }
    for (const s of [-1, 1]) {
      b.shape(cyl(1, 20), at(m, s * (k - 0.06), 0.56, -0.02, [0.12, 0.8, 0.12], 0, 0, Math.PI / 2), color);
      b.box(m, [s * (k - 0.06) - 0.1, 0.1, -0.42], [s * (k - 0.06) + 0.1, 0.56, 0.36], lo);
      for (const f of [-1, 1]) this.plain().shape(cyl(1.4, 8), at(m, s * (k - 0.12), 0.05, f * 0.3, [0.022, 0.1, 0.022]), "#3a241a");
    }
    const flat = Math.abs(Math.sin(ry)) > 0.5;
    const [hx, hz] = flat ? [0.42, k] : [k, 0.42];
    this.solids.boxes.push([x - hx, z - hz, x + hx, z + hz]);
  }
  rug(x: number, z: number, w: number, d: number, colors: string[], round = false) {
    const b = this.plain();
    if (round) {
      const n = colors.length;
      colors.forEach((c, i) => b.shape(cyl(1, 44), at(ID, x, 0.006 + i * 0.002, z, [(w / 2) * (1 - i / n), 0.01, (d / 2) * (1 - i / n)]), c));
    } else {
      colors.forEach((c, i) => b.box(at(ID, x, i * 0.002, z), [-w / 2 + i * 0.12, 0.001, -d / 2 + i * 0.12], [w / 2 - i * 0.12, 0.012, d / 2 - i * 0.12], c));
      for (let k = 0; k < w / 0.05; k++) for (const s of [-1, 1]) b.box(at(ID, x - w / 2 + 0.02 + k * 0.05, 0, z + s * (d / 2 + 0.03)), [-0.012, 0.001, -0.035], [0.012, 0.007, 0.035], "#efe2c6");
    }
  }
  /** A lamp with a shade, and the light it gives. */
  lamp(x: number, y: number, z: number, shade: string, power = 5) {
    const b = this.plain();
    b.shape(ball(16), at(ID, x, y + 0.12, z, [0.075, 0.13, 0.075]), "#e58a4a");
    b.shape(cyl(1, 14), at(ID, x, y + 0.012, z, [0.08, 0.024, 0.08]), "#b07f2c");
    b.shape(cyl(1, 8), at(ID, x, y + 0.28, z, [0.01, 0.12, 0.01]), "#b07f2c");
    this.glow().shape(cyl(0.62, 24, true), at(ID, x, y + 0.4, z, [0.17, 0.22, 0.17]), new THREE.Color(shade).multiplyScalar(0.5));
    this.light(x, y + 0.5, z, "#ffc27a", power, 5);
  }
  light(x: number, y: number, z: number, color: string, power: number, reach = 7) {
    this.lamps.push({ x, y, z, color, power, reach });
  }
  /** The one in the middle of the ceiling. */
  pendant(x: number, z: number, shade: string, drop = 0.42, power = 11) {
    const b = this.plain("top");
    const y = ROOM.h - drop;
    b.shape(cyl(1, 6), at(ID, x, y + drop / 2, z, [0.008, drop, 0.008]), "#2b1a2a");
    b.shape(cone(26), at(ID, x, y + 0.02, z, [0.24, 0.19, 0.24]), shade);
    this.glow("top").shape(ball(16), at(ID, x, y - 0.075, z, [0.12, 0.06, 0.12]), "#ffdf9e");
    this.light(x, y - 0.3, z, "#ffd2a0", power, 9);
  }
  garland(w: Where, m: THREE.Matrix4, points: V3[]) {
    const b = this.plain(w);
    const rand = seeded(points.length * 31);
    for (let i = 0; i < points.length - 1; i++) {
      const [p, q] = [points[i], points[i + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const n = Math.ceil(l / 0.045);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const sag = -Math.sin(t * Math.PI) * Math.min(0.16, l * 0.09);
        b.shape(cone(4), at(m, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + sag, p[2] + (q[2] - p[2]) * t + 0.02, [0.032, 0.13, 0.032], rand() * 6, rand() * 6, rand() * 2), k % 3 ? "#1f5a34" : "#317a48");
        if (k % 4 === 0) this.part(w).bulbs.add(m, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + sag, p[2] + (q[2] - p[2]) * t + 0.06, pick(rand, HOLIDAY), 0.12, -100);
      }
    }
  }
  tree(x: number, z: number, high: number, tint = "#1f5a34", part: { group?: THREE.Group } = {}) {
    const b = part.group ? new Batch() : this.plain();
    const bulbs = part.group ? new Bulbs() : this.part("in").bulbs;
    const rand = seeded(Math.round(x * 50 + z * 9));
    const second = new THREE.Color(tint).multiplyScalar(1.35);
    b.shape(cyl(0.9, 12), at(ID, x, 0.14, z, [0.2, 0.28, 0.2]), "#c2313f");
    b.shape(cyl(0.7, 8), at(ID, x, 0.4, z, [0.05, 0.4, 0.05]), "#4a3024");
    const rows = Math.round(high * 9);
    for (let i = 0; i < rows; i++) {
      const t = i / rows;
      const y = 0.4 + t * (high - 0.5);
      const r = (1 - t) * high * 0.29 + 0.03;
      const n = Math.round(10 + r * 34);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283 + i * 0.4 + rand() * 0.2;
        const q = r * (0.72 + rand() * 0.36);
        b.shape(cone(4), at(ID, x + Math.cos(a) * q * 0.62, y - q * 0.12, z + Math.sin(a) * q * 0.62, [0.05, q * 0.9, 0.05], -a, -1.85), rand() < 0.3 ? second : tint);
        if (rand() < 0.13) b.shape(ball(10), at(ID, x + Math.cos(a) * r, y - 0.04, z + Math.sin(a) * r, 0.045), pick(rand, HOLIDAY));
        if (rand() < 0.24) bulbs.add(ID, x + Math.cos(a) * (r + 0.02), y, z + Math.sin(a) * (r + 0.02), pick(rand, HOLIDAY), 0.14, -100);
      }
    }
    bulbs.add(ID, x, high + 0.06, z, "#ffe9a0", 0.32, -100);
    if (part.group) part.group.add(this.solid(b), new THREE.Points(bulbs.geometry(), this.bulbs));
    this.solids.circles.push({ x, z, r: high * 0.2 });
  }
  present(x: number, y: number, z: number, s: number, color: string, ribbon: string, ry = 0) {
    const b = this.plain();
    const m = at(ID, x, y, z, s, ry);
    b.box(m, [-0.5, 0, -0.5], [0.5, 0.8, 0.5], color);
    b.box(m, [-0.08, 0, -0.51], [0.08, 0.81, 0.51], ribbon);
    b.box(m, [-0.51, 0, -0.08], [0.51, 0.81, 0.08], ribbon);
    for (const q of [-1, 1]) b.shape(ball(10), at(m, q * 0.15, 0.88, 0, [0.17, 0.09, 0.08], 0, q * 0.5), ribbon);
  }
  /** The stairs up, along the west wall at the back. Returns the line of the handrail. */
  stairs(tread: string, riser: string, rail: string | null) {
    const n = 14;
    const [x0, x1, z] = [ROOM.x0, ROOM.x0 + 0.95, -0.9];
    const run = 0.255;
    const b = this.plain();
    for (let i = 0; i < n; i++) {
      const y = (i * ROOM.h) / n;
      const za = z - i * run;
      b.box(ID, [x0, Math.max(0, y - 0.3), za - run], [x1, y + ROOM.h / n, za], riser);
      b.box(ID, [x0, y + ROOM.h / n - 0.035, za - run], [x1 + 0.03, y + ROOM.h / n, za + 0.03], tread);
      b.box(ID, [x0 + 0.2, y + ROOM.h / n, za - run], [x1 - 0.2, y + ROOM.h / n + 0.008, za + 0.032], "#7a3030");
    }
    this.solids.boxes.push([x0, ROOM.z0, x1, z]);
    this.plain("top").quad(ID, [x0, ROOM.h - 0.005, ROOM.z0], [x1, ROOM.h - 0.005, ROOM.z0], [x1, ROOM.h - 0.005, z - 1.2], [x0, ROOM.h - 0.005, z - 1.2], "#120d18");
    if (rail) this.rail(b, rail);
  }
  rail(b: Batch, color: string) {
    const [x, z, run, n] = [ROOM.x0 + 0.95, -0.9, 0.255, 14];
    b.shape(cyl(0.9, 14), at(ID, x, 0.55, z + 0.06, [0.05, 1.1, 0.05]), color);
    b.shape(ball(14), at(ID, x, 1.15, z + 0.06, 0.075), color);
    for (let i = 0; i < 9; i++) b.shape(cyl(1, 8), at(ID, x, ((i + 1) * ROOM.h) / n + 0.42, z - (i + 0.5) * run, [0.016, 0.86, 0.016]), "#f6efe2");
    const [ay, az, by, bz] = [1.02, z + 0.06, 1.02 + (9 * ROOM.h) / n, z - 9 * run];
    b.shape(cyl(1, 12), at(ID, x, (ay + by) / 2, (az + bz) / 2, [0.034, Math.hypot(by - ay, bz - az), 0.034], 0, 0, -Math.atan2(az - bz, by - ay)), color);
    return [[x, ay, az], [x, by, bz]] as [V3, V3];
  }

  solid(b: Batch, m: THREE.Material = this.mats.plain) {
    const mesh = new THREE.Mesh(b.geometry(), m);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  /** Loose things, added after the room is built. */
  add(...o: THREE.Object3D[]) {
    this.scene.add(...o);
  }
  lights(b: Bulbs) {
    return new THREE.Points(b.geometry(), this.bulbs);
  }

  finish() {
    const shadowless = new Set<THREE.Material>([this.mats.glow, this.screen]);
    for (const p of Object.values(this.parts)) p.finish(this.bulbs, shadowless);
    return this;
  }

  /** Show only the walls that face the camera. */
  look(eye: THREE.Vector3) {
    this.parts.n.group.visible = eye.z > ROOM.z0;
    this.parts.s.group.visible = eye.z < ROOM.z1;
    this.parts.w.group.visible = eye.x > ROOM.x0;
    this.parts.e.group.visible = eye.x < ROOM.x1;
    this.parts.top.group.visible = eye.y < ROOM.h - 0.05;
  }

  /** Swap the town's light for this room's. Returns a function that puts it back. */
  enter() {
    const keep = [uniforms.uTown.value, uniforms.uShade.value, uniforms.uXmas.value, uniforms.uHill.value] as const;
    uniforms.uTown.value = uniforms.uXmas.value = uniforms.uHill.value = dark;
    uniforms.uShade.value = open;
    return () => {
      [uniforms.uTown.value, uniforms.uShade.value, uniforms.uXmas.value, uniforms.uHill.value] = keep;
    };
  }
  shine() {
    const c = new THREE.Color();
    uniforms.uLamp.value.forEach((v, i) => {
      const l = this.lamps[i];
      if (l) {
        v.set(l.x, l.y, l.z, l.reach);
        c.set(l.color).multiplyScalar(l.power);
        uniforms.uGlow.value[i].set(c.r, c.g, c.b);
      } else uniforms.uGlow.value[i].set(0, 0, 0);
    });
  }

  dispose() {
    this.scene.traverse((o) => (o instanceof THREE.Mesh || o instanceof THREE.Points) && o.geometry.dispose());
    for (const m of this.mine) m.dispose();
    this.key.shadow.map?.dispose();
  }
}
