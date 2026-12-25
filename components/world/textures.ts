import * as THREE from "three";
import { seeded } from "./build";

type Ctx = CanvasRenderingContext2D;
const grey = (v: number) => `rgb(${v | 0},${v | 0},${v | 0})`;

function canvas(size: number, h = size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = h;
  return c;
}

function finish(c: HTMLCanvasElement, srgb: boolean, aniso: number) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/** Turns a painted height map into a normal map. */
function normals(height: HTMLCanvasElement, strength: number, aniso: number) {
  const s = height.width;
  const src = height.getContext("2d")!.getImageData(0, 0, s, s).data;
  const out = canvas(s);
  const ctx = out.getContext("2d")!;
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    const up = ((y + s - 1) % s) * s;
    const dn = ((y + 1) % s) * s;
    const row = y * s;
    for (let x = 0; x < s; x++) {
      const dx = (src[(row + ((x + s - 1) % s)) * 4] - src[(row + ((x + 1) % s)) * 4]) * strength;
      const dy = (src[(dn + x) * 4] - src[(up + x) * 4]) * strength;
      const l = 1 / Math.hypot(dx, dy, 255);
      const i = (row + x) * 4;
      d[i] = (dx * l * 0.5 + 0.5) * 255;
      d[i + 1] = (dy * l * 0.5 + 0.5) * 255;
      d[i + 2] = (255 * l * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(out, false, aniso);
}

/** Paints colour and height together so they always line up. */
function pair(size: number, strength: number, aniso: number, draw: (color: Ctx, height: Ctx, s: number) => void) {
  const a = canvas(size);
  const b = canvas(size);
  draw(a.getContext("2d")!, b.getContext("2d", { willReadFrequently: true })!, size);
  return { map: finish(a, true, aniso), normalMap: normals(b, strength, aniso) };
}

function grain(c: Ctx, s: number, n: number, r: () => number, alpha: number, size = 2) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${alpha * r()})` : `rgba(255,255,255,${alpha * r()})`;
    const k = 1 + r() * size;
    c.fillRect(r() * s, r() * s, k, k);
  }
}

export function makeTextures(fine: number, size: number, aniso: number) {
  const r = seeded(36);
  // 2.4 m square: thirty courses in running bond. Greyscale, tinted per house.
  const brick = pair(fine, 2.2, aniso, (c, h, s) => {
    c.fillStyle = "#a49a90";
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(70);
    h.fillRect(0, 0, s, s);
    const rows = 32;
    const cols = 11;
    const [bw, bh, gap] = [s / cols, s / rows, s / 340];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x <= cols; x++) {
        const px = (x - (y % 2) / 2) * bw + gap;
        // Some were nearer the fire than others.
        const burnt = r() < 0.1;
        const tone = 190 + r() * 58 - (burnt ? 62 + r() * 24 : 0);
        c.fillStyle = `rgb(${tone},${tone - r() * 26 + (burnt ? 14 : 0)},${tone - r() * 30 + (burnt ? 24 : 0)})`;
        c.beginPath();
        c.roundRect(px + (r() - 0.5) * gap, y * bh + gap * (0.8 + r() * 0.5), bw - gap * 2, bh - gap * 2.1, gap * (0.6 + r()));
        c.fill();
        for (let k = 0; k < 9; k++) {
          c.fillStyle = r() < 0.6 ? `rgba(40,20,14,${0.05 + r() * 0.13})` : `rgba(255,240,225,${0.04 + r() * 0.1})`;
          c.beginPath();
          c.ellipse(px + r() * bw * 0.9, y * bh + gap + r() * bh * 0.85, bw * (0.02 + r() * 0.13), bh * (0.04 + r() * 0.13), r() * 3, 0, 7);
          c.fill();
        }
        h.fillStyle = grey(170 + r() * 45);
        h.beginPath();
        h.roundRect(px, y * bh + gap, bw - gap * 2, bh - gap * 2, gap);
        h.fill();
      }
    grain(c, s, s * 26, r, 0.14, s / 500);
    grain(h, s, s * 10, r, 0.1, s / 500);
  });
  // 3.6 m square of Formstone: big fake blocks, bevelled, in seven shades of almost.
  const formstone = pair(size, 1.7, aniso, (c, h, s) => {
    c.fillStyle = "#bdb4a4";
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(60);
    h.fillRect(0, 0, s, s);
    const tones = ["#c9ae86", "#968c82", "#b0a28b", "#a5a58c", "#c0b092", "#ada496", "#d8c5a2", "#a9927a"];
    const rows = [0.125, 0.086, 0.14, 0.1, 0.118, 0.078, 0.148, 0.094, 0.111];
    let y = 0;
    for (const f of rows) {
      const bh = f * s;
      const cuts: number[] = [];
      let x = 0;
      while (x < s) {
        const left = s - x;
        const w = left < s * 0.25 ? left : s * (0.09 + r() * 0.14);
        cuts.push(w);
        x += w;
      }
      x = 0;
      for (const w of cuts) {
        const g = s / 190;
        const box = (k: Ctx, inset: number, radius: number) => {
          k.beginPath();
          k.roundRect(x + inset, y + inset, w - inset * 2, bh - inset * 2, radius);
          k.fill();
        };
        c.fillStyle = tones[Math.floor(r() * tones.length)];
        box(c, g, s / 70);
        c.save();
        c.clip();
        for (let i = 0; i < 70; i++) {
          c.fillStyle = r() < 0.5 ? "rgba(60,45,35,.07)" : "rgba(255,250,235,.09)";
          c.beginPath();
          c.ellipse(x + r() * w, y + r() * bh, (0.01 + r() * 0.03) * s, (0.004 + r() * 0.01) * s, r() - 0.5, 0, 7);
          c.fill();
        }
        c.restore();
        for (let i = 0; i < 7; i++) {
          h.fillStyle = grey(110 + i * 14);
          box(h, g + (i * s) / 380, s / 60);
        }
        for (let i = 0; i < 14; i++) {
          h.fillStyle = r() < 0.5 ? "rgba(0,0,0,.09)" : "rgba(255,255,255,.1)";
          h.beginPath();
          h.ellipse(x + w * (0.15 + r() * 0.7), y + bh * (0.2 + r() * 0.6), w * 0.16 * r() + 4, bh * 0.12 * r() + 3, r() * 3, 0, 7);
          h.fill();
        }
        x += w;
      }
      y += bh;
    }
    grain(c, s, s * 22, r, 0.12, s / 600);
  });
  const siding = pair(size / 2, 1.6, aniso, (c, h, s) => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const y = (i * s) / n;
      const b = s / n;
      const g = c.createLinearGradient(0, y, 0, y + b);
      g.addColorStop(0, grey(225));
      g.addColorStop(0.08, grey(250));
      g.addColorStop(0.9, grey(236));
      g.addColorStop(1, grey(120));
      c.fillStyle = g;
      c.fillRect(0, y, s, b);
      const k = h.createLinearGradient(0, y, 0, y + b);
      k.addColorStop(0, grey(90));
      k.addColorStop(0.92, grey(200));
      k.addColorStop(1, grey(40));
      h.fillStyle = k;
      h.fillRect(0, y, s, b);
    }
    grain(c, s, s * 5, r, 0.06);
  });
  // 5 m of old asphalt: patches, cracks, and a lot of small stones.
  const asphalt = pair(size, 0.9, aniso, (c, h, s) => {
    c.fillStyle = grey(205);
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(128);
    h.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = r() < 0.5 ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.05)";
      c.beginPath();
      c.ellipse(r() * s, r() * s, r() * s * 0.2, r() * s * 0.1, r() * 3, 0, 7);
      c.fill();
    }
    grain(c, s, s * 60, r, 0.2, s / 420);
    grain(h, s, s * 60, r, 0.5, s / 420);
  });
  // Sidewalk: 1.5 m slabs with a broom finish.
  const walk = pair(size / 2, 1.1, aniso, (c, h, s) => {
    for (const k of [c, h]) {
      k.fillStyle = grey(k === c ? 226 : 150);
      k.fillRect(0, 0, s, s);
    }
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = grey(214 + r() * 26);
        c.fillRect((i * s) / 2, (j * s) / 2, s / 2, s / 2);
      }
    grain(c, s, s * 18, r, 0.1);
    grain(h, s, s * 18, r, 0.16);
    for (const k of [c, h]) {
      k.fillStyle = grey(k === c ? 130 : 30);
      for (const p of [0, s / 2]) {
        k.fillRect(p - 2, 0, 4, s);
        k.fillRect(0, p - 2, s, 4);
      }
    }
  });
  const snow = pair(size / 2, 1.4, aniso, (c, h, s) => {
    c.fillStyle = "#f3f6ff";
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(128);
    h.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const [x, y, q] = [r() * s, r() * s, s * (0.02 + r() * 0.09)];
      for (const [ox, oy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) {
        const g = h.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q);
        const up = i % 2;
        g.addColorStop(0, up ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.18)");
        g.addColorStop(1, up ? "rgba(255,255,255,0)" : "rgba(0,0,0,0)");
        h.fillStyle = g;
        h.fillRect(x + ox - q, y + oy - q, q * 2, q * 2);
      }
    }
    grain(c, s, s * 3, r, 0.05);
  });
  const leopard = canvas(512);
  {
    const c = leopard.getContext("2d")!;
    c.fillStyle = "#e9b366";
    c.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 10; x++) {
        const px = x * 51.2 + (y % 2) * 25 + r() * 10;
        const py = y * 51.2 + r() * 10 + 18;
        for (const ox of [0, -512]) {
          c.fillStyle = "#b8722f";
          c.beginPath();
          c.ellipse(px + ox, py, 11, 9, r() * 3, 0, 7);
          c.fill();
          c.strokeStyle = "#2c170e";
          c.lineCap = "round";
          c.lineWidth = 7;
          const a = r() * 6;
          for (const [f, t] of [[0, 1.7], [2.3, 3.7], [4.3, 5.6]]) {
            c.beginPath();
            c.ellipse(px + ox, py, 16, 14, 0, a + f, a + t);
            c.stroke();
          }
        }
      }
    grain(c, 512, 9000, r, 0.12, 1.5);
  }
  // Fine strands for the beehives, and a wool weave for coats.
  const hair = pair(256, 1.4, aniso, (c, h, s) => {
    c.fillStyle = grey(235);
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(128);
    h.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) {
      const y = r() * s;
      const v = r();
      c.fillStyle = v < 0.5 ? `rgba(60,30,0,${r() * 0.2})` : `rgba(255,255,255,${r() * 0.35})`;
      c.fillRect(0, y, s, 1 + r() * 1.5);
      h.fillStyle = v < 0.5 ? "rgba(0,0,0,.3)" : "rgba(255,255,255,.3)";
      h.fillRect(0, y, s, 1 + r());
    }
  });
  const stucco = pair(size, 1.1, aniso, (c, h, s) => {
    c.fillStyle = grey(232);
    c.fillRect(0, 0, s, s);
    h.fillStyle = grey(128);
    h.fillRect(0, 0, s, s);
    grain(h, s, s * 30, r, 0.35, s / 340);
    grain(c, s, s * 8, r, 0.08, s / 300);
  });
  return { brick, formstone, siding, stucco, asphalt, walk, snow, hair, leopard: finish(leopard, true, aniso) };
}
