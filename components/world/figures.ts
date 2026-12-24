import * as THREE from "three";
import { Batch, at } from "./build";
import type { Materials } from "./materials";

const I = new THREE.Matrix4();
const sphere = (r = 1, d = 14) => new THREE.SphereGeometry(r, d, Math.round(d * 0.7));
const tube = (r0: number, r1: number, h: number, seg = 14) => new THREE.CylinderGeometry(r0, r1, h, seg);

export type Look = {
  skin: string;
  hair: string;
  coat: string;
  pants: string;
  glasses: string;
  leopard?: boolean;
  /** Rings of beehive. Zero gives a winter hat. */
  rings?: number;
};

const RING = 0.125;
const HEAD_Y = 1.52;

function hairGeometry(rings: number, color: string) {
  const b = new Batch();
  // Cap over the back of the head, then a tower of rolls.
  b.shape(sphere(0.255), at(I, 0, 0.05, -0.045, [1, 0.95, 1]), color);
  for (let i = 0; i < rings; i++) {
    const t = i / Math.max(rings - 1, 1);
    const r = 0.2 + 0.045 * Math.sin(Math.min(1, t * 1.6) * Math.PI) - 0.1 * t * t;
    b.shape(
      new THREE.TorusGeometry(r * 0.62, r * 0.5, 7, 16),
      at(I, 0, 0.2 + i * RING, -0.05).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.08)),
      i % 2 ? color : new THREE.Color(color).offsetHSL(0, 0, 0.035),
    );
  }
  b.shape(sphere(0.1), at(I, 0, 0.2 + rings * RING, -0.05), color);
  return b.geometry();
}

export class Figure {
  readonly group = new THREE.Group();
  readonly headTop = new THREE.Object3D();
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private body = new THREE.Group();
  private hair?: THREE.Mesh;
  private phase = Math.random() * 6;

  constructor(
    private mats: Materials,
    private look: Look,
  ) {
    const mesh = (b: Batch, material: THREE.Material = mats.plain) => new THREE.Mesh(b.geometry(), material);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      const b = new Batch();
      b.shape(tube(0.085, 0.065, 0.62, 10), at(I, 0, -0.31, 0), look.pants);
      b.shape(sphere(0.1, 10), at(I, 0, -0.62, 0.05, [0.85, 0.6, 1.5]), "#d8528c");
      leg.add(mesh(b));
      leg.position.set(s * 0.11, 0.68, 0);
      this.legs.push(leg);
      this.group.add(leg);
    }

    const coat = new Batch();
    const coatColor = look.leopard ? "#ffffff" : look.coat;
    coat.shape(tube(0.2, 0.36, 0.78, 18), at(I, 0, 0.95, 0, [1, 1, 0.82]), coatColor);
    coat.shape(sphere(0.21), at(I, 0, 1.3, 0, [1.1, 0.55, 0.85]), coatColor);
    this.body.add(mesh(coat, look.leopard ? mats.leopard : mats.plain));

    const trim = new Batch();
    trim.shape(new THREE.TorusGeometry(0.16, 0.075, 8, 16).rotateX(Math.PI / 2), at(I, 0, 1.36, 0), look.leopard ? "#2b1a1a" : "#f4ede1");
    trim.shape(new THREE.TorusGeometry(0.33, 0.05, 8, 20).rotateX(Math.PI / 2), at(I, 0, 0.58, 0, [1.04, 1, 0.86]), look.leopard ? "#2b1a1a" : "#f4ede1");
    for (let i = 0; i < 3; i++) trim.shape(sphere(0.03, 8), at(I, 0, 1.18 - i * 0.16, 0.2 + i * 0.03), "#ffc93c");
    // Head and face.
    trim.shape(sphere(0.235, 18), at(I, 0, HEAD_Y, 0, [0.95, 1.05, 0.95]), look.skin);
    trim.shape(sphere(0.035, 8), at(I, 0, HEAD_Y - 0.02, 0.235), look.skin);
    for (const s of [-1, 1]) {
      trim.shape(sphere(0.05, 8), at(I, s * 0.13, HEAD_Y - 0.07, 0.175, [1, 0.8, 0.5]), "#ef7f8f");
      // Cat-eye glasses.
      trim.shape(new THREE.TorusGeometry(0.062, 0.017, 6, 14), at(I, s * 0.088, HEAD_Y + 0.035, 0.222, [1.15, 0.85, 1]), look.glasses);
      trim.shape(new THREE.ConeGeometry(0.028, 0.11, 6), at(I, s * 0.178, HEAD_Y + 0.085, 0.2, 1, 0, -s * 0.95), look.glasses);
      trim.shape(sphere(0.024, 8), at(I, s * 0.088, HEAD_Y + 0.035, 0.222), "#1a1420");
      trim.shape(sphere(0.04, 8), at(I, s * 0.232, HEAD_Y - 0.13, 0.02), "#ffc93c");
    }
    trim.shape(new THREE.TorusGeometry(0.05, 0.017, 6, 10, Math.PI), at(I, 0, HEAD_Y - 0.1, 0.208, [1, 0.9, 1], 0, Math.PI), "#c2223c");
    if (!look.rings) {
      trim.shape(new THREE.SphereGeometry(0.262, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), at(I, 0, HEAD_Y + 0.07, -0.01), look.hair);
      trim.shape(new THREE.TorusGeometry(0.245, 0.05, 8, 18).rotateX(Math.PI / 2), at(I, 0, HEAD_Y + 0.08, -0.01), "#f4ede1");
      trim.shape(sphere(0.085, 8), at(I, 0, HEAD_Y + 0.36, -0.01), "#f4ede1");
    }
    this.body.add(mesh(trim));

    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      const b = new Batch();
      b.shape(tube(0.075, 0.09, 0.46, 10), at(I, 0, -0.22, 0), coatColor);
      const hand = new Batch();
      hand.shape(sphere(0.075, 8), at(I, 0, -0.5, 0), look.skin);
      if (s > 0 && look.rings) {
        hand.shape(new THREE.BoxGeometry(0.1, 0.2, 0.28), at(I, 0.03, -0.72, 0), "#d8528c");
        hand.shape(new THREE.TorusGeometry(0.09, 0.015, 6, 12).rotateY(Math.PI / 2), at(I, 0.03, -0.6, 0), "#ffc93c");
      }
      arm.add(mesh(b, look.leopard ? mats.leopard : mats.plain), mesh(hand));
      arm.position.set(s * 0.25, 1.31, 0);
      arm.rotation.z = s * 0.28;
      this.arms.push(arm);
      this.body.add(arm);
    }
    this.headTop.position.y = HEAD_Y;
    this.body.add(this.headTop);
    this.group.add(this.body);
    if (look.rings) this.setHair(look.rings);
  }

  setHair(rings: number) {
    if (this.hair) {
      this.headTop.remove(this.hair);
      this.hair.geometry.dispose();
    }
    this.hair = new THREE.Mesh(hairGeometry(rings, this.look.hair), this.mats.plain);
    this.headTop.add(this.hair);
    this.look.rings = rings;
  }
  get hairHeight() {
    return 0.2 + (this.look.rings ?? 0) * RING;
  }

  /** `speed` 0 stands and breathes; about 1 is a stroll. */
  animate(dt: number, speed: number, wave = false) {
    this.phase += dt * (speed > 0.05 ? 5 + speed * 4.5 : 1.8);
    const s = Math.sin(this.phase);
    const amp = Math.min(speed, 1.6) * 0.5;
    this.legs[0].rotation.x = s * amp;
    this.legs[1].rotation.x = -s * amp;
    this.arms[0].rotation.x = -s * amp * 0.9;
    this.arms[1].rotation.x = wave ? -2.7 : s * amp * 0.9;
    this.arms[1].rotation.z = wave ? 0.5 + Math.sin(this.phase * 4) * 0.3 : 0.28;
    this.body.position.y = speed > 0.05 ? Math.abs(Math.cos(this.phase)) * 0.045 : s * 0.008;
    this.headTop.rotation.x = -speed * 0.05 + s * 0.012;
  }
}

/** A lawn flamingo, beak along +x. About a metre tall. */
export function flamingoGeometry() {
  const b = new Batch();
  const pink = "#ff5fa2";
  b.shape(sphere(0.24, 14), at(I, -0.05, 0.62, 0, [1.35, 0.85, 0.75]), pink);
  b.shape(new THREE.ConeGeometry(0.13, 0.34, 8), at(I, -0.42, 0.68, 0, [1, 1, 0.6], 0, 1.2), "#ff8fc0");
  const neck = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.66, 0),
    new THREE.Vector3(0.38, 0.8, 0),
    new THREE.Vector3(0.26, 1.02, 0),
    new THREE.Vector3(0.27, 1.22, 0),
    new THREE.Vector3(0.42, 1.27, 0),
  ]);
  b.shape(new THREE.TubeGeometry(neck, 14, 0.055, 8), I, pink);
  b.shape(sphere(0.085, 10), at(I, 0.45, 1.26, 0, [1.2, 1, 0.9]), pink);
  b.shape(new THREE.ConeGeometry(0.05, 0.2, 8), at(I, 0.58, 1.19, 0, 1, 0, -2.3), "#f4ede1");
  b.shape(new THREE.ConeGeometry(0.035, 0.1, 8), at(I, 0.63, 1.14, 0, 1, 0, -2.6), "#1a1420");
  b.shape(sphere(0.018, 6), at(I, 0.48, 1.29, 0.075), "#1a1420");
  b.shape(sphere(0.018, 6), at(I, 0.48, 1.29, -0.075), "#1a1420");
  for (const z of [-0.07, 0.07]) b.shape(tube(0.014, 0.014, 0.5, 6), at(I, -0.02, 0.22, z), "#3a3040");
  return b.geometry();
}
