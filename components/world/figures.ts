import * as THREE from "three";
import { at, ball, Batch, cone, cyl, ID, seeded, torus } from "./build";
import type { Materials } from "./materials";

export type Look = {
  skin: string;
  hair: string;
  coat: string;
  pants: string;
  glasses: string;
  leopard?: boolean;
  /** Turns of beehive. Zero gives a winter hat. */
  rings?: number;
  /** Something tucked in the hair. */
  extra?: "bow" | "flower" | "scarf" | "star";
};

const RING = 0.125;
const HEAD_Y = 1.53;

/** Radius of the beehive at height t, before it is wound. */
const hive = (t: number) => {
  const swell = 0.272 + 0.035 * Math.sin(Math.min(1, t * 2.1) * Math.PI);
  const top = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.55) / 0.45), 2.4)));
  return swell * (1 - 0.34 * t * t) * (t < 0.55 ? 1 : 0.12 + 0.88 * top);
};

/**
 * One surface, wound like a soft-serve: a groove runs round and round from the
 * nape to the crown, and the strands follow it.
 */
function beehive(rings: number, fine: boolean) {
  const SEG = fine ? 56 : 32;
  const H = 0.22 + rings * RING;
  const rows = fine ? 14 + rings * 9 : 8 + rings * 6;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const turns = Math.max(3, rings * 0.8);
  const point = (t: number, a: number) => {
    const w = t * turns - a / (Math.PI * 2);
    const roll = Math.pow(Math.abs(Math.sin(w * Math.PI)), 0.62);
    const fade = Math.min(1, t * 9 + 0.15) * (1 - t * t * 0.35);
    let r = hive(t) * (1 - 0.15 * fade * (1 - roll));
    let y = t * H - 0.1;
    // The hairline: up over the brow in front, down to the nape behind.
    const front = Math.max(0, Math.cos(a));
    const back = Math.max(0, -Math.cos(a));
    const low = Math.max(0, 1 - t * (H / 0.2));
    y += low * (front * 0.115 - back * 0.13);
    r *= 1 - low * 0.05 * front;
    const lean = -0.035 - t * t * 0.05;
    return [Math.sin(a) * r, y + 0.03, Math.cos(a) * r * 1.0 + lean] as const;
  };
  for (let i = 0; i <= rows; i++)
    for (let k = 0; k <= SEG; k++) {
      const t = i / rows;
      const a = (k / SEG) * Math.PI * 2;
      pos.push(...point(t, a));
      uv.push((k / SEG) * 3, t * turns - k / SEG);
    }
  const W = SEG + 1;
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < SEG; k++) {
      const p = i * W + k;
      idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Close the seam at the back of the shading.
  const n = g.getAttribute("normal");
  for (let i = 0; i <= rows; i++) {
    const [p, q] = [i * W, i * W + SEG];
    const m = new THREE.Vector3(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize();
    n.setXYZ(p, m.x, m.y, m.z);
    n.setXYZ(q, m.x, m.y, m.z);
  }
  return g;
}

function hairGeometry(rings: number, color: string, fine: boolean) {
  const b = new Batch();
  const deep = new THREE.Color(color).multiplyScalar(0.8);
  b.shape(beehive(rings, fine), ID, color);
  // Swept bangs, and a flip at each cheek.
  const curl = (s: number) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.232, 0.06, 0.045),
        new THREE.Vector3(s * 0.258, -0.07, 0.035),
        new THREE.Vector3(s * 0.25, -0.17, 0.05),
        new THREE.Vector3(s * 0.275, -0.215, 0.1),
        new THREE.Vector3(s * 0.305, -0.17, 0.12),
      ]),
      18,
      0.042,
      9,
    );
  for (const s of [-1, 1]) {
    const g = curl(s);
    b.shape(g, ID, deep);
    b.shape(ball(9), at(ID, s * 0.305, -0.17, 0.12, 0.041), color);
    g.dispose();
  }
  const bang = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([new THREE.Vector3(-0.17, 0.135, 0.16), new THREE.Vector3(-0.05, 0.19, 0.232), new THREE.Vector3(0.09, 0.165, 0.225), new THREE.Vector3(0.21, 0.07, 0.12)]),
    20,
    0.052,
    10,
  );
  b.shape(bang, ID, color);
  bang.dispose();
  return b.geometry();
}

/** A bow, a flower or whatever else is holding it all up. */
function trinket(kind: NonNullable<Look["extra"]>, color: string) {
  const b = new Batch();
  if (kind === "bow") {
    for (const s of [-1, 1]) b.shape(ball(14), at(ID, s * 0.09, 0, 0, [0.095, 0.062, 0.035], 0, s * 0.35), color);
    b.shape(ball(10), at(ID, 0, 0, 0.012, 0.034), color);
    for (const s of [-1, 1]) b.shape(cone(8), at(ID, s * 0.05, -0.09, -0.005, [0.032, 0.13, 0.014], 0, s * 0.35 + Math.PI), color);
  } else if (kind === "flower") {
    for (let i = 0; i < 6; i++) b.shape(ball(10), at(ID, Math.cos(i * 1.047) * 0.058, Math.sin(i * 1.047) * 0.058, 0, [0.044, 0.044, 0.02]), color);
    b.shape(ball(10), at(ID, 0, 0, 0.012, 0.034), "#ffd23c");
  } else if (kind === "star") {
    for (let i = 0; i < 5; i++) b.shape(cone(6), at(ID, Math.sin(i * 1.2566) * 0.055, Math.cos(i * 1.2566) * 0.055, 0, [0.032, 0.09, 0.016], 0, -i * 1.2566), "#ffd23c");
    b.shape(ball(10), at(ID, 0, 0, 0, [0.046, 0.046, 0.022]), "#ffe58a");
  } else {
    b.shape(torus(0.13, 40), at(ID, 0, -0.045, -0.29, [0.287, 0.287, 0.34], 0, 0, Math.PI / 2 - 0.12), color);
    for (const s of [-1, 1]) b.shape(ball(12), at(ID, 0.05 + s * 0.055, 0.02, 0.012, [0.06, 0.04, 0.028], 0, s * 0.6), color);
  }
  return b.geometry();
}

/** Turned like a chair leg, so the outline is smooth from any side. */
const lathe = (pts: [number, number][], seg = 36) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal");
  return new THREE.LatheGeometry(curve.getPoints(pts.length * 5).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), seg);
};
/** A swing coat with a little fullness in the skirt. */
const swing = () => {
  const g = lathe([[0.2, 0.57], [0.34, 0.575], [0.345, 0.6], [0.285, 0.8], [0.232, 1.0], [0.222, 1.14], [0.225, 1.27], [0.185, 1.36], [0.1, 1.405], [0.0, 1.41]]);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(x, z);
    const k = 1 + Math.max(0, 1.05 - y) * 0.13 * Math.cos(a * 8);
    p.setXYZ(i, x * k, y, z * k * 0.86);
  }
  g.computeVertexNormals();
  return g;
};
let coatShape: THREE.BufferGeometry | undefined;

/** Shaggy trim. */
const fur = (b: Batch, m: THREE.Matrix4, r: number, squash: number, thick: number, color: string, rows = 2) => {
  if (!rows) {
    b.shape(torus(thick / r, 20), at(m, 0, 0, 0, [r, r * squash, r], 0, 0, Math.PI / 2), color);
    return;
  }
  const rand = seeded(Math.round(r * 1000));
  const n = Math.round((r * 6.28) / (thick * 0.72));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283;
    for (let k = 0; k < rows; k++) {
      const q = a + (rand() - 0.5) * 0.12;
      b.shape(ball(rows > 1 ? 8 : 6), at(m, Math.cos(q) * r, (rand() - 0.5) * thick * 0.7, Math.sin(q) * r * squash, thick * (0.72 + rand() * 0.36)), (rows > 1 ? k : i % 2) ? color : new THREE.Color(color).multiplyScalar(0.86));
    }
  }
};

export class Figure {
  readonly group = new THREE.Group();
  readonly headTop = new THREE.Object3D();
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private body = new THREE.Group();
  private hair?: THREE.Mesh;
  private phase = Math.random() * 6;
  private blink = Math.random() * 4;
  private lids: THREE.Mesh;

  constructor(
    private mats: Materials,
    private look: Look,
    /** Passers-by get less fur, since nobody stops to look. At 0 it's plain trim, with both hands free. */
    private fluff = 2,
  ) {
    const mesh = (b: Batch, material: THREE.Material = mats.person) => new THREE.Mesh(b.geometry(), material);
    const furColor = look.leopard ? "#3a2420" : "#fbf3e6";
    const boot = look.leopard ? "#e2468f" : new THREE.Color(look.pants).multiplyScalar(0.7);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      const b = new Batch();
      b.shape(cyl(1.25, 16), at(ID, 0, -0.16, 0, [0.07, 0.34, 0.07]), look.pants);
      b.shape(cyl(1.18, 18), at(ID, 0, -0.46, 0, [0.068, 0.34, 0.068]), boot);
      b.shape(torus(0.24, 18), at(ID, 0, -0.29, 0, 0.074, 0, 0, Math.PI / 2), furColor);
      b.shape(ball(16), at(ID, 0, -0.615, 0.055, [0.076, 0.06, 0.145]), boot);
      b.box(at(ID, 0, -0.68, 0), [-0.03, 0, -0.07], [0.03, 0.07, -0.015], "#24161e");
      leg.add(mesh(b));
      leg.position.set(s * 0.105, 0.68, 0);
      this.legs.push(leg);
      this.group.add(leg);
    }

    const coat = new Batch();
    const coatColor = look.leopard ? "#ffffff" : look.coat;
    coat.shape((coatShape ??= swing()), ID, coatColor);
    this.body.add(mesh(coat, look.leopard ? mats.leopard : mats.person));

    const b = new Batch();
    b.shape(cyl(0.95, 16), at(ID, 0, 1.4, 0, [0.085, 0.14, 0.085]), look.skin);
    fur(b, at(ID, 0, 1.375, 0), 0.142, 0.92, 0.055, furColor, fluff);
    fur(b, at(ID, 0, 0.585, 0), 0.345, 0.88, 0.042, furColor, fluff);
    // Placket and buttons, following the front of the coat.
    for (const [y, z] of [[1.24, 0.203], [1.09, 0.205], [0.94, 0.222], [0.79, 0.264]]) {
      b.shape(ball(12), at(ID, 0.022, y, z, [0.024, 0.024, 0.014]), "#ffcb45");
      b.shape(ball(8), at(ID, 0.022, y, z + 0.011, 0.007), "#7a4a10");
    }
    this.face(b);
    if (!look.rings) this.hat(b, furColor);
    this.body.add(mesh(b));

    const lids = new Batch();
    for (const s of [-1, 1]) lids.shape(ball(14), at(ID, s * 0.086, HEAD_Y + 0.036, 0.203, [0.045, 0.047, 0.026]), "#58b3b0");
    this.lids = mesh(lids);
    this.lids.visible = false;
    this.body.add(this.lids);

    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      const sleeve = new Batch();
      sleeve.shape(ball(16), at(ID, 0, 0, 0, [0.088, 0.086, 0.088]), coatColor);
      sleeve.shape(cyl(0.88, 18, true), at(ID, 0, -0.21, 0, [0.095, 0.43, 0.095]), coatColor);
      const hand = new Batch();
      fur(hand, at(ID, 0, -0.42, 0), 0.075, 1, 0.034, furColor, fluff);
      const glove = look.leopard ? "#e2468f" : look.skin;
      hand.shape(ball(14), at(ID, 0, -0.51, 0.005, [0.05, 0.075, 0.058]), glove);
      hand.shape(ball(10), at(ID, -s * 0.04, -0.485, 0.03, [0.02, 0.04, 0.022], 0, -s * 0.5), glove);
      if (s > 0 && look.rings && fluff) {
        // Pocketbook.
        const p = at(ID, 0.02, -0.735, 0, 1, Math.PI / 2);
        const bag = look.leopard ? "#e2468f" : look.glasses;
        hand.shape(ball(18), at(p, 0, 0, 0, [0.165, 0.105, 0.062]), bag);
        hand.box(p, [-0.155, 0.03, -0.058], [0.155, 0.075, 0.058], bag);
        hand.box(p, [-0.15, 0.072, -0.02], [0.15, 0.09, 0.02], "#ffcb45");
        for (const q of [-1, 1]) hand.shape(ball(8), at(p, q * 0.016, 0.105, 0, 0.017), "#ffcb45");
        hand.shape(torus(0.09, 18, Math.PI), at(p, 0, 0.08, 0, [0.1, 0.14, 0.1]), "#ffcb45");
      }
      arm.add(mesh(sleeve, look.leopard ? mats.leopard : mats.person), mesh(hand));
      arm.position.set(s * 0.212, 1.3, 0);
      arm.rotation.z = s * 0.3;
      this.arms.push(arm);
      this.body.add(arm);
    }
    this.headTop.position.y = HEAD_Y;
    this.body.add(this.headTop);
    this.group.add(this.body);
    if (look.rings) {
      this.setHair(look.rings);
      if (look.extra) {
        const t = new THREE.Mesh(trinket(look.extra, look.coat === "#ffffff" || look.leopard ? "#ff4f9e" : look.coat), mats.person);
        t.position.set(0.1, 0.25, 0.262);
        if (look.extra === "scarf") t.position.x = 0;
        this.headTop.add(t);
      }
    }
  }

  private face(b: Batch) {
    const { skin, glasses } = this.look;
    const Y = HEAD_Y;
    const blush = new THREE.Color(skin).lerp(new THREE.Color("#ff5a78"), 0.42);
    const base = new THREE.Color(skin);
    const mix = new THREE.Color();
    // Rouge is painted into the skin, so there is no edge to it.
    b.shape(new THREE.SphereGeometry(1, this.fluff > 1 ? 40 : 26, this.fluff > 1 ? 30 : 20), at(ID, 0, Y, 0, [0.222, 0.245, 0.222]), (p) => {
      const d = Math.min(Math.hypot(p.x - 0.52, p.y + 0.24, p.z - 0.8), Math.hypot(p.x + 0.52, p.y + 0.24, p.z - 0.8));
      return mix.copy(base).lerp(blush, Math.max(0, 1 - d / 0.36));
    });
    b.shape(ball(14), at(ID, 0, Y - 0.035, 0.226, [0.029, 0.026, 0.03]), new THREE.Color(skin).lerp(blush, 0.35));
    // A smile with lipstick on it, turned up at the corners.
    const smile = (r: number, drop: number, z: number) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([-1, -0.55, 0, 0.55, 1].map((u) => new THREE.Vector3(u * 0.056, Y - 0.098 - (1 - u * u) * drop, z - u * u * 0.014))),
        this.fluff > 1 ? 22 : 12,
        r,
        this.fluff > 1 ? 10 : 6,
      );
    for (const [r, drop, z, c] of [[0.0115, 0.018, 0.206, "#c91a3e"], [0.0135, 0.036, 0.201, "#e23455"]] as const) {
      const g = smile(r, drop, z);
      b.shape(g, ID, c);
      g.dispose();
    }
    for (const s of [-1, 1]) b.shape(ball(8), at(ID, s * 0.057, Y - 0.097, 0.191, 0.0115), "#c91a3e");
    for (const s of [-1, 1]) {
      const x = s * 0.086;
      b.shape(ball(16), at(ID, x, Y + 0.036, 0.196, [0.043, 0.045, 0.026]), "#ffffff");
      b.shape(ball(12), at(ID, x - s * 0.004, Y + 0.034, 0.215, [0.02, 0.024, 0.012]), "#3b6f8f");
      b.shape(ball(10), at(ID, x - s * 0.004, Y + 0.034, 0.223, [0.011, 0.013, 0.008]), "#130d18");
      b.shape(ball(6), at(ID, x + 0.007, Y + 0.044, 0.2295, 0.0048), "#ffffff");
      // Shadow as blue as the sky over the harbor, and lashes.
      b.shape(ball(14), at(ID, x, Y + 0.063, 0.2, [0.047, 0.021, 0.026], 0, -s * 0.16), "#58b3b0");
      for (let i = 0; i < 4; i++) b.shape(cone(5), at(ID, x + s * (0.012 + i * 0.012), Y + 0.074 - i * 0.004, 0.226 - i * 0.006, [0.0042, 0.028, 0.0042], 0, -s * (0.25 + i * 0.22), 0.7), "#130d18");
      b.shape(ball(10), at(ID, x + s * 0.004, Y + 0.127, 0.188, [0.04, 0.0075, 0.012], 0, -s * 0.24), new THREE.Color(this.look.hair).multiplyScalar(0.55));
      // Cat-eye frames that come to a proper point.
      const rim = new THREE.CatmullRomCurve3(
        [[-0.054, 0.016], [-0.034, -0.03], [0.012, -0.044], [0.052, -0.018], [0.066, 0.026], [0.098, 0.066], [0.05, 0.05], [-0.01, 0.043]].map(([u, v]) => new THREE.Vector3(x + s * u, Y + 0.032 + v, 0.24 - Math.max(0, u) * 0.36)),
        true,
      );
      const g = new THREE.TubeGeometry(rim, this.fluff > 1 ? 48 : 28, 0.0088, this.fluff > 1 ? 8 : 5, true);
      b.shape(g, ID, glasses);
      g.dispose();
      for (let i = 0; i < 3; i++) b.shape(ball(7), at(ID, x + s * (0.062 + i * 0.012), Y + 0.078 + i * 0.006, 0.226 - i * 0.005, 0.0062), "#ffffff");
      b.box(ID, [Math.min(s * 0.17, s * 0.186), Y + 0.074, 0.02], [Math.max(s * 0.17, s * 0.186) + 0.01, Y + 0.086, 0.205], glasses);
      b.shape(ball(10), at(ID, s * 0.218, Y - 0.02, 0.005, [0.02, 0.038, 0.028]), skin);
      b.shape(ball(12), at(ID, s * 0.227, Y - 0.082, 0.012, 0.024), "#ffcb45");
      b.shape(ball(12), at(ID, s * 0.227, Y - 0.132, 0.012, 0.031), glasses);
    }
    b.box(ID, [-0.032, Y + 0.046, 0.238], [0.032, Y + 0.058, 0.25], glasses);
  }

  private hat(b: Batch, trim: string) {
    const Y = HEAD_Y;
    const { hair } = this.look;
    b.shape(new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), at(ID, 0, Y + 0.06, -0.012, [0.247, 0.262, 0.247]), (p) => (Math.floor(p.y * 7) % 2 ? hair : "#fff4e2"));
    b.shape(torus(0.2, 32), at(ID, 0, Y + 0.098, -0.012, [0.236, 0.236, 0.27], 0, 0, Math.PI / 2 - 0.1), hair);
    fur(b, at(ID, 0, Y + 0.36, -0.012), 0.034, 1, 0.052, trim);
    // Hair coming out from under it.
    b.shape(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI, Math.PI * 0.42, Math.PI * 0.34), at(ID, 0, Y + 0.02, -0.012, [0.238, 0.25, 0.236], Math.PI), "#4a3024");
    b.shape(torus(0.3, 30), at(ID, 0, Y - 0.175, 0.0, [0.162, 0.162, 0.2], 0, 0, Math.PI / 2), hair);
    b.box(at(ID, 0.09, Y - 0.2, 0.17, 1, 0.1, 0.08, -0.12), [-0.042, -0.3, -0.018], [0.042, 0, 0.022], hair);
  }

  setHair(rings: number) {
    if (this.hair) {
      this.headTop.remove(this.hair);
      this.hair.geometry.dispose();
    }
    this.hair = new THREE.Mesh(hairGeometry(rings, this.look.hair, this.fluff > 1), this.mats.hair);
    this.headTop.add(this.hair);
    this.look.rings = rings;
  }
  get hairHeight() {
    return 0.2 + (this.look.rings ?? 0) * RING;
  }

  /** Sitting on a bicycle, hands on the bars. `turn` is how far round the pedals are. */
  pedal(dt: number, turn: number) {
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.8 + Math.random() * 3.4;
    this.lids.visible = this.blink < 0;
    [0, Math.PI].forEach((o, i) => {
      this.legs[i].rotation.x = -0.95 + Math.sin(turn + o) * 0.38;
      this.arms[i].rotation.set(-1.15, 0, (i ? 1 : -1) * 0.12);
    });
    this.body.rotation.set(0.12, 0, Math.sin(turn) * 0.04);
    if (this.hair) this.hair.rotation.z = -Math.sin(turn) * 0.05;
  }

  /** Sitting down with nothing to do but wave. */
  perch(dt: number, t: number) {
    this.pedal(dt, 0);
    this.legs[0].rotation.x = -1.42 + Math.sin(t * 3) * 0.08;
    this.legs[1].rotation.x = -1.42 - Math.sin(t * 3) * 0.08;
    this.arms[0].rotation.set(-0.5, 0, -0.35);
    this.arms[1].rotation.set(-2.7, 0, 0.5 + Math.sin(t * 7) * 0.3);
    this.body.rotation.set(-0.04, 0, Math.sin(t * 1.8) * 0.05);
  }

  /** `speed` 0 stands and breathes; about 1 is a stroll. */
  animate(dt: number, speed: number, wave = false) {
    this.phase += dt * (speed > 0.05 ? 5 + speed * 4.5 : 1.8);
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.8 + Math.random() * 3.4;
    this.lids.visible = this.blink < 0;
    const s = Math.sin(this.phase);
    const amp = Math.min(speed, 1.6) * 0.5;
    this.legs[0].rotation.x = s * amp;
    this.legs[1].rotation.x = -s * amp;
    this.body.rotation.x = 0;
    this.arms[0].rotation.z = -0.3;
    this.arms[0].rotation.x = -s * amp * 0.9;
    this.arms[1].rotation.x = wave ? -2.7 : s * amp * 0.9;
    this.arms[1].rotation.z = wave ? 0.5 + Math.sin(this.phase * 4) * 0.3 : 0.3;
    this.body.position.y = speed > 0.05 ? Math.abs(Math.cos(this.phase)) * 0.045 : s * 0.008;
    this.body.rotation.z = speed > 0.05 ? s * 0.035 : 0;
    // The hair arrives a moment after she does.
    if (this.hair) {
      this.hair.rotation.x = -speed * 0.05 + Math.cos(this.phase * (speed > 0.05 ? 2 : 1)) * (0.008 + speed * 0.018);
      this.hair.rotation.z = -s * speed * 0.03;
    }
  }
}

/** A lawn flamingo, beak along +x. About a metre tall. */
export function flamingoGeometry() {
  const b = new Batch();
  const pink = "#ff5fa2";
  b.shape(ball(26), at(ID, -0.05, 0.62, 0, [0.32, 0.2, 0.175], 0, 0.1), pink);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.shape(ball(14), at(ID, -0.1 - i * 0.08, 0.655 - i * 0.012, s * (0.14 - i * 0.02), [0.2, 0.1 - i * 0.02, 0.05], 0, 0.16 + i * 0.1), i % 2 ? "#ff86ba" : "#ff70ad");
  b.shape(cone(12), at(ID, -0.42, 0.67, 0, [0.12, 0.3, 0.07], 0, 1.3), "#ff8fc0");
  const neck = new THREE.CatmullRomCurve3([[0.17, 0.66], [0.33, 0.73], [0.36, 0.86], [0.25, 0.99], [0.22, 1.14], [0.3, 1.26], [0.42, 1.27]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  b.shape(new THREE.TubeGeometry(neck, 40, 0.05, 12), ID, pink);
  b.shape(ball(16), at(ID, 0.44, 1.265, 0, [0.095, 0.08, 0.072]), pink);
  b.shape(cone(12), at(ID, 0.555, 1.21, 0, [0.045, 0.16, 0.04], 0, -2.2), "#fbf0e0");
  b.shape(cone(12), at(ID, 0.605, 1.14, 0, [0.036, 0.1, 0.034], 0, -2.75), "#1a1420");
  for (const s of [-1, 1]) {
    b.shape(ball(10), at(ID, 0.46, 1.285, s * 0.062, 0.02), "#ffe9a0");
    b.shape(ball(8), at(ID, 0.466, 1.287, s * 0.074, 0.011), "#1a1420");
    b.shape(cyl(1, 8), at(ID, -0.02, 0.22, s * 0.06, [0.012, 0.46, 0.012]), "#3a3040");
  }
  return b.geometry();
}
