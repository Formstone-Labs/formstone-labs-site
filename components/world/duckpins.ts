import * as THREE from "three";
import { at, ball, Batch, cone, cyl, ID, torus } from "./build";
import type { Kit } from "./houses";
import { groundAt } from "./map";
import { DUCKPINS } from "./layout";
import type { Materials } from "./materials";

const PIN_R = 0.13;
const BALL_R = 0.2;
/** Everything below is in the lane's own frame: the foul line is z = 0 and the ball rolls towards -z. */
const HEAD_PIN = -7.6;
const HALF_LANE = 1.2;
/** The lot slopes, so the lane is a deck standing on its high corner. */
const LANE_Y = Math.max(...[1, -4, -10].flatMap((d) => [-1.7, 1.7].map((s) => groundAt(DUCKPINS.x + Math.sin(DUCKPINS.heading) * -d + Math.cos(DUCKPINS.heading) * s, DUCKPINS.z + Math.cos(DUCKPINS.heading) * -d - Math.sin(DUCKPINS.heading) * s)))) + 0.05;
export { LANE_Y };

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
    this.group.position.set(DUCKPINS.x, LANE_Y, DUCKPINS.z);
    this.group.rotation.y = DUCKPINS.heading - Math.PI;
    const b = new Batch();
    b.shape(
      new THREE.LatheGeometry(
        [[0, 0], [0.07, 0], [0.13, 0.16], [0.12, 0.27], [0.055, 0.4], [0.075, 0.49], [0.05, 0.56], [0, 0.58]].map(([x, y]) => new THREE.Vector2(x, y)),
        28,
      ),
      ID,
      "#fffaf0",
    );
    b.shape(torus(0.2, 24), at(ID, 0, 0.38, 0, 0.068, 0, 0, Math.PI / 2), "#d8283a");
    const g = b.geometry();
    for (let row = 0; row < 4; row++)
      for (let i = 0; i <= row; i++) {
        const mesh = new THREE.Group();
        mesh.add(new THREE.Mesh(g, mats.person));
        this.group.add(mesh);
        this.pins.push({ mesh, x: (i - row / 2) * 0.52, z: HEAD_PIN - row * 0.45, vx: 0, vz: 0, down: 0, ax: 0, az: 0 });
      }
    const bb = new Batch();
    bb.shape(ball(30), at(ID, 0, 0, 0, BALL_R), "#ff5fa2");
    this.ball = new THREE.Mesh(bb.geometry(), mats.person);
    const arrow = new Batch();
    arrow.box(ID, [-0.05, 0, -2], [0.05, 0.02, -0.4], "#ffe28a");
    arrow.shape(cone(4), at(ID, 0, 0.02, -2.1, [0.16, 0.4, 0.04], 0, 0, -Math.PI / 2), "#ffe28a");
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
        Object.assign(p, { x: (i - row / 2) * 0.52, z: HEAD_PIN - row * 0.45, vx: 0, vz: 0, down: 0 });
        p.mesh.visible = true;
        p.mesh.rotation.set(0, 0, 0);
        p.mesh.position.set(p.x, 0.1, p.z);
      }
    this.balls = 0;
  }
  private reset() {
    this.ball.position.set(0, 0.1 + BALL_R, 0);
    this.arrow.position.set(0, 0.13, 0);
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
    if (Math.abs(b.x) > HALF_LANE) this.v.x *= -0.6;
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

/** The lane itself, out in the cold beside Roland Avenue. */
export function duckpinLane(kit: Kit) {
  const m = at(ID, DUCKPINS.x, LANE_Y, DUCKPINS.z, 1, DUCKPINS.heading - Math.PI);
  const { plain, glow, brick, signs, snow } = kit.batches;
  const back = -10.4;
  brick.box(m, [-1.9, -1.5, back - 0.35], [1.9, 3.9, back], "#8a3d34", 2.4);
  snow.box(m, [-1.95, 3.9, back - 0.4], [1.95, 4, back + 0.05], "#eef3ff", 3);
  const uv = kit.painter.sign("Duckpins", { bg: "#26408f", fg: "#ffe2a8", w: 620, h: 210 });
  signs.quad(m, [-1.65, 2.55, back + 0.05], [1.65, 2.55, back + 0.05], [1.65, 3.68, back + 0.05], [-1.65, 3.68, back + 0.05], "#ffffff", uv);
  kit.bulbs.line(m, [[-1.72, 2.48, back + 0.1], [1.72, 2.48, back + 0.1], [1.72, 3.75, back + 0.1], [-1.72, 3.75, back + 0.1], [-1.72, 2.48, back + 0.1]], ["#ffd98a", "#ff5fa2"], { gap: 0.16, size: 0.22 });
  plain.box(m, [-1.75, -1.2, back], [1.75, 0.055, 1.2], "#4a3a48");
  // Maple boards.
  for (let i = 0; i < 14; i++) plain.box(m, [-1.2 + i * 0.1715, 0.055, back + 0.1], [-1.2 + (i + 1) * 0.1715 - 0.006, 0.1, 1.2], ["#dca863", "#d39c55", "#e2b272"][(i * 7) % 3]);
  for (let i = -2; i <= 2; i++) plain.shape(cone(3), at(m, i * 0.36, 0.102, -3.1 - (2 - Math.abs(i)) * 0.3, [0.05, 0.16, 0.002], 0, 0, -Math.PI / 2), "#7a3030");
  plain.box(m, [-1.2, 0.1, -0.03], [1.2, 0.103, 0.03], "#2b1a2a");
  for (const s of [-1, 1]) {
    plain.box(m, [s * 1.4 - 0.13, 0.055, back + 0.1], [s * 1.4 + 0.13, 0.27, 0.9], "#7a3030");
    glow.box(m, [s * 1.4 - 0.035, 0.27, back + 0.1], [s * 1.4 + 0.035, 0.31, 0.9], "#ff7fb4");
    for (let z = back + 0.4; z < 1; z += 0.45) kit.bulbs.add(m, s * 1.4, 0.34, z, "#ff5fa2", 0.26, -100);
    plain.shape(cyl(0.7, 10), at(m, s * 1.7, 2.5, 0.9, [0.05, 5, 0.05]), "#1f5148");
  }
  for (let k = 0; k <= 1; k++) kit.bulbs.line(m, [[-1.7, 4.9, 0.9 - k * 2.2], [-0.8, 4.62, 0.9 - k * 2.2], [0, 4.52, 0.9 - k * 2.2], [0.8, 4.62, 0.9 - k * 2.2], [1.7, 4.9, 0.9 - k * 2.2]], ["#ffd98a"], { gap: 0.25, size: 0.24 });
  const w = (x0: number, z0: number, x1: number, z1: number) => {
    const e = m.elements;
    kit.solids.wall(e[0] * x0 + e[8] * z0 + e[12], e[2] * x0 + e[10] * z0 + e[14], e[0] * x1 + e[8] * z1 + e[12], e[2] * x1 + e[10] * z1 + e[14]);
  };
  w(-1.6, back, -1.6, 0.9);
  w(1.6, back, 1.6, 0.9);
  w(-1.6, 0.2, 1.6, 0.2);
}
