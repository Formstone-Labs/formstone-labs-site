import * as THREE from "three";
import { Batch, at } from "./build";
import { DUCKPINS } from "./layout";
import type { Materials } from "./materials";

const I = new THREE.Matrix4();
const PIN_R = 0.13;
const BALL_R = 0.2;
const FOUL = DUCKPINS.z;
const HEAD_PIN = FOUL - 7.6;
const HALF_LANE = 1.2;

type Pin = { mesh: THREE.Group; x: number; z: number; vx: number; vz: number; down: number; ax: number; az: number };

/** Ten pins, three balls, no excuses. */
export class Duckpins {
  readonly group = new THREE.Group();
  private pins: Pin[] = [];
  private ball: THREE.Mesh;
  private arrow: THREE.Mesh;
  private v = new THREE.Vector2();
  private clock = 0;
  private settle = 0;
  private angle = 0;
  private hit = false;
  balls = 0;
  state: "idle" | "aiming" | "rolling" = "idle";

  constructor(
    mats: Materials,
    private report: (text: string, finished: boolean) => void,
    private sound: (name: "pins" | "roll") => void,
  ) {
    const b = new Batch();
    b.shape(
      new THREE.LatheGeometry(
        [[0, 0], [0.07, 0], [0.13, 0.16], [0.12, 0.27], [0.055, 0.4], [0.075, 0.49], [0.05, 0.56], [0, 0.58]].map(([x, y]) => new THREE.Vector2(x, y)),
        14,
      ),
      I,
      "#fffaf0",
    );
    b.shape(new THREE.TorusGeometry(0.068, 0.014, 6, 14).rotateX(Math.PI / 2), at(I, 0, 0.38, 0), "#d8283a");
    const g = b.geometry();
    for (let row = 0; row < 4; row++)
      for (let i = 0; i <= row; i++) {
        const mesh = new THREE.Group();
        mesh.add(new THREE.Mesh(g, mats.plain));
        this.group.add(mesh);
        this.pins.push({ mesh, x: DUCKPINS.x + (i - row / 2) * 0.52, z: HEAD_PIN - row * 0.45, vx: 0, vz: 0, down: 0, ax: 0, az: 0 });
      }
    const bb = new Batch();
    bb.shape(new THREE.SphereGeometry(BALL_R, 18, 12), I, "#ff5fa2");
    this.ball = new THREE.Mesh(bb.geometry(), mats.glow);
    const arrow = new Batch();
    arrow.box(I, [-0.05, 0, -2], [0.05, 0.02, -0.4], "#ffe28a");
    arrow.shape(new THREE.ConeGeometry(0.16, 0.4, 4).rotateX(-Math.PI / 2), at(I, 0, 0.02, -2.1, [1, 0.1, 1]), "#ffe28a");
    this.arrow = new THREE.Mesh(arrow.geometry(), mats.glow);
    this.group.add(this.ball, this.arrow);
    this.rack();
    this.reset();
  }

  private rack() {
    let k = 0;
    for (let row = 0; row < 4; row++)
      for (let i = 0; i <= row; i++) {
        const p = this.pins[k++];
        Object.assign(p, { x: DUCKPINS.x + (i - row / 2) * 0.52, z: HEAD_PIN - row * 0.45, vx: 0, vz: 0, down: 0 });
        p.mesh.visible = true;
        p.mesh.rotation.set(0, 0, 0);
        p.mesh.position.set(p.x, 0.1, p.z);
      }
    this.balls = 0;
  }
  private reset() {
    this.ball.position.set(DUCKPINS.x, 0.1 + BALL_R, FOUL);
    this.arrow.position.set(DUCKPINS.x, 0.13, FOUL);
    this.arrow.visible = false;
    this.v.set(0, 0);
  }

  aim() {
    if (this.balls === 0) this.rack();
    this.reset();
    this.state = "aiming";
    this.clock = 0;
    this.arrow.visible = true;
  }
  roll() {
    this.state = "rolling";
    this.arrow.visible = false;
    this.settle = 0;
    this.hit = false;
    this.balls++;
    this.v.set(-Math.sin(this.angle) * 7.5, -Math.cos(this.angle) * 7.5);
    this.sound("roll");
  }
  leave() {
    this.state = "idle";
    this.rack();
    this.reset();
  }

  update(dt: number) {
    if (this.state === "aiming") {
      this.clock += dt;
      this.angle = Math.sin(this.clock * 1.9) * 0.17;
      this.arrow.rotation.y = this.angle;
      return;
    }
    if (this.state !== "rolling") return;
    const steps = 4;
    for (let s = 0; s < steps; s++) this.step(dt / steps);
    this.settle += dt;
    if (this.settle > 3) this.finish();
  }

  private step(dt: number) {
    const b = this.ball.position;
    b.x += this.v.x * dt;
    b.z += this.v.y * dt;
    this.ball.rotation.x -= (7 * dt) / BALL_R;
    if (Math.abs(b.x - DUCKPINS.x) > HALF_LANE) this.v.x *= -0.6;
    if (b.z < HEAD_PIN - 1.9) {
      b.y -= dt * 2;
      this.v.multiplyScalar(0.96);
    }
    for (const p of this.pins) {
      if (!p.mesh.visible) continue;
      if (!p.down) this.bump(p, b.x, b.z, this.v.x, this.v.y, BALL_R + PIN_R, true);
      else if (p.down < 1) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 1 - dt * 1.6;
        p.vz *= 1 - dt * 1.6;
        for (const q of this.pins) if (!q.down && q.mesh.visible) this.bump(q, p.x, p.z, p.vx, p.vz, PIN_R * 2.5, false);
        p.down = Math.min(1, p.down + dt * 1.5);
        const lean = Math.min(1, p.down * 2.6) * (Math.PI / 2);
        p.mesh.rotation.set(p.az * lean, 0, -p.ax * lean);
        p.mesh.position.set(p.x, 0.1 + Math.sin(Math.min(1, p.down * 2.6) * Math.PI) * 0.15 + p.down * 0.1, p.z);
      }
    }
  }

  private bump(p: Pin, x: number, z: number, vx: number, vz: number, reach: number, ball: boolean) {
    const dx = p.x - x;
    const dz = p.z - z;
    const d = Math.hypot(dx, dz);
    const speed = Math.hypot(vx, vz);
    if (d > reach || speed < 0.8) return;
    p.down = 0.001;
    p.ax = dx / (d || 1);
    p.az = dz / (d || 1);
    const push = Math.max(0.6, (vx * p.ax + vz * p.az) * 0.62);
    p.vx = p.ax * push;
    p.vz = p.az * push;
    if (ball) {
      this.v.x -= p.ax * 0.35;
      this.v.y *= 0.97;
    }
    if (!this.hit) this.sound("pins");
    this.hit = true;
  }

  private finish() {
    this.state = "idle";
    const down = this.pins.filter((p) => p.down).length;
    for (const p of this.pins) if (p.down) p.mesh.visible = false;
    this.reset();
    const done = down === 10 || this.balls === 3;
    const text =
      down === 10
        ? this.balls === 1
          ? "Strike! Drinks are on somebody else."
          : `All ten in ${this.balls} balls. That’s a real bowler, hon.`
        : done
          ? `${down} of 10. The lane’s crooked. Everybody says so.`
          : down
            ? `${down} down. ${3 - this.balls === 1 ? "One ball" : "Two balls"} left.`
            : `Not a one. ${3 - this.balls === 1 ? "One ball" : "Two balls"} left.`;
    if (done) {
      this.balls = 0;
      this.rack();
    }
    this.report(text, done);
  }
}
