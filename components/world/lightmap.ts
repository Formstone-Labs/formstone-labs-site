import * as THREE from "three";
import { edgeOf, HALF_BLOCK, map, on34th } from "./map";
import { seeded } from "./build";
import { DUCKPINS } from "./layout";

/**
 * A city block has hundreds of lights, far more than a phone can shade one by
 * one. Their pools are painted into maps of the neighborhood instead, and the
 * shaders look the light up by where they are.
 */
const S = 2048;
const [bx0, bz0, bx1, bz1] = map.bounds.map((v) => v / 10);
const SPAN = Math.max(bx1 - bx0, bz1 - bz0) + 80;
export const AREA = { x: (bx0 + bx1) / 2 - SPAN / 2, z: (bz0 + bz1) / 2 - SPAN / 2, size: SPAN };
/** Along and across the 700 block. */
export const XMAS = { along: 152, across: 57 };

function surface(w: number, h: number, fill: string) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  return { el, c };
}
function pool(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.25, `rgba(${rgb},${a * 0.62})`);
  g.addColorStop(0.55, `rgba(${rgb},${a * 0.2})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function texture(el: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(el);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

export function paintLight() {
  const k = S / SPAN;
  const px = (x: number) => (x - AREA.x) * k;
  const pz = (z: number) => (z - AREA.z) * k;

  const town = surface(S, S, "#000");
  town.c.globalCompositeOperation = "lighter";
  for (const [x, z, a] of map.lamps) {
    const t = (a * Math.PI) / 180;
    pool(town.c, px(x / 10 + Math.sin(t) * 1.8), pz(z / 10 + Math.cos(t) * 1.8), 17 * k, "255,176,96", 0.62);
  }
  for (const [d, a] of [[0, 0.7], [4, 0.6], [8.5, 0.8]]) pool(town.c, px(DUCKPINS.x + Math.sin(DUCKPINS.heading) * d), pz(DUCKPINS.z + Math.cos(DUCKPINS.heading) * d), 7 * k, d > 6 ? "255,205,150" : "255,150,170", a);
  const shade = surface(S, S, "#fff");
  shade.c.lineJoin = "round";
  shade.c.beginPath();
  map.buildings.forEach((b, i) => {
    for (let q = 0; q < b.p.length; q += 2) shade.c[q ? "lineTo" : "moveTo"](px(b.p[q] / 10), pz(b.p[q + 1] / 10));
    shade.c.closePath();
    if (b.far) return;
    const e = b.e.indexOf("2");
    if (e < 0) return;
    const f = edgeOf(b, e);
    if (b.k) pool(town.c, px(f.x + f.nx * 3), pz(f.z + f.nz * 3), 12 * k, "255,196,130", 0.55);
    if (b.s) {
      const n = Math.max(1, Math.round(f.w / 4));
      for (let j = 0; j < n; j++) {
        const u = ((j + 0.5) / n - 0.5) * f.w;
        pool(town.c, px(f.x + f.nz * u + f.nx * 1.6), pz(f.z - f.nx * u + f.nz * 1.6), 7.5 * k, ["255,190,120", "255,170,150", "255,205,140"][i % 3], 0.5);
      }
    } else if (i % 3) pool(town.c, px(f.x + f.nx * 1.4), pz(f.z + f.nz * 1.4), 5 * k, "255,180,100", 0.26);
  });
  for (const [w, a] of [[1, 0.2], [2.4, 0.15], [4.6, 0.12], [8, 0.1], [13, 0.08]]) {
    shade.c.strokeStyle = `rgba(10,8,40,${a})`;
    shade.c.lineWidth = w * k;
    shade.c.stroke();
  }

  const W = 1024;
  const H = 384;
  const xmas = surface(W, H, "#000");
  xmas.c.globalCompositeOperation = "lighter";
  const r = seeded(34);
  const kx = W / XMAS.along;
  const hues = ["255,60,50", "255,170,60", "60,230,120", "255,80,170", "70,140,255", "255,120,40"];
  const spot = (a: number, b: number, rad: number, rgb: string, alpha: number) => pool(xmas.c, W / 2 + a * kx, H / 2 + b * kx, rad * kx, rgb, alpha);
  for (const [side, lots] of [[-1, map.lots.north], [1, map.lots.south]] as const)
    lots.forEach((id, i) => {
      const f = edgeOf(map.buildings[id], map.buildings[id].e.indexOf("2"));
      const o = on34th(0, 0);
      const a = (f.x - o.x) * 0.99873 - (f.z - o.z) * 0.0504;
      spot(a, side * 10.5, 6.5, hues[(i * 5 + (side > 0 ? 2 : 0)) % 6], 0.4);
      spot(a, side * 9.5, 5, "255,196,130", 0.5);
    });
  for (let a = -HALF_BLOCK; a <= HALF_BLOCK; a += 5) {
    spot(a, (r() - 0.5) * 8, 7, hues[Math.floor(r() * 6)], 0.2);
    spot(a, 0, 9, "255,186,130", 0.14);
  }
  return { town: texture(town.el), shade: texture(shade.el), xmas: texture(xmas.el) };
}
