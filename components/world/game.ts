import * as THREE from "three";
import { projects, studio, vacancy } from "@/lib/content";
import { NEIGHBORS } from "@/lib/neighbors";
import { Batch, at, seeded } from "./build";
import { BALL_DROP, BOUNDS, DUCKPINS, FLAMINGOS, STOPS, doorstep, type Box, type Circle } from "./layout";
import { Bulbs, HOLIDAY, SignPainter, bulbMaterial, makeMaterials, uniforms, type Surface } from "./materials";
import { paintedScreens, type Kit } from "./rowhouse";
import { thirtyFourthStreet } from "./thirtyFourth";
import { city } from "./city";
import { Figure, flamingoGeometry } from "./figures";
import { Duckpins } from "./duckpins";
import { Sound } from "./audio";

export type Prompt = { label: string } | null;
export type GameEvents = {
  onPrompt(prompt: Prompt): void;
  onVisit(id: string): void;
  onSay(speaker: string, text: string): void;
  onFlamingo(found: number): void;
  onArrive(): void;
  onBowl(bowling: boolean): void;
};
export type GameOptions = GameEvents & { script: string; sans: string; reducedMotion: boolean };
export type Game = ReturnType<typeof createGame>;

type Spot = { x: number; z: number; r: number; label: () => string; act: () => void };

const I = new THREE.Matrix4();
const START = { x: -57, z: 1.2, heading: Math.PI / 2 };
const WALK = 4.6;
const RUN = 8.2;
const RADIUS = 0.42;
const START_RINGS = 4;

export function createGame(canvas: HTMLCanvasElement, opts: GameOptions) {
  const phone = matchMedia("(pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone || devicePixelRatio < 2, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio, phone ? 1.75 : 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#231f4c", 45, 200);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.2, 420);
  scene.add(new THREE.HemisphereLight("#8493ee", "#46395f", 0.95));
  const moon = new THREE.DirectionalLight("#aebcff", 0.75);
  moon.position.set(-60, 90, 50);
  scene.add(moon);

  uniforms.uWave.value = -10;
  uniforms.uTime.value = 0;
  uniforms.uTwinkle.value = opts.reducedMotion ? 0 : 1;

  // ---- The neighborhood ----
  const mats = makeMaterials();
  const painter = new SignPainter(opts.script, opts.sans);
  const bulbs = new Bulbs();
  const batches = Object.fromEntries(Object.keys(mats).map((k) => [k, new Batch()])) as Record<Surface, Batch>;
  const kit: Kit = { batches, signs: new Batch(), painter, bulbs, screenUv: paintedScreens(painter) };
  const block = thirtyFourthStreet(kit);
  const town = city(kit);
  const boxes: Box[] = town.boxes;
  const circles: Circle[] = [...block.circles, ...town.circles, { x: BALL_DROP.x, z: BALL_DROP.z, r: 0.7 }];

  // The New Year's pole.
  batches.plain.shape(new THREE.CylinderGeometry(0.09, 0.13, 13, 8), at(I, BALL_DROP.x, 6.5, BALL_DROP.z), "#d9deea");
  batches.plain.box(at(I, BALL_DROP.x, 0, BALL_DROP.z), [-0.6, 0, -0.6], [0.6, 0.5, 0.6], "#7a3030");

  for (const key of Object.keys(batches) as Surface[]) scene.add(new THREE.Mesh(batches[key].geometry(), mats[key]));
  scene.add(new THREE.Mesh(kit.signs.geometry(), painter.material()));
  const bulbPoints = bulbs.points();
  bulbPoints.frustumCulled = false;
  scene.add(bulbPoints);
  scene.add(sky());

  const flamingoGeo = flamingoGeometry();
  const flamingos = FLAMINGOS.map(([x, z], i) => {
    const mesh = new THREE.Mesh(flamingoGeo, mats.plain);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = i * 1.7;
    scene.add(mesh);
    return { mesh, x, z, found: 0 };
  });
  // Each hiding place glows a little, so a curious eye can pick it out.
  const hints = new Bulbs();
  for (const f of flamingos) hints.add(I, f.x, 0.8, f.z, "#ff5fa2", 1.6, -100);
  const hintPoints = hints.points();
  hintPoints.frustumCulled = false;
  scene.add(hintPoints);
  let found = 0;

  const sleigh = flamingoSleigh(flamingoGeo, mats);
  scene.add(sleigh);

  const train = new THREE.Group();
  {
    const b = new Batch();
    const g = new Batch();
    for (let c = 0; c < 2; c++) {
      const m = at(I, 0, 0.35, c * 27);
      b.box(m, [-1.35, 0.4, -13], [1.35, 3.6, 13], "#e6e9f2");
      b.box(m, [-1.38, 0.9, -13], [1.38, 1.3, 13], "#26408f");
      for (let z = -11.5; z < 12; z += 2.3) for (const s of [-1, 1]) g.box(m, [s * 1.38 - 0.01, 1.7, z], [s * 1.38 + 0.01, 2.8, z + 1.7], "#ffe2a8");
    }
    train.add(new THREE.Mesh(b.geometry(), mats.plain), new THREE.Mesh(g.geometry(), mats.glow));
    train.position.x = -257.5;
    scene.add(train);
  }

  const ball = new THREE.Group();
  {
    const b = new Batch();
    b.shape(new THREE.IcosahedronGeometry(0.75, 1), I, "#ffe6b0");
    ball.add(new THREE.Mesh(b.geometry(), mats.glow));
    const lights = new Bulbs();
    const r = seeded(5);
    for (let i = 0; i < 70; i++) {
      const y = 1 - (i / 69) * 2;
      const a = i * 2.4;
      const k = Math.sqrt(1 - y * y) * 0.85;
      lights.add(I, Math.cos(a) * k, y * 0.85, Math.sin(a) * k, HOLIDAY[Math.floor(r() * 6)], 0.5, -100);
    }
    ball.add(lights.points());
    ball.position.set(BALL_DROP.x, 12.6, BALL_DROP.z);
    scene.add(ball);
  }

  const snow = snowfall();
  if (!opts.reducedMotion) scene.add(snow);
  const fireworks = new Fireworks();
  scene.add(fireworks.points);

  // ---- People ----
  const hon = new Figure(mats, { skin: "#f0c4a4", hair: "#f0b83e", coat: "#fff", pants: "#1a1420", glasses: "#ff3f8e", leopard: true, rings: START_RINGS });
  scene.add(hon.group);
  const crown = new THREE.Group();
  hon.headTop.add(crown);

  const neighbors = NEIGHBORS.map((n) => {
    const figure = new Figure(mats, { ...n.look });
    figure.group.position.set(n.x, 0, n.z);
    figure.group.rotation.y = n.heading;
    scene.add(figure.group);
    circles.push({ x: n.x, z: n.z, r: 0.4 });
    return { ...n, figure, said: 0 };
  });
  const crowd = strollers(mats);
  for (const c of crowd) scene.add(c.figure.group);

  const sound = new Sound();
  const duckpins = new Duckpins(
    mats,
    (text, done) => {
      opts.onSay("Duckpins", text);
      if (done) setBowling(false);
      else duckpins.aim();
    },
    (n) => sound.play(n),
  );
  scene.add(duckpins.group);

  // ---- State ----
  const pos = new THREE.Vector3(START.x, 0, START.z);
  let heading = START.heading;
  let yaw = START.heading;
  let pitch = 0.2;
  let speed = 0;
  let playing = false;
  let paused = false;
  let intro = 0;
  let wave = -10;
  let bowling = false;
  let target: { x: number; z: number; near: number } | null = null;
  let stuck = 0;
  let drop = -1;
  let count = 0;
  let current: Spot | null = null;
  let currentLabel = "";
  const stick = { x: 0, y: 0 };
  const keys = new Set<string>();
  const look = { idle: 9 };

  const setBowling = (on: boolean) => {
    bowling = on;
    target = null;
    stick.x = stick.y = 0;
    opts.onBowl(on);
  };
  const leaveLane = () => {
    setBowling(false);
    duckpins.leave();
  };
  const visit = (id: string) => () => {
    sound.play("knock");
    opts.onVisit(id);
  };
  const spots: Spot[] = [
    ...[...projects, studio, vacancy].map((p) => {
      const d = doorstep(p.house);
      return { x: d.x, z: d.z, r: 4.8, label: () => (p.id === vacancy.id ? "Read the sign" : `Knock at ${p.name}`), act: visit(p.id) };
    }),
    ...neighbors.map((n) => ({
      x: n.x,
      z: n.z,
      r: 2.4,
      label: () => `Talk to ${n.name}`,
      act: () => {
        n.figure.group.rotation.y = Math.atan2(pos.x - n.x, pos.z - n.z);
        opts.onSay(n.name, n.lines[n.said++ % n.lines.length]);
      },
    })),
    ...town.shops.map((s) => ({ x: s.x, z: s.z, r: 2.3, label: () => "Look in the window", act: () => opts.onSay(s.name, s.line) })),
    {
      x: BALL_DROP.x,
      z: BALL_DROP.z,
      r: 7,
      label: () => (drop < 0 ? "Drop the ball" : ""),
      act: () => {
        if (drop >= 0) return;
        drop = 0;
        count = 6;
      },
    },
    {
      x: DUCKPINS.x,
      z: DUCKPINS.z + 2.4,
      r: 3.4,
      label: () => (!bowling ? "Bowl a few" : duckpins.state === "aiming" ? "Let it roll" : ""),
      act: () => {
        if (!bowling) {
          setBowling(true);
          duckpins.aim();
          opts.onSay("Duckpins", "You get three balls. Let it roll when the arrow points where you want it.");
        } else if (duckpins.state === "aiming") duckpins.roll();
      },
    },
  ];

  // ---- Moving about ----
  const blocked = (x: number, z: number) => {
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
    for (const b of boxes) if (x > b.x0 - RADIUS && x < b.x1 + RADIUS && z > b.z0 - RADIUS && z < b.z1 + RADIUS) return true;
    return false;
  };
  const move = (dx: number, dz: number) => {
    if (!blocked(pos.x + dx, pos.z)) pos.x += dx;
    if (!blocked(pos.x, pos.z + dz)) pos.z += dz;
    for (const c of circles) {
      const ox = pos.x - c.x;
      const oz = pos.z - c.z;
      const d = Math.hypot(ox, oz);
      const min = c.r + RADIUS;
      if (d < min && d > 0.001) {
        const nx = c.x + (ox / d) * min;
        const nz = c.z + (oz / d) * min;
        if (!blocked(nx, nz)) {
          pos.x = nx;
          pos.z = nz;
        }
      }
    }
  };
  const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

  const inWall = (x: number, z: number) => boxes.some((b) => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3);
  let reach = 6;
  let lane = 0;
  const laneEye = new THREE.Vector3(DUCKPINS.x, 3.1, DUCKPINS.z + 4.4);
  const laneAim = new THREE.Vector3(DUCKPINS.x, -1.2, DUCKPINS.z - 3.5);
  const eye = new THREE.Vector3();
  const focus = new THREE.Vector3();
  function placeCamera(dt: number, snap = false) {
    const hair = hon.hairHeight;
    focus.set(pos.x, 1.75 + hair * 0.35, pos.z);
    const want = (camera.aspect < 0.8 ? 7.4 : 6.2) + hair * 0.9;
    let free = want;
    for (let d = 0.8; d <= want; d += 0.4)
      if (inWall(pos.x - Math.sin(yaw) * Math.cos(pitch) * d, pos.z - Math.cos(yaw) * Math.cos(pitch) * d)) {
        free = Math.max(1.6, d - 0.6);
        break;
      }
    reach = snap || free < reach ? free : reach + (free - reach) * Math.min(1, dt * 3);
    eye.set(focus.x - Math.sin(yaw) * Math.cos(pitch) * reach, focus.y + Math.sin(pitch) * reach + 0.5, focus.z - Math.cos(yaw) * Math.cos(pitch) * reach);
    if (eye.y < 0.4) eye.y = 0.4;
    const ahead = 3;
    focus.x += Math.sin(yaw) * ahead;
    focus.z += Math.cos(yaw) * ahead;
    focus.y += 0.35;
    // Over the shoulder, so the hair is not in front of whoever you walk up to.
    const shoulder = Math.min(0.85, reach * 0.16);
    for (const v of [eye, focus]) {
      v.x -= Math.cos(yaw) * shoulder;
      v.z += Math.sin(yaw) * shoulder;
    }
    lane += ((bowling ? 1 : 0) - lane) * (snap ? 1 : Math.min(1, dt * 4));
    if (lane > 0.001) {
      eye.lerp(laneEye, lane);
      focus.lerp(laneAim, lane);
    }
  }
  const overlook = { eye: new THREE.Vector3(-76, 8.4, 2.5), at: new THREE.Vector3(-10, 5, 0) };
  const lookAt = overlook.at.clone();

  function step(dt: number) {
    uniforms.uTime.value += dt;
    const t = uniforms.uTime.value;

    if (playing && wave < 400) {
      wave += dt * (opts.reducedMotion ? 400 : 34);
      uniforms.uWave.value = wave;
    }

    // Input, relative to where the camera is looking.
    let fx = stick.x;
    let fy = stick.y;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fy += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fy -= 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) fx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) fx += 1;
    let push = Math.min(1, Math.hypot(fx, fy));
    const free = playing && intro >= 1 && !paused && !bowling;
    if (!free) push = 0;
    let want = 0;
    if (push > 0.08) {
      target = null;
      // yaw 0 looks along +z, where screen-right is -x.
      heading = turnTo(heading, yaw - Math.atan2(fx, fy), Math.min(1, dt * 11));
      want = keys.has("ShiftLeft") || keys.has("ShiftRight") || push > 0.96 && Math.hypot(stick.x, stick.y) > 0.96 ? RUN : WALK * push;
      // The camera drifts round to follow, unless someone is steering it.
      if (look.idle > 1.2 && fy > -0.3) yaw = turnTo(yaw, heading, Math.min(1, dt * 1.5));
    } else if (free && target) {
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      if (Math.hypot(dx, dz) < target.near) target = null;
      else {
        heading = turnTo(heading, Math.atan2(dx, dz), Math.min(1, dt * 11));
        if (look.idle > 1.2) yaw = turnTo(yaw, heading, Math.min(1, dt * 1.2));
        want = WALK * 1.15;
      }
    }
    speed += (want - speed) * Math.min(1, dt * 10);
    if (speed > 0.05) {
      const bx = pos.x;
      const bz = pos.z;
      move(Math.sin(heading) * speed * dt, Math.cos(heading) * speed * dt);
      stuck = Math.hypot(pos.x - bx, pos.z - bz) < speed * dt * 0.25 ? stuck + dt : 0;
      if (stuck > 0.35) target = null;
    }
    look.idle += dt;

    if (bowling) {
      pos.x += (DUCKPINS.x + 1.9 - pos.x) * Math.min(1, dt * 5);
      pos.z += (DUCKPINS.z + 0.6 - pos.z) * Math.min(1, dt * 5);
      heading = turnTo(heading, Math.PI, Math.min(1, dt * 6));
      yaw = turnTo(yaw, Math.PI, Math.min(1, dt * 5));
      pitch += (0.3 - pitch) * Math.min(1, dt * 4);
    }
    duckpins.update(dt);

    hon.group.position.copy(pos);
    hon.group.rotation.y = heading;
    hon.animate(dt, speed / WALK, playing && intro < 1);
    crown.rotation.y = t;

    for (const n of neighbors) n.figure.animate(dt, 0, Math.hypot(pos.x - n.x, pos.z - n.z) < 6 && n.said === 0);
    for (const c of crowd) {
      c.x += c.dir * c.speed * dt;
      if (Math.abs(c.x) > 50) c.dir = -c.dir;
      // Neighbors step around you.
      const near = Math.max(0, 1.3 - Math.hypot(c.x - pos.x, c.z - pos.z));
      c.side += (near * Math.sign(c.z - pos.z || 1) - c.side) * Math.min(1, dt * 4);
      c.figure.group.position.set(c.x, 0, c.z + c.side);
      c.figure.group.rotation.y = (c.dir * Math.PI) / 2;
      c.figure.animate(dt, c.speed / WALK * 1.6);
    }

    if (!opts.reducedMotion) {
      sleigh.position.set(Math.sin(t * 0.11) * 34, 8.9 + Math.sin(t * 0.9) * 0.18, 0);
      sleigh.rotation.y = Math.cos(t * 0.11) > 0 ? 0 : Math.PI;
      snow.position.set(Math.round(camera.position.x / 40) * 40, 0, Math.round(camera.position.z / 40) * 40);
    }
    train.position.z = ((t * 13) % 460) - 280;

    // Flamingos hop out of hiding.
    let dirty = false;
    flamingos.forEach((f, i) => {
      if (f.found) {
        if (f.found < 1) {
          f.found = Math.min(1, f.found + dt * 1.1);
          f.mesh.position.y = Math.sin(f.found * Math.PI * 0.7) * 3;
          f.mesh.rotation.y += dt * 14;
          f.mesh.scale.setScalar(Math.max(0.001, 1 - f.found ** 3));
          if (f.found === 1) f.mesh.visible = false;
        }
      } else if (free && Math.hypot(f.x - pos.x, f.z - pos.z) < 1.7) {
        f.found = 0.001;
        found++;
        dirty = true;
        hintPoints.geometry.attributes.data.setX(i, 0);
      } else f.mesh.rotation.z = Math.sin(t * 2 + i) * 0.05;
    });
    if (dirty) {
      hintPoints.geometry.attributes.data.needsUpdate = true;
      hon.setHair(START_RINGS + found);
      sound.play(found === flamingos.length ? "all" : "flamingo");
      if (found === flamingos.length) crownHair();
      opts.onFlamingo(found);
    }

    if (drop >= 0) {
      drop += dt;
      ball.position.y = 12.6 - Math.min(1, drop / 5) * 10.8;
      const left = 5 - Math.floor(drop);
      if (left !== count && left >= 0) {
        count = left;
        opts.onSay("The whole block", left ? `${left}…` : "Happy New Year, hon!");
        if (!left) fireworks.start();
      }
      if (drop > 5) fireworks.maybe(dt, () => sound.play("boom"));
      if (drop > 13) {
        drop = -1;
        ball.position.y = 12.6;
      }
    }
    fireworks.update(dt);
    // Look up.
    if (drop > 5 && look.idle > 1.5) pitch += (-0.16 - pitch) * Math.min(1, dt * 1.5);
    else if (pitch < 0.1 && look.idle > 1.5) pitch += (0.2 - pitch) * Math.min(1, dt * 1.5);
    sound.distance(Math.max(0, Math.hypot(Math.max(0, Math.abs(pos.x) - 55), Math.max(0, Math.abs(pos.z) - 10))));

    // What can I do here?
    let best: Spot | null = null;
    if (free || bowling) {
      let bd = Infinity;
      for (const s of spots) {
        const d = Math.hypot(s.x - pos.x, s.z - pos.z) / s.r;
        if (d < 1 && d < bd) {
          bd = d;
          best = s;
        }
      }
    }
    const label = best?.label() ?? "";
    if (best !== current || label !== currentLabel) {
      current = best;
      currentLabel = label;
      opts.onPrompt(label ? { label } : null);
    }

    placeCamera(dt);
    if (!playing || intro < 1) {
      if (playing) {
        intro = Math.min(1, intro + dt / (opts.reducedMotion ? 0.01 : 4.2));
        if (intro === 1) opts.onArrive();
      }
      const k = THREE.MathUtils.smootherstep(intro, 0.18, 1);
      const sway = opts.reducedMotion ? 0 : Math.sin(t * 0.25) * 0.5 * (1 - k);
      camera.position.lerpVectors(overlook.eye, eye, k);
      camera.position.z += sway;
      lookAt.lerpVectors(overlook.at, focus, k);
    } else {
      camera.position.copy(eye);
      lookAt.copy(focus);
    }
    camera.lookAt(lookAt);
  }

  function crownHair() {
    const b = new Bulbs();
    const h = hon.hairHeight;
    for (let i = 0; i < 80; i++) {
      const k = i / 80;
      const a = k * 36;
      const r = 0.3 - k * k * 0.15;
      b.add(I, Math.cos(a) * r, 0.18 + k * (h - 0.2), -0.05 + Math.sin(a) * r, HOLIDAY[i % 6], 0.13, -100);
    }
    b.add(I, 0, h + 0.15, -0.05, "#ffe9a0", 0.9, -100);
    const p = b.points();
    p.frustumCulled = false;
    crown.add(p);
  }

  // ---- Frame loop, trading resolution for smoothness on slower devices ----
  let raf = 0;
  let last = 0;
  let slow = 0;
  let manual = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const gap = (now - last) / 1000;
    last = now;
    if (manual) return;
    step(Math.min(gap, 0.05));
    renderer.render(scene, camera);
    if (gap < 0.5) slow = slow * 0.95 + gap * 0.05;
    if (slow > 0.03 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.82);
      renderer.setPixelRatio(ratio);
      resize();
      slow = 0;
    }
  };
  const resize = () => {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 68 : 56;
    // Leave room for the title: beside it on wide screens, above it on phones.
    overlook.at.set(-10, camera.aspect < 0.8 ? 0.5 : 5, camera.aspect < 0.8 ? 0 : -20);
    camera.updateProjectionMatrix();
    uniforms.uScale.value = (h * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  resize();

  // ---- Listening ----
  const cleanup = new AbortController();
  const { signal } = cleanup;
  addEventListener("resize", resize, { signal });
  const typing = (e: Event) => e.target instanceof HTMLElement && e.target.closest("input, textarea, select, dialog");
  addEventListener(
    "keydown",
    (e) => {
      if (!playing || paused || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if ((e.code === "KeyE" || ((e.code === "Enter" || e.code === "Space") && document.activeElement === document.body)) && !e.repeat) {
        e.preventDefault();
        current?.act();
      }
      keys.add(e.code);
    },
    { signal },
  );
  addEventListener("keyup", (e) => keys.delete(e.code), { signal });
  addEventListener("blur", () => keys.clear(), { signal });

  const drag = { id: -1, x: 0, y: 0, far: 0, at: 0 };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (drag.id !== -1) return;
      Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, at: performance.now() });
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.far += Math.abs(dx) + Math.abs(dy);
      if (drag.far < 8 || bowling) return;
      yaw -= dx * 0.0052;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.0035, -0.32, 0.95);
      look.idle = 0;
    },
    { signal },
  );
  const ray = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const release = (e: PointerEvent) => {
    if (e.pointerId !== drag.id) return;
    drag.id = -1;
    if (e.type === "pointercancel" || drag.far > 8 || performance.now() - drag.at > 350 || !playing || paused || intro < 1) return;
    if (bowling) {
      if (duckpins.state === "aiming") duckpins.roll();
      return;
    }
    // A tap walks there.
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    const hit = ray.ray.intersectPlane(floor, new THREE.Vector3());
    const p = hit ?? ray.ray.at(20, new THREE.Vector3());
    const dx = p.x - pos.x;
    const dz = p.z - pos.z;
    const far = Math.hypot(dx, dz);
    const k = Math.min(1, 30 / far);
    target = { x: pos.x + dx * k, z: pos.z + dz * k, near: 0.4 };
    stuck = 0;
  };
  canvas.addEventListener("pointerup", release, { signal });
  canvas.addEventListener("pointercancel", release, { signal });

  raf = requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });

  const teleport = (x: number, z: number, h: number) => {
    pos.set(x, 0, z);
    heading = yaw = h;
    pitch = 0.2;
    speed = 0;
    target = null;
    if (bowling) leaveLane();
    placeCamera(0, true);
  };

  return {
    /** Throw the switch. */
    start() {
      playing = true;
      if (!opts.reducedMotion) wave = -4;
      sound.play("switch");
    },
    interact: () => current?.act(),
    setStick(x: number, y: number) {
      stick.x = x;
      stick.y = y;
    },
    setPaused(p: boolean) {
      paused = p;
      keys.clear();
    },
    setSound: (on: boolean) => sound.set(on),
    leaveLane,
    travel(id: string) {
      const s = STOPS.find((q) => q.id === id);
      if (!s) return;
      if (intro < 1) {
        intro = 1;
        wave = 400;
        uniforms.uWave.value = wave;
        opts.onArrive();
      }
      // Stand back from a house, so there is something to look at.
      const back = s.kind === "project" ? 4.5 : 0;
      teleport(s.x, s.z - Math.cos(s.heading) * back, s.heading);
    },
    where: () => ({ x: pos.x, z: pos.z, heading }),
    flamingosLeft: () => flamingos.filter((f) => !f.found).map((f) => ({ x: f.x, z: f.z })),
    /** For tests: stop the clock, then advance it by hand. */
    debug: {
      hold: () => (manual = true),
      advance(seconds: number, draw = true) {
        for (let s = 0; s < seconds; s += 1 / 30) step(1 / 30);
        if (draw) renderer.render(scene, camera);
      },
      teleport,
      blocked,
      flamingos: FLAMINGOS,
      info: () => renderer.info.render,
      view: (y: number, p: number) => {
        yaw = y;
        pitch = p;
        look.idle = 0;
      },
    },
    dispose() {
      cancelAnimationFrame(raf);
      cleanup.abort();
      sound.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          for (const m of [o.material].flat() as THREE.Material[]) {
            if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
            m.dispose();
          }
        }
      });
      renderer.dispose();
    },
  };
}

function sky() {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(380, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 p;
        void main() {
          vec3 low = vec3(.27, .085, .21), mid = vec3(.045, .036, .15), high = vec3(.008, .011, .055);
          vec3 c = mix(low, mid, smoothstep(-.02, .26, p.y));
          c = mix(c, high, smoothstep(.2, .85, p.y));
          float d = distance(p, normalize(vec3(-.62, .42, -.5)));
          c += vec3(1.0, .93, .78) * smoothstep(.052, .047, d) + vec3(.35, .3, .5) * exp(-d * 7.0) * .55;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.position.x = -90;
  dome.position.z = -60;
  dome.renderOrder = -2;
  const r = seeded(88);
  const stars = new Float32Array(500 * 3);
  for (let i = 0; i < 500; i++) {
    const a = r() * 6.28;
    const y = 0.12 + r() * 0.86;
    const k = Math.sqrt(1 - y * y);
    stars.set([Math.cos(a) * k * 360 - 90, y * 360, Math.sin(a) * k * 360 - 60], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(stars, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ color: "#dfe4ff", size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false, depthWrite: false }));
  points.renderOrder = -1;
  group.add(dome, points);
  return group;
}

/** Snow falls in a tile around the camera; the shader wraps it. */
function snowfall() {
  const n = 1400;
  const r = seeded(12);
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 80, r() * 22, (r() - 0.5) * 80], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uScale: uniforms.uScale },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uScale;
        varying float a;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * (1.1 + fract(p.x * 7.3) * .8), 22.0);
          vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
          w.x += sin(uTime * .7 + position.z) * .6;
          // Wrap around the camera so there is always some nearby.
          w.xz = cameraPosition.xz + mod(w.xz - cameraPosition.xz + 40.0, 80.0) - 40.0;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(.07 * uScale / -mv.z, 1.0, 9.0);
          a = smoothstep(40.0, 25.0, -mv.z) * .75 * smoothstep(1.0, 3.0, -mv.z);
        }`,
      fragmentShader:
        "varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(.93, .95, 1.0, a * smoothstep(1.0, .3, d)); }",
    }),
  );
  points.frustumCulled = false;
  return points;
}

function flamingoSleigh(geo: THREE.BufferGeometry, mats: ReturnType<typeof makeMaterials>) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(geo, mats.plain);
    m.position.set(1.8 + Math.floor(i / 2) * 1.35, Math.floor(i / 2) * 0.12, i % 2 ? 0.45 : -0.45);
    m.scale.setScalar(1.15);
    g.add(m);
  }
  const b = new Batch();
  b.box(I, [-1.5, 0.35, -0.6], [0.7, 0.95, 0.6], "#c2223c");
  b.box(I, [-1.55, 0.95, -0.65], [-1.1, 1.7, 0.65], "#c2223c");
  for (const z of [-0.5, 0.5]) b.box(I, [-1.7, 0.1, z - 0.05], [1.1, 0.2, z + 0.05], "#ffc93c");
  b.shape(new THREE.SphereGeometry(0.55, 12, 9), at(I, -0.55, 1.25, 0), "#d8283a");
  b.shape(new THREE.SphereGeometry(0.28, 12, 9), at(I, -0.5, 1.95, 0), "#f0c4a4");
  b.shape(new THREE.SphereGeometry(0.26, 10, 8), at(I, -0.36, 1.8, 0, [0.8, 1, 1]), "#ffffff");
  b.shape(new THREE.ConeGeometry(0.28, 0.6, 12), at(I, -0.55, 2.35, 0, 1, 0, 0.2), "#d8283a");
  g.add(new THREE.Mesh(b.geometry(), mats.plain));
  const lights = new Bulbs();
  // Reins, and enough bulbs to be seen from Keswick Road.
  lights.line(I, [[0.7, 0.9, 0], [2, 0.75, 0], [4.8, 1, 0]], "#ffd98a", { gap: 0.25, size: 0.25 });
  lights.line(I, [[-1.6, 0.15, 0.62], [1.1, 0.15, 0.62]], HOLIDAY, { gap: 0.25 });
  lights.line(I, [[-1.6, 0.15, -0.62], [1.1, 0.15, -0.62]], HOLIDAY, { gap: 0.25 });
  g.add(lights.points());
  g.position.set(0, 8.9, 0);
  return g;
}

function strollers(mats: ReturnType<typeof makeMaterials>) {
  const r = seeded(410);
  const skins = ["#f0c4a4", "#e8b48c", "#c98f6a", "#8a5a3c", "#6a4230"];
  const coats = ["#c2313f", "#26408f", "#2f6b46", "#e0a021", "#5a2f6b", "#1fa39a", "#d8682a"];
  const any = <T,>(l: T[]) => l[Math.floor(r() * l.length)];
  return Array.from({ length: 12 }, (_, i) => {
    const figure = new Figure(mats, { skin: any(skins), hair: any(coats), coat: any(coats), pants: any(["#1a1420", "#3a3040", "#26304f"]), glasses: any(["#1a1420", "#ffc93c", "#ff5fa2"]), rings: r() < 0.3 ? 5 + Math.floor(r() * 5) : 0 });
    const k = 0.9 + r() * 0.14 - (i % 5 === 0 ? 0.28 : 0);
    figure.group.scale.setScalar(k);
    return { figure, x: -46 + r() * 92, z: (i % 2 ? 1 : -1) * (2.4 + r() * 2.2), dir: r() < 0.5 ? 1 : -1, speed: 0.8 + r() * 0.7, side: 0 };
  });
}

class Fireworks {
  private static MAX = 900;
  private p = new Float32Array(Fireworks.MAX * 3);
  private v = new Float32Array(Fireworks.MAX * 3);
  private c = new Float32Array(Fireworks.MAX * 3);
  private d = new Float32Array(Fireworks.MAX * 3);
  private life = new Float32Array(Fireworks.MAX);
  private head = 0;
  private wait = 0;
  readonly points: THREE.Points;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.c, 3));
    for (let i = 0; i < Fireworks.MAX; i++) this.d[i * 3 + 1] = -100;
    g.setAttribute("data", new THREE.BufferAttribute(this.d, 3));
    this.points = new THREE.Points(g, bulbMaterial());
    this.points.frustumCulled = false;
  }
  start() {
    this.wait = 0;
  }
  maybe(dt: number, boom: () => void) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.35 + Math.random() * 0.4;
    const x = BALL_DROP.x + 26 + Math.random() * 30;
    const y = 21 + Math.random() * 15;
    const z = (Math.random() - 0.5) * 44;
    const color = new THREE.Color(HOLIDAY[Math.floor(Math.random() * 6)]);
    for (let i = 0; i < 90; i++) {
      const k = this.head++ % Fireworks.MAX;
      const a = i * 2.4;
      const h = 1 - (i / 89) * 2;
      const r = Math.sqrt(1 - h * h);
      const s = 9 + Math.random() * 2;
      this.p.set([x, y, z], k * 3);
      this.v.set([Math.cos(a) * r * s, h * s + 1, Math.sin(a) * r * s], k * 3);
      this.c.set([color.r, color.g, color.b], k * 3);
      this.life[k] = 1;
    }
    this.points.geometry.attributes.color.needsUpdate = true;
    boom();
  }
  update(dt: number) {
    let any = false;
    for (let k = 0; k < Fireworks.MAX; k++) {
      if (this.life[k] <= 0) continue;
      any = true;
      this.life[k] -= dt * 0.55;
      const i = k * 3;
      for (let a = 0; a < 3; a++) {
        this.v[i + a] *= 1 - dt * 0.9;
        this.p[i + a] += this.v[i + a] * dt;
      }
      this.v[i + 1] -= dt * 2.4;
      this.d[i] = Math.max(0, this.life[k]) * 1.7;
    }
    this.points.visible = any;
    if (any) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.data.needsUpdate = true;
    }
  }
}
