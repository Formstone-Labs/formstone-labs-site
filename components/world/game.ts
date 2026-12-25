import * as THREE from "three";
import { projects, studio, vacancy } from "@/lib/content";
import { NEIGHBORS } from "@/lib/neighbors";
import { flamingoSleigh, Fireworks, sky, snowfall } from "./atmosphere";
import { Sound } from "./audio";
import { Batch, ID, pick, seeded } from "./build";
import { Duckpins, LANE_Y } from "./duckpins";
import { Figure, flamingoGeometry } from "./figures";
import { lendFlamingo, planOf } from "./houses";
import { FLAMINGOS } from "./flamingos";
import { Kinetics } from "./kinetics";
import { BALL_DROP, DUCKPINS, STOPS, doorstep } from "./layout";
import { EAST, groundAt, map, on34th, openSpot, Solids, to34th, frontOf } from "./map";
import { Bulbs, HOLIDAY, LAMPS, makeMaterials, SignPainter, SKY, uniforms, type Materials } from "./materials";
import { along, groundHeight } from "./street";
import { Lamps } from "./lamps";
import { Post } from "./post";
import { ROOM } from "./interior";
import { buildRoom, type Room } from "./roomSets";
import { BLOCK } from "./thirtyFourth";
import { World } from "./world";

export type Prompt = { label: string } | null;
export type GameEvents = {
  onPrompt(prompt: Prompt): void;
  /** Somebody opened a door. Answer with `enter(id)` once the screen is dark. */
  onEnter(id: string): void;
  /** Somebody wants out. Answer with `leave()`. */
  onLeave(): void;
  /** Somebody sat down to play whatever is in this house. */
  onPlay(id: string): void;
  onSay(speaker: string, text: string): void;
  onFlamingo(found: number): void;
  onArrive(): void;
  onBowl(bowling: boolean): void;
};
export type GameOptions = GameEvents & { fonts: SignPainter["fonts"]; reducedMotion: boolean };
export type Game = ReturnType<typeof createGame>;

type Spot = { x: number; z: number; r: number; label: () => string; act: () => void };

const START = { ...on34th(-45.5, 0.9), heading: EAST };
const WALK = 4.6;
const RUN = 8.2;
const RADIUS = 0.42;
const START_RINGS = 4;
const BALL_TOP = groundAt(BALL_DROP.x, BALL_DROP.z) + 12.2;

export function createGame(canvas: HTMLCanvasElement, opts: GameOptions) {
  const phone = matchMedia("(pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY.fog, uniforms.uFog.value.x, uniforms.uFog.value.y);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.2, 420);
  scene.add(new THREE.HemisphereLight("#7f8fd8", "#37303e", 0.6));
  // The moon's shadows are drawn once and kept until you have walked out of them.
  const moon = new THREE.DirectionalLight("#b4c6ff", 0.85);
  const MOON = new THREE.Vector3(-62, 88, -34);
  const SHADE = 58;
  /** Which way the shadow camera faces. */
  const TURN = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(MOON, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  moon.castShadow = true;
  moon.shadow.mapSize.setScalar(2048);
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.05;
  Object.assign(moon.shadow.camera, { left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE, near: 10, far: 240 });
  scene.add(moon, moon.target);
  const shaded = { x: 1e6, z: 1e6 };
  const shadeAround = (x: number, z: number, force = false) => {
    if (!force && Math.hypot(x - shaded.x, z - shaded.z) < 14) return;
    if (!force || Math.hypot(x - shaded.x, z - shaded.z) > 14) Object.assign(shaded, { x, z });
    // Move by whole pixels of the shadow, so its edges stay put on the ground.
    const { target } = moon;
    target.position.set(shaded.x, groundAt(shaded.x, shaded.z), shaded.z).applyQuaternion(TURN.clone().invert());
    const texel = (SHADE * 2) / moon.shadow.mapSize.x;
    target.position.x = Math.round(target.position.x / texel) * texel;
    target.position.y = Math.round(target.position.y / texel) * texel;
    target.position.applyQuaternion(TURN);
    moon.position.copy(target.position).add(MOON);
    renderer.shadowMap.needsUpdate = true;
  };

  uniforms.uWave.value = -10;
  uniforms.uTime.value = 0;
  uniforms.uTwinkle.value = opts.reducedMotion ? 0 : 1;

  // ---- The neighborhood ----
  const aniso = Math.min(phone ? 8 : 16, renderer.capabilities.getMaxAnisotropy());
  const mats = makeMaterials(phone, aniso);
  const lamps = new Lamps(LAMPS);
  const post = Post.supported(renderer) ? new Post(renderer, !phone) : null;
  if (!phone) uniforms.uMirror.value = 0.2;
  let drawn = { calls: 0, triangles: 0 };
  /** The room you are standing in, if you went inside. */
  let room: Room | null = null;
  let restoreLight = () => {};
  /** Where you were on the street, and what has been played so far. */
  let outside: { id: string; x: number; z: number; heading: number } | null = null;
  const finished = new Map<string, string[]>();
  let drawnAt = -1;
  /** Something that throws a shadow has come or gone. */
  let stale = false;
  let sinceShade = 0;
  const draw = () => {
    if (pending) resize();
    if (room) {
      room.look(camera.position);
      room.shine();
      renderer.shadowMap.needsUpdate = true;
      if (post) drawn = post.render(room.scene, camera);
      else renderer.render(room.scene, camera);
      return;
    }
    const { x, z } = camera.position;
    const ahead = camera.getWorldDirection(new THREE.Vector3());
    const t = uniforms.uTime.value;
    const dt = drawnAt < 0 ? 0 : t - drawnAt;
    // After a jump there is nothing to fade from.
    lamps.update(x + ahead.x * 9, z + ahead.z * 9, uniforms.uWave.value, dt > 0.5 ? 0 : Math.max(dt, 1e-4));
    drawnAt = t;
    if (post) drawn = post.render(scene, camera);
    else renderer.render(scene, camera);
  };
  const painter = new SignPainter(opts.fonts, aniso);
  const flamingoGeo = flamingoGeometry();
  lendFlamingo(flamingoGeo);
  const solids = new Solids();
  /** Buildings only, for keeping the camera out of them. */
  const walls = new Solids();
  const paved = groundHeight();
  const heightAt = (x: number, z: number) => (room ? 0 : groundAt(x, z) + paved(x, z));
  const slope = (x: number, z: number) => (room ? 0 : groundAt(x, z));
  const world = new World(mats, painter, solids, paved, phone ? 52 : 64);
  world.onChange = () => (stale = true);
  scene.add(world.group);
  const heavens = sky();
  scene.add(heavens);

  const flamingos = FLAMINGOS.map(([x, z], i) => {
    const spot = openSpot(solids, x, z);
    const mesh = new THREE.Mesh(flamingoGeo, mats.person);
    mesh.position.set(spot.x, heightAt(spot.x, spot.z), spot.z);
    mesh.rotation.y = i * 1.7;
    scene.add(mesh);
    return { mesh, ...spot, found: 0 };
  });
  // Each hiding place glows a little, so a curious eye can pick it out.
  const hints = new Bulbs();
  for (const f of flamingos) hints.add(ID, f.x, heightAt(f.x, f.z) + 0.8, f.z, "#ff5fa2", 1.6, -100);
  const hintPoints = hints.points();
  hintPoints.frustumCulled = false;
  scene.add(hintPoints);
  let found = 0;

  const flight = new THREE.Group();
  flight.applyMatrix4(BLOCK);
  const sleigh = flamingoSleigh(flamingoGeo, mats);
  flight.add(sleigh);
  scene.add(flight);

  const ball = new THREE.Group();
  {
    const b = new Batch();
    const tint = new THREE.Color();
    b.shape(new THREE.IcosahedronGeometry(0.75, 3), ID, (p) => tint.setHSL(0.11, 0.9, 0.62 + 0.25 * Math.sin(p.x * 31 + p.y * 23 + p.z * 17)));
    ball.add(new THREE.Mesh(b.geometry(), mats.glow));
    const lights = new Bulbs();
    const r = seeded(5);
    for (let i = 0; i < 150; i++) {
      const y = 1 - (i / 149) * 2;
      const a = i * 2.4;
      const k = Math.sqrt(1 - y * y) * 0.8;
      lights.add(ID, Math.cos(a) * k, y * 0.8, Math.sin(a) * k, HOLIDAY[Math.floor(r() * 6)], 0.3, -100);
    }
    ball.add(lights.points());
    ball.position.set(BALL_DROP.x, BALL_TOP, BALL_DROP.z);
    scene.add(ball);
  }

  const snow = snowfall();
  if (!opts.reducedMotion) scene.add(snow);
  const fireworks = new Fireworks();
  scene.add(fireworks.points);

  // ---- People ----
  const hon = new Figure(mats, { skin: "#f0c4a4", hair: "#f0b83e", coat: "#fff", pants: "#1a1420", glasses: "#ff3f8e", leopard: true, rings: START_RINGS, extra: "bow" });
  scene.add(hon.group);
  const crown = new THREE.Group();
  hon.headTop.add(crown);

  const neighbors = NEIGHBORS.map((n) => {
    const figure = new Figure(mats, { ...n.look });
    const at = openSpot(solids, n.x, n.z);
    figure.group.position.set(at.x, heightAt(at.x, at.z), at.z);
    figure.group.rotation.y = n.heading;
    scene.add(figure.group);
    solids.circles.push({ ...at, r: 0.4 });
    return { ...n, ...at, figure, said: 0 };
  });
  const crowd = strollers(mats);
  for (const c of crowd) scene.add(c.figure.group);

  const sound = new Sound();
  const kinetics = new Kinetics(mats, new SignPainter(opts.fonts, aniso, 1024, 256), solids, heightAt, phone ? 65 : 95);
  kinetics.onBell = () => sound.play("bike");
  scene.add(kinetics.group);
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
  const pos = new THREE.Vector3(START.x, heightAt(START.x, START.z), START.z);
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

  /** What you're a passenger on, and how long you've been up there. */
  let ride: (typeof kinetics.rides)[number] | null = null;
  let aboard = 0;
  const tell = () => ride && opts.onSay(`Riding ${ride.name}`, ride.lines[ride.said++ % ride.lines.length]);
  const hopOn = (v: NonNullable<typeof ride>) => {
    if (bowling) leaveLane();
    ride = v;
    aboard = 0;
    target = null;
    speed = 0;
    look.idle = 9;
    sound.play("bike");
    tell();
  };
  const hopOff = () => {
    if (!ride) return;
    // On the curb side, clear of whatever is parked there.
    const { x, z, heading: h } = ride;
    const o = ride.entry.wide + 1;
    ride = null;
    const spot = openSpot(solids, x - Math.cos(h) * o, z + Math.sin(h) * o);
    pos.set(spot.x, heightAt(spot.x, spot.z), spot.z);
    heading = h;
  };
  const off: Spot = { x: 0, z: 0, r: 1, label: () => "Hop off", act: hopOff };
  const boarding = new Map(kinetics.rides.map((v): [typeof v, Spot] => [v, { x: 0, z: 0, r: 1, label: () => `Hop on ${v.name}`, act: () => hopOn(v) }]));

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
    opts.onEnter(id);
  };
  /** Which way the ball rolls. */
  const lane0 = { x: Math.sin(DUCKPINS.heading), z: Math.cos(DUCKPINS.heading) };
  const spots: Spot[] = [
    ...[...projects, studio, vacancy].map((p) => {
      const d = doorstep(p.house, 4.4);
      return { x: d.x, z: d.z, r: 5.4, label: () => (p.id === vacancy.id ? "Try the empty house" : `Go in ${p.name}`), act: visit(p.id) };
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
    ...shopfronts().map((s) => ({ x: s.x, z: s.z, r: 2.1, label: () => "What’s this place?", act: () => opts.onSay(s.name, `${s.kind}. ${s.address}, for real.`) })),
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
      x: DUCKPINS.x - lane0.x * 2.2,
      z: DUCKPINS.z - lane0.z * 2.2,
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
  const move = (dx: number, dz: number) => {
    // Short steps, so nobody runs through a wall between frames.
    const n = Math.ceil(Math.hypot(dx, dz) / 0.2);
    for (let i = 0; i < n; i++) {
      pos.x += dx / n;
      pos.z += dz / n;
      (room ? room.solids : solids).resolve(pos, RADIUS);
    }
  };
  const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

  let reach = 6;
  let lane = 0;
  const laneEye = new THREE.Vector3(DUCKPINS.x - lane0.x * 4.4, LANE_Y + 2.9, DUCKPINS.z - lane0.z * 4.4);
  const laneAim = new THREE.Vector3(DUCKPINS.x + lane0.x * 4, LANE_Y - 0.6, DUCKPINS.z + lane0.z * 4);
  const eye = new THREE.Vector3();
  const focus = new THREE.Vector3();
  function placeCamera(dt: number, snap = false) {
    const hair = hon.hairHeight;
    focus.set(pos.x, pos.y + 1.62 + hair * 0.35, pos.z);
    const want = room ? (camera.aspect < 0.8 ? 5.4 : 4.3) + hair * 0.3 : ride ? (camera.aspect < 0.8 ? 10 : 8) + hair * 0.6 : (camera.aspect < 0.8 ? 6.2 : 5) + hair * 0.9;
    let free = want;
    // Indoors the near wall just isn't drawn, so the camera can stand behind it.
    if (!room && !ride) for (let d = 0.8; d <= want; d += 0.4)
      if (walls.hits(pos.x - Math.sin(yaw) * Math.cos(pitch) * d, pos.z - Math.cos(yaw) * Math.cos(pitch) * d, 0.35)) {
        free = Math.max(1.6, d - 0.6);
        break;
      }
    // Nor with a telephone pole against the lens.
    if (!room && !ride && solids.occupied(pos.x - Math.sin(yaw) * free, pos.z - Math.cos(yaw) * free, 0.7) && pitch < 0.35) free = Math.max(1.6, free - 1.7);
    reach = snap || free < reach ? free : reach + (free - reach) * Math.min(1, dt * 3);
    eye.set(focus.x - Math.sin(yaw) * Math.cos(pitch) * reach, focus.y + Math.sin(pitch) * reach + (room ? 0.25 : 0.5), focus.z - Math.cos(yaw) * Math.cos(pitch) * reach);
    eye.y = Math.max(eye.y, slope(eye.x, eye.z) + 0.55);
    const ahead = 3;
    focus.x += Math.sin(yaw) * ahead;
    focus.z += Math.cos(yaw) * ahead;
    // Look up a hill or down it.
    if (ride) focus.y -= camera.aspect < 0.8 ? 2.4 : 1.7;
    focus.y += (room ? (camera.aspect < 0.8 ? -1 : -0.4) : 0.35) + THREE.MathUtils.clamp(slope(pos.x + Math.sin(yaw) * 5, pos.z + Math.cos(yaw) * 5) - slope(pos.x, pos.z), -1, 1) * 0.55;
    // Over the shoulder, so the hair is not in front of whoever you walk up to.
    const shoulder = room && camera.aspect >= 0.8 ? 1.15 : Math.min(0.85, reach * 0.16);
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
  const overlook = { eye: new THREE.Vector3(), at: new THREE.Vector3() };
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
    const free = playing && intro >= 1 && !paused && !bowling && !ride;
    if (!free) push = 0;
    let want = 0;
    if (push > 0.08) {
      target = null;
      // yaw 0 looks along +z, where screen-right is -x.
      heading = turnTo(heading, yaw - Math.atan2(fx, fy), Math.min(1, dt * 11));
      want = room ? 2.9 * push : keys.has("ShiftLeft") || keys.has("ShiftRight") || push > 0.96 && Math.hypot(stick.x, stick.y) > 0.96 ? RUN : WALK * push;
      // The camera drifts round to follow, unless someone is steering it.
      if (look.idle > 1.2 && fy > -0.3) yaw = turnTo(yaw, heading, Math.min(1, dt * 1.5));
    } else if (free && target) {
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      if (Math.hypot(dx, dz) < target.near) target = null;
      else {
        heading = turnTo(heading, Math.atan2(dx, dz), Math.min(1, dt * 11));
        if (look.idle > 1.2) yaw = turnTo(yaw, heading, Math.min(1, dt * 1.2));
        want = room ? 2.7 : WALK * 1.15;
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
      pos.x += (DUCKPINS.x - lane0.x * 1.1 - lane0.z * 1.05 - pos.x) * Math.min(1, dt * 5);
      pos.z += (DUCKPINS.z - lane0.z * 1.1 + lane0.x * 1.05 - pos.z) * Math.min(1, dt * 5);
      heading = turnTo(heading, DUCKPINS.heading, Math.min(1, dt * 6));
      yaw = turnTo(yaw, DUCKPINS.heading, Math.min(1, dt * 5));
      pitch += (0.3 - pitch) * Math.min(1, dt * 4);
    }
    duckpins.update(dt);

    if (!room) {
      kinetics.update(t, dt, free ? pos : null, pos);
      if (free) {
        kinetics.resolve(pos, RADIUS);
        solids.resolve(pos, RADIUS);
      }
    }
    if (ride) {
      pos.copy(kinetics.seat(ride));
      // Her feet are where her position is, and she is sitting down.
      pos.y -= 0.66;
      heading = ride.heading;
      if (look.idle > 1.2) {
        // From a little to one side, to see what she's sitting on.
        yaw = turnTo(yaw, heading + 0.42, Math.min(1, dt * 1.6));
        pitch += (0.24 - pitch) * Math.min(1, dt * 1.5);
      }
      if (!paused) aboard += dt;
      if (aboard > 13 && ride.said < ride.lines.length) {
        aboard = 0;
        tell();
      }
    } else pos.y += (heightAt(pos.x, pos.z) - pos.y) * Math.min(1, dt * 14);
    hon.group.position.copy(pos);
    hon.group.rotation.y = heading;
    if (ride) hon.perch(dt, t);
    else hon.animate(dt, speed / WALK, playing && intro < 1);
    crown.rotation.y = t;

    if (room) indoors(room, t, dt);
    else outdoors(t, dt, free);

    // What can I do here?
    let best: Spot | null = null;
    if (free || bowling) {
      let bd = Infinity;
      for (const s of room ? room.spots : spots) {
        const d = Math.hypot(s.x - pos.x, s.z - pos.z) / s.r;
        if (d < 1 && d < bd) {
          bd = d;
          best = s;
        }
      }
    }
    // A ride won't wait, so it comes before anything that will.
    if (ride) best = paused ? null : off;
    else if (free && !room) {
      const n = kinetics.near(pos.x, pos.z);
      if (n && n.d < 2.6) best = boarding.get(n.ride)!;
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
    heavens.position.copy(camera.position);
    // Drawing every shadow again is slow, so new houses share a turn.
    sinceShade += dt;
    if (stale && !room && sinceShade > 0.6) {
      stale = false;
      sinceShade = 0;
      shadeAround(shaded.x, shaded.z, true);
    }
    if (!room) shadeAround(playing ? pos.x : START.x + 20, playing ? pos.z : START.z);
  }

  function indoors(here: Room, t: number, dt: number) {
    for (const p of here.people) {
      // They turn to look at you.
      const d = Math.hypot(pos.x - p.x, pos.z - p.z);
      if (d < 2.2) p.figure.group.rotation.y = turnTo(p.figure.group.rotation.y, Math.atan2(pos.x - p.x, pos.z - p.z), Math.min(1, dt * 4));
      p.figure.animate(dt, 0);
    }
    for (const tick of here.ticks) tick(t, dt);
    if (look.idle > 2.5) pitch += (0.1 - pitch) * Math.min(1, dt);
    sound.distance(26);
  }

  function outdoors(t: number, dt: number, free: boolean) {
    for (const n of neighbors) {
      const d = Math.hypot(pos.x - n.x, pos.z - n.z);
      n.figure.group.visible = d < 75;
      if (d < 75) n.figure.animate(dt, 0, d < 6 && n.said === 0);
    }
    for (const c of crowd) {
      c.t += (c.dir * c.speed * dt) / c.length;
      if (c.t < 0 || c.t > 1) c.dir = c.t < 0 ? 1 : -1;
      const x = c.a.x + (c.b.x - c.a.x) * c.t;
      const z = c.a.z + (c.b.z - c.a.z) * c.t;
      const away = Math.hypot(x - pos.x, z - pos.z);
      c.figure.group.visible = away < 80;
      if (away > 80) continue;
      // Neighbors step around you, and out of the way of a crocodile.
      const [ux, uz] = [(c.b.x - c.a.x) / c.length, (c.b.z - c.a.z) / c.length];
      const off = (pos.x - x) * -uz + (pos.z - z) * ux;
      let step = Math.max(0, 1.2 - away) * -Math.sign(off || 1);
      const n = kinetics.near(x, z);
      if (n && n.d < 0.7) step = (0.7 - n.d) * Math.sign(n.dx * -uz + n.dz * ux || 1);
      c.side += (step - c.side) * Math.min(1, dt * 4);
      const [px, pz] = [x - uz * c.side, z + ux * c.side];
      c.figure.group.position.set(px, heightAt(px, pz), pz);
      c.figure.group.rotation.y = Math.atan2(ux * c.dir, uz * c.dir);
      c.figure.animate(dt, (c.speed / WALK) * 1.6);
    }

    if (!opts.reducedMotion) {
      sleigh.position.set(Math.sin(t * 0.11) * 34, 13.2 + Math.sin(t * 0.9) * 0.18, 0);
      sleigh.rotation.y = Math.cos(t * 0.11) > 0 ? 0 : Math.PI;
      snow.position.set(Math.round(camera.position.x / 40) * 40, pos.y - 1, Math.round(camera.position.z / 40) * 40);
    } else sleigh.position.y = 13.2;

    // Flamingos hop out of hiding.
    let dirty = false;
    flamingos.forEach((f, i) => {
      if (f.found) {
        if (f.found < 1) {
          f.found = Math.min(1, f.found + dt * 1.1);
          f.mesh.position.y = heightAt(f.x, f.z) + Math.sin(f.found * Math.PI * 0.7) * 3;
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
      ball.position.y = BALL_TOP - Math.min(1, drop / 5) * 10.8;
      const left = 5 - Math.floor(drop);
      if (left !== count && left >= 0) {
        count = left;
        opts.onSay("The whole block", left ? `${left}…` : "Happy New Year, hon!");
        if (!left) fireworks.start();
      }
      if (drop > 5) fireworks.maybe(dt, () => sound.play("boom"));
      if (drop > 13) {
        drop = -1;
        ball.position.y = BALL_TOP;
      }
    }
    fireworks.update(dt);
    // Look up.
    if (drop > 5 && look.idle > 1.5) pitch += (-0.16 - pitch) * Math.min(1, dt * 1.5);
    else if (pitch < 0.1 && look.idle > 1.5) pitch += (0.2 - pitch) * Math.min(1, dt * 1.5);
    const here = to34th(pos.x, pos.z);
    sound.distance(Math.hypot(Math.max(0, Math.abs(here.along) - 55), Math.max(0, Math.abs(here.across) - 10)));
  }

  function crownHair() {
    const b = new Bulbs();
    const h = hon.hairHeight;
    for (let i = 0; i < 80; i++) {
      const k = i / 80;
      const a = k * 36;
      const r = 0.3 - k * k * 0.15;
      b.add(ID, Math.cos(a) * r, 0.18 + k * (h - 0.2), -0.05 + Math.sin(a) * r, HOLIDAY[i % 6], 0.13, -100);
    }
    b.add(ID, 0, h + 0.15, -0.05, "#ffe9a0", 0.9, -100);
    const p = b.points();
    p.frustumCulled = false;
    crown.add(p);
  }

  // ---- Frame loop ----
  // Full resolution is the point, so it is only given up when a device has
  // shown for a while that it can't keep up, and it comes back if that passes.
  let raf = 0;
  let last = 0;
  let manual = false;
  const best = () => {
    const css = (canvas.clientWidth || innerWidth) * (canvas.clientHeight || innerHeight);
    return Math.min(devicePixelRatio, phone ? 3 : 2, Math.sqrt((phone ? 2.4e6 : 8.5e6) / css));
  };
  const least = () => Math.min(best(), phone ? 1.75 : 1);
  let quality = 1;
  let ratio = 0;
  /**
   * Changing the size of a canvas wipes it. So it only ever happens just before
   * a frame is drawn, or whoever is walking sees a blank one.
   */
  let pending = false;
  const watch = { settle: 0, frames: 0, time: 0, good: 0, patience: 20 };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const gap = (now - last) / 1000;
    last = now;
    if (manual) return;
    step(Math.min(gap, 0.05));
    const building = !room && world.update(playing ? pos.x : START.x, playing ? pos.z : START.z);
    draw();
    if (gap > 0.4 || building || !playing) {
      Object.assign(watch, { settle: 0, frames: 0, time: 0 });
      return;
    }
    if ((watch.settle += gap) < 3) return;
    watch.time += gap;
    if (++watch.frames < 50) return;
    const average = watch.time / watch.frames;
    watch.frames = watch.time = 0;
    if (average > 0.027 && ratio > least() + 0.01) {
      quality *= 0.86;
      watch.good = 0;
      pending = true;
    } else if (average < 0.0185 && quality < 1 && ++watch.good > watch.patience) {
      quality = Math.min(1, quality / 0.86);
      watch.good = 0;
      // Going up and down all evening would be worse than either.
      watch.patience *= 10;
      pending = true;
    }
  };
  const resize = () => {
    pending = false;
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    ratio = Math.max(least(), best() * quality);
    const [pw, ph] = [Math.floor(w * ratio), Math.floor(h * ratio)];
    if (canvas.width !== pw || canvas.height !== ph) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      post?.setSize(pw, ph);
    }
    camera.aspect = w / h;
    const tall = camera.aspect < 0.8;
    camera.fov = tall ? 66 : 55;
    // Leave room for the title: beside it on wide screens, above it on phones.
    const aim = tall ? on34th(-30, 0) : on34th(-30, -11);
    const from = tall ? on34th(-67.5, 0) : on34th(-62.5, 1.4);
    const low = groundAt(from.x, from.z);
    overlook.eye.set(from.x, low + 3.4, from.z);
    overlook.at.set(aim.x, low + (tall ? -1.6 : 5.2), aim.z);
    camera.updateProjectionMatrix();
    uniforms.uScale.value = (h * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  resize();
  world.update(START.x, START.z, true);
  shadeAround(START.x + 20, START.z);

  // ---- Listening ----
  const cleanup = new AbortController();
  const { signal } = cleanup;
  addEventListener("resize", () => (pending = true), { signal });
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
    // Walk down the ray to the hillside.
    let hit: THREE.Vector3 | null = null;
    for (let d = 1; d < 90 && !hit; d += 0.4) {
      const q = ray.ray.at(d, new THREE.Vector3());
      if (q.y < slope(q.x, q.z) + 0.1) hit = q;
    }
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

  let over = false;
  /** Resolves once the graphics card has everything it needs, so the first steps don't stutter. */
  const ready = (post ? post.compile(scene, camera) : renderer.compileAsync(scene, camera)).then(() => {
    if (over) return;
    draw();
    raf = requestAnimationFrame((t) => {
      last = t;
      frame(t);
    });
  });

  const arriveNow = () => {
    intro = 1;
    wave = 400;
    uniforms.uWave.value = wave;
    opts.onArrive();
  };
  const place = (x: number, z: number, h: number) => {
    pos.set(x, heightAt(x, z), z);
    heading = yaw = h;
    pitch = room ? 0.1 : 0.2;
    speed = 0;
    target = null;
    stick.x = stick.y = 0;
    keys.clear();
    placeCamera(0, true);
  };
  const stepOut = () => {
    ride = null;
    if (!room) return;
    restoreLight();
    scene.add(hon.group);
    room.dispose();
    room = null;
    shadeAround(shaded.x, shaded.z, true);
  };
  const teleport = (x: number, z: number, h: number) => {
    stepOut();
    drawnAt = -1;
    const spot = openSpot(solids, x, z);
    pos.set(spot.x, heightAt(spot.x, spot.z), spot.z);
    world.update(pos.x, pos.z, true);
    heading = yaw = h;
    pitch = 0.2;
    speed = 0;
    target = null;
    if (bowling) leaveLane();
    placeCamera(0, true);
  };

  return {
    ready,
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
    /** Through a front door. False if nobody has furnished that house yet. */
    enter(id: string) {
      const home = [...projects, studio, vacancy].find((p) => p.id === id);
      if (!home) return false;
      if (bowling) leaveLane();
      stepOut();
      const next = buildRoom(id, mats, opts.fonts, aniso, phone, finished.get(id), {
        play: opts.onPlay,
        say: opts.onSay,
        leave: opts.onLeave,
        still: opts.reducedMotion,
      });
      if (!next) return false;
      if (intro < 1) arriveNow();
      outside = { id, ...doorstep(home.house, 5.6) };
      room = next;
      restoreLight = room.enter();
      room.scene.add(hon.group);
      place(-1.2, ROOM.z1 - 1.5, Math.PI);
      return true;
    },
    /** Back out to the sidewalk. */
    leave() {
      if (!room || !outside) return;
      const { x, z, heading: h } = outside;
      stepOut();
      teleport(x, z, h);
    },
    /** The game in this house is over: let the room show it. */
    finish(id: string, result: string[] = []) {
      finished.set(id, result);
      if (room && outside?.id === id) {
        room.onFinish(result, false);
        sound.play("all");
      }
    },
    inside: () => (room ? outside!.id : null),
    travel(id: string) {
      const v = kinetics.rides.find((q) => q.id === id);
      if (v) {
        if (intro < 1) arriveNow();
        teleport(v.x, v.z, v.heading);
        hopOn(v);
        yaw = v.heading + 0.42;
        step(0);
        placeCamera(0, true);
        return;
      }
      const s = STOPS.find((q) => q.id === id);
      if (!s) return;
      if (intro < 1) arriveNow();
      teleport(s.x, s.z, s.heading);
    },
    where: () => (room && outside ? { x: outside.x, z: outside.z, heading: outside.heading } : { x: pos.x, z: pos.z, heading }),
    rides: () => kinetics.rides.map(({ id, x, z }) => ({ id, x, z })),
    flamingosLeft: () => flamingos.filter((f) => !f.found).map((f) => ({ x: f.x, z: f.z })),
    /** For tests: stop the clock, then advance it by hand. */
    debug: {
      hold: () => (manual = true),
      advance(seconds: number, show = true) {
        for (let s = 0; s < seconds; s += 1 / 30) step(1 / 30);
        if (show) draw();
      },
      teleport,
      place,
      room: () => room,
      solids,
      flamingos,
      neighbors,
      kinetics,
      spots,
      camera,
      /** Builds everything, for a look round. */
      build: () => {
        while (world.update(pos.x, pos.z));
      },
      ratio: () => ratio,
      plan: planOf,
      ground: groundAt,
      /** A picture from anywhere, for checking a building against the survey. */
      photo(eye: [number, number, number], at: [number, number, number], fov = 50) {
        world.update(eye[0], eye[2], true);
        shadeAround(at[0], at[2], true);
        hon.group.visible = false;
        camera.fov = fov;
        camera.updateProjectionMatrix();
        camera.position.set(...eye);
        camera.lookAt(...at);
        heavens.position.copy(camera.position);
        draw();
      },
      /** Heights of whatever is on top, seen from straight above, in metres. */
      heights(x0: number, z0: number, size: number, px: number) {
        const target = new THREE.WebGLRenderTarget(px, px, { type: THREE.FloatType });
        const above = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 1, 400);
        above.position.set(x0 + size / 2, 200, z0 + size / 2);
        above.up.set(0, 0, -1);
        above.lookAt(x0 + size / 2, 0, z0 + size / 2);
        const hidden: THREE.Object3D[] = [];
        for (const o of world.group.children) o.visible = true;
        scene.traverse((o) => {
          if (o.visible && (o instanceof THREE.Points || o instanceof THREE.LineSegments || o === heavens)) hidden.push(o);
        });
        for (const o of hidden) o.visible = false;
        scene.overrideMaterial = new THREE.ShaderMaterial({
          vertexShader:
            "varying float h; void main() { vec4 w = vec4(position, 1.0);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nw = modelMatrix * w; h = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
          fragmentShader: "varying float h; void main() { gl_FragColor = vec4(h, 0.0, 0.0, 1.0); }",
        });
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene, above);
        const out = new Float32Array(px * px * 4);
        renderer.readRenderTargetPixels(target, 0, 0, px, px, out);
        renderer.setRenderTarget(null);
        scene.overrideMaterial = null;
        for (const o of hidden) o.visible = true;
        target.dispose();
        return Array.from({ length: px * px }, (_, i) => out[(px - 1 - Math.floor(i / px)) * px * 4 + (i % px) * 4]);
      },
      draw,
      /** Triangles on show, by what they belong to. */
      census: () => {
        const sum: Record<string, number> = {};
        const visit = (o: THREE.Object3D, path: string) => {
          if (!o.visible) return;
          if (o instanceof THREE.Mesh) {
            const g = o.geometry as THREE.BufferGeometry;
            const n = ((g.index?.count ?? g.attributes.position.count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
            const k = `${path}/${o instanceof THREE.InstancedMesh ? "copies" : "mesh"}${o.name}:${Object.entries(mats).find(([, m]) => m === o.material)?.[0] ?? "other"}`;
            sum[k] = (sum[k] ?? 0) + n;
          }
          for (const c of o.children) visit(c, o === scene ? c.type : path);
        };
        visit(scene, "scene");
        return Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${Math.round(v / 1000)}k`);
      },
      info: () => ({ ...renderer.info.render, ...drawn, geometries: renderer.info.memory.geometries }),
      view: (y: number, p: number) => {
        yaw = y;
        pitch = p;
        look.idle = 0;
      },
    },
    dispose() {
      over = true;
      cancelAnimationFrame(raf);
      cleanup.abort();
      sound.dispose();
      stepOut();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          for (const m of [o.material].flat() as THREE.Material[]) {
            if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
            m.dispose();
          }
        }
      });
      post?.dispose();
      renderer.dispose();
    },
  };
}

/** Every real shop on the map, and where to stand to look in its window. */
function shopfronts() {
  return map.buildings.flatMap((b) => {
    if (!b.s?.length || !b.e.includes("2")) return [];
    const f = frontOf(b);
    return b.s.map(([name, kind, address], i) => {
      const u = ((i + 0.5) / b.s!.length - 0.5) * f.w;
      return { name, kind, address, x: f.x + f.nz * u + f.nx * 1.5, z: f.z - f.nx * u + f.nz * 1.5 };
    });
  });
}

/** People out walking: some on 34th, some on the Avenue. */
function strollers(mats: Materials) {
  const r = seeded(410);
  const skins = ["#f0c4a4", "#e8b48c", "#c98f6a", "#8a5a3c", "#6a4230"];
  const coats = ["#c2313f", "#26408f", "#2f6b46", "#e0a021", "#6b3a86", "#1fa39a", "#d8682a", "#d8528c"];
  const hives = ["#e9b949", "#b8452f", "#5a2f24", "#f0dcc0", "#d8682a", "#3a2030", "#e58ab8"];
  const paths: { a: { x: number; z: number }; b: { x: number; z: number } }[] = [];
  for (let i = 0; i < 11; i++) {
    const across = (i % 2 ? 1 : -1) * (0.9 + r() * 2);
    paths.push({ a: on34th(-46, across), b: on34th(46, across + (r() - 0.5)) });
  }
  // The Avenue, a block at a time, on both sidewalks.
  const line = [...along("West 36th Street", 4)].filter((p) => p.x < -86 && p.x > -545).sort((p, q) => q.x - p.x);
  for (let i = 0; i + 12 < line.length; i += 9) {
    const [p, q] = [line[i], line[i + 11]];
    for (const s of i % 2 ? [1] : [-1, 1]) {
      const o = s * (p.w / 2 + 2.1);
      const n = Math.hypot(q.x - p.x, q.z - p.z);
      const [nx, nz] = [-(q.z - p.z) / n, (q.x - p.x) / n];
      paths.push({ a: { x: p.x + nx * o, z: p.z + nz * o }, b: { x: q.x + nx * o, z: q.z + nz * o } });
    }
  }
  return paths.map(({ a, b }, i) => {
    const beehive = r() < 0.55;
    const figure = new Figure(mats, {
      skin: pick(r, skins),
      hair: pick(r, beehive ? hives : coats),
      coat: pick(r, coats),
      pants: pick(r, ["#1a1420", "#3a3040", "#26304f", "#5a2438"]),
      glasses: pick(r, ["#1a1420", "#ffc93c", "#ff5fa2", "#26d0c0"]),
      leopard: beehive && r() < 0.25,
      rings: beehive ? 5 + Math.floor(r() * 6) : 0,
      extra: beehive ? pick(r, ["bow", "flower", "scarf", "star"] as const) : undefined,
    }, 1);
    figure.group.scale.setScalar(0.92 + r() * 0.13 - (!beehive && i % 4 === 0 ? 0.26 : 0));
    return { figure, a, b, length: Math.hypot(b.x - a.x, b.z - a.z), t: r(), dir: r() < 0.5 ? 1 : -1, speed: 0.8 + r() * 0.7, side: 0 };
  });
}
