import * as THREE from "three";
import { edgeOf, groundAt, HALF_BLOCK, map, on34th, to34th } from "./map";
import { HOLIDAY, uniforms } from "./materials";
import { along } from "./street";

type Lamp = { x: number; y: number; z: number; color: THREE.Color; reach: number; /** Metres down 34th, if it waits for the switch. */ block?: number };

/** Everything that throws real light on what is near it: street lamps, shop windows, and the lights of 34th. */
function lamps(): Lamp[] {
  const list: Lamp[] = [];
  const avenue = [...along("West 36th Street", 6)];
  for (const [x, z, a] of map.lamps) {
    const [px, pz] = [x / 10, z / 10];
    const p = to34th(px, pz);
    if (Math.abs(p.across) < 14 && Math.abs(p.along) < HALF_BLOCK) continue;
    const old = avenue.some((q) => Math.hypot(q.x - px, q.z - pz) < 8.5);
    const t = (a * Math.PI) / 180;
    const o = old ? 0.35 : 2.2;
    list.push({ x: px + Math.sin(t) * o, y: groundAt(px, pz) + (old ? 4.1 : 8.2), z: pz + Math.cos(t) * o, color: new THREE.Color("#ffb06a").multiplyScalar(old ? 9 : 27), reach: old ? 15 : 26 });
  }
  map.buildings.forEach((b) => {
    if (!b.s || !b.e.includes("2")) return;
    const f = edgeOf(b, b.e.indexOf("2"));
    const n = Math.max(1, Math.round(f.w / 6));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * f.w;
      const [x, z] = [f.x + f.nz * u + f.nx * 1.5, f.z - f.nx * u + f.nz * 1.5];
      list.push({ x, y: groundAt(x, z) + 2.5, z, color: new THREE.Color("#ffbf80").multiplyScalar(2.6), reach: 8 });
    }
  });
  for (let i = 0; i < 24; i++) {
    const a = -HALF_BLOCK + 6 + i * 4.6;
    const side = i % 2 ? 1 : -1;
    const p = on34th(a, side * 6.2);
    const color = new THREE.Color(i % 3 ? HOLIDAY[(i * 5) % 6] : "#ffcf90").lerp(new THREE.Color("#ffc68a"), 0.3);
    list.push({ x: p.x, y: groundAt(p.x, p.z) + 4.4, z: p.z, color: color.multiplyScalar(11), reach: 15, block: a + HALF_BLOCK });
  }
  return list;
}

/** Picks the lamps nearest the walker, and fades the furthest so none of them pops. */
export class Lamps {
  private all = lamps().map((l) => ({ ...l, d: 0 }));
  constructor(private count: number) {
    uniforms.uLamp.value = Array.from({ length: count }, () => new THREE.Vector4(0, -999, 0, 1));
    uniforms.uGlow.value = Array.from({ length: count }, () => new THREE.Vector3());
  }
  update(x: number, z: number, wave: number) {
    for (const l of this.all) l.d = Math.max(0, Math.hypot(l.x - x, l.z - z) - l.reach * 0.7);
    this.all.sort((a, b) => a.d - b.d);
    const edge = this.all[this.count]?.d ?? 1e3;
    for (let i = 0; i < this.count; i++) {
      const l = this.all[i];
      uniforms.uLamp.value[i].set(l.x, l.y, l.z, l.reach);
      const k = (1 - THREE.MathUtils.smoothstep(l.d, edge * 0.7, edge + 0.01)) * (l.block === undefined ? 1 : THREE.MathUtils.smoothstep(wave - l.block, 0, 6));
      uniforms.uGlow.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(k);
    }
  }
}
