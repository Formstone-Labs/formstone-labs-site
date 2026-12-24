import * as THREE from "three";
import { SHOPS } from "@/lib/neighbors";
import { at, facing, pick, seeded } from "./build";
import { AVENUE_Z, BOUNDS, CORNER, CROSS, DUCKPINS, HOUSE_D, HOUSE_W, STREETS, TOWER, type Box, type Circle } from "./layout";
import { HOLIDAY } from "./materials";
import { houseHeight, randomStyle, rowhouse, type Kit } from "./rowhouse";
import { flamingoGeometry } from "./figures";
import { tree } from "./thirtyFourth";

const I = new THREE.Matrix4();
export const SHOP_W = 8;
export type ShopSpot = { x: number; z: number; line: string; name: string };

export function city(kit: Kit) {
  const r = seeded(2121);
  const boxes: Box[] = [];
  const circles: Circle[] = [];
  const shops: ShopSpot[] = [];

  ground(kit);
  lamps(kit, circles);

  // Rows of houses and shops, block by block.
  for (const street of STREETS) {
    for (const s of [-1, 1] as const) {
      const out = s < 0 ? "s" : "n";
      const z = street.z + s * street.front;
      for (let b = 0; b < 3; b++) {
        const x0 = CROSS[b].x + CORNER;
        const x1 = CROSS[b + 1].x - CORNER;
        const lit = street.z === 0 && b === 2;
        const porch = lit && s < 0 ? 2.8 : 0.9;
        const row = (a: number, c: number) =>
          boxes.push(s < 0 ? { x0: a, x1: c, z0: z - HOUSE_D, z1: z + porch } : { x0: a, x1: c, z0: z - porch, z1: z + HOUSE_D });

        if (street.z === AVENUE_Z && b < 2) {
          const n = (x1 - x0) / SHOP_W;
          let from = x0;
          for (let i = 0; i < n; i++) {
            const x = x0 + SHOP_W * (i + 0.5);
            if (s < 0 && Math.abs(x - DUCKPINS.x) < SHOP_W / 2 + 0.1) {
              row(from, x - SHOP_W / 2);
              from = x + SHOP_W / 2;
              duckpinLot(kit, x, z);
              boxes.push({ x0: x - 4, x1: x + 4, z0: z - HOUSE_D - 0.6, z1: z - HOUSE_D });
              continue;
            }
            const m = facing(x, 0, z, out);
            const next = SHOPS[shops.length];
            // Two in three are shops; the rest are still somebody's house.
            if (next && (i + (s > 0 ? 1 : 0) + b) % 3 !== 2) {
              shop(kit, m, next, r);
              shops.push({ x, z: z - s * 3.2, line: next.line, name: next.name });
            } else rowhouse(kit, m, randomStyle(r, SHOP_W, { floors: 3 }), r);
          }
          row(from, x1);
        } else {
          row(x0, x1);
          if (lit) continue;
          for (let x = x0 + HOUSE_W / 2; x < x1; x += HOUSE_W) {
            const m = facing(x, 0, z, out);
            const style = randomStyle(r, HOUSE_W);
            rowhouse(kit, m, style, r);
            if (r() < 0.28) {
              const h = houseHeight(style.floors) - 0.1;
              kit.bulbs.line(m, [[-2.8, h, 0.45], [2.8, h, 0.45]], pick(r, [HOLIDAY, ["#ffd98a"], ["#3aa0ff"], ["#ff3b4e", "#31e07a"]]), { gap: 0.5 });
            }
          }
        }
      }
    }
  }

  // Keswick Road's far side, and the backs of the next street south.
  for (let z = -140; z < 22; z += HOUSE_W) rowhouse(kit, facing(72, 0, z + 3, "w"), randomStyle(r, HOUSE_W), r);
  for (let x = -227; x < 66; x += HOUSE_W) rowhouse(kit, facing(x, 0, 37, "s"), randomStyle(r, HOUSE_W), r);

  murals(kit);
  waterTower(kit, circles);
  bigFlamingo(kit);
  valley(kit, r);
  cars(kit, r, circles);
  streetSigns(kit);

  // A tree for the Avenue.
  tree(kit, at(I, -140, 0, AVENUE_Z - 6.2), 4, HOLIDAY, -100);
  circles.push({ x: -140, z: AVENUE_Z - 6.2, r: 1.1 });
  return { boxes, circles, shops };
}

function flat(kit: Kit, x0: number, x1: number, z0: number, z1: number, y: number, color: string) {
  kit.batches.ground.quad(I, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color, [x0 / 4, z0 / 4, x1 / 4, z1 / 4]);
}

function ground(kit: Kit) {
  const [ROAD, WALK, SNOW] = ["#565a72", "#a9a6b4", "#d5def5"];
  flat(kit, -330, 130, -230, 90, -0.04, SNOW);
  const left = CROSS[0].x;
  const right = CROSS[3].x;
  for (const { z } of STREETS) flat(kit, left - 6.5, right + 6.5, z - 6.5, z + 6.5, 0, WALK);
  for (const { x } of CROSS) flat(kit, x - 6.5, x + 6.5, BOUNDS.minZ - 6, BOUNDS.maxZ + 6, 0.01, WALK);
  for (const { z } of STREETS) flat(kit, left, right, z - 4, z + 4, 0.03, ROAD);
  for (const { x } of CROSS) flat(kit, x - 4, x + 4, BOUNDS.minZ - 6, BOUNDS.maxZ + 6, 0.05, ROAD);
  // Alleys.
  for (const z of [-23.5, -67.5, -112.5]) flat(kit, left + CORNER, right - CORNER, z - 1.8, z + 1.8, 0.02, "#6d7088");
  // Centre lines and crosswalks, except on 34th, which belongs to people tonight.
  for (const { z } of STREETS.slice(1))
    for (let x = left + 10; x < right - 10; x += 5) flat(kit, x, x + 2, z - 0.08, z + 0.08, 0.06, "#e8c860");
  for (const { x } of CROSS)
    for (const { z } of STREETS)
      for (const s of [-1, 1])
        for (let k = -3; k <= 3; k++) flat(kit, x + s * 5.6 - 0.9, x + s * 5.6 + 0.9, z + k - 0.25, z + k + 0.25, 0.07, "#e9ecf6");
}

function lamps(kit: Kit, circles: Circle[]) {
  const { plain, glow } = kit.batches;
  for (const { z } of STREETS)
    for (let cell = -11; cell <= 1; cell++) {
      const x = (cell + 0.5) * 24 + 10;
      const lz = z + (cell % 2 === 0 ? 5.6 : -5.6);
      const m = at(I, x, 0, lz);
      plain.box(m, [-0.15, 0, -0.15], [0.15, 0.5, 0.15], "#24483f");
      plain.shape(new THREE.CylinderGeometry(0.055, 0.075, 4.7, 8), at(m, 0, 2.6, 0), "#24483f");
      glow.shape(new THREE.SphereGeometry(0.24, 12, 8), at(m, 0, 5.15, 0), "#ffe6b0");
      kit.bulbs.add(m, 0, 5.15, 0, "#ffb765", 2.6, -100);
      // Wreath with a red bow.
      plain.shape(new THREE.TorusGeometry(0.3, 0.09, 8, 16), at(m, 0, 3.9, 0.1), "#1f6a40");
      plain.shape(new THREE.SphereGeometry(0.09, 8, 6), at(m, 0, 3.62, 0.2), "#e02c3e");
      circles.push({ x, z: lz, r: 0.2 });
    }
}

function shop(kit: Kit, m: THREE.Matrix4, info: (typeof SHOPS)[number], r: () => number) {
  const { plain, glow } = kit.batches;
  const half = SHOP_W / 2;
  const floors = r() < 0.5 ? 3 : 2;
  const surface = pick(r, ["brick", "brick", "formstone", "siding"] as const);
  const h = 4 + (floors - 1) * 3.2;
  const tint = surface === "brick" ? pick(r, ["#9c4a3c", "#8a3d34", "#7d4a44"]) : surface === "siding" ? pick(r, ["#8fb0b8", "#d8c58e", "#b9a0b8"]) : "#ffffff";
  kit.batches[surface].box(m, [-half, 0, -HOUSE_D], [half, h, 0], tint, surface === "formstone" ? 4 : 2.4);
  plain.box(m, [-half, h - 0.5, 0], [half, h, 0.4], "#f4ede1");
  plain.box(m, [-half, h, -HOUSE_D], [half, h + 0.12, 0.44], "#dfe8ff");
  // Storefront.
  plain.box(m, [-half + 0.2, 0, 0], [half - 0.2, 3.9, 0.14], info.color);
  for (const [a, b] of [[-half + 0.5, -0.75], [0.75, half - 0.5]]) {
    glow.quad(m, [a, 0.6, 0.16], [b, 0.6, 0.16], [b, 2.7, 0.16], [a, 2.7, 0.16], pick(r, ["#f2b45a", "#f5c078", "#eda552"]));
    // Something on display.
    for (let i = 0; i < 4; i++) {
      const x = a + 0.35 + i * 0.62;
      const hh = 0.3 + r() * 0.8;
      if (x < b - 0.2) plain.box(m, [x - 0.16, 0.6, 0.17], [x + 0.16, 0.6 + hh, 0.24], pick(r, ["#7a3030", "#1fa39a", "#d8528c", "#26408f", "#2f6b46"]));
    }
    kit.bulbs.line(m, [[a, 2.72, 0.25], [b, 2.72, 0.25]], pick(r, [HOLIDAY, ["#ffd98a"], ["#ff5fa2"]]), { gap: 0.32, size: 0.26 });
  }
  plain.box(m, [-0.6, 0.05, 0.1], [0.6, 2.7, 0.2], "#2b1a2a");
  glow.box(m, [-0.42, 0.8, 0.2], [0.42, 2.5, 0.22], "#eda552");
  const uv = kit.painter.sign(info.name, { bg: info.color, w: 400, h: 62 });
  kit.signs.quad(m, [-half + 0.4, 2.85, 0.18], [half - 0.4, 2.85, 0.18], [half - 0.4, 3.85, 0.18], [-half + 0.4, 3.85, 0.18], "#ffffff", uv);
  for (let f = 1; f < floors; f++)
    for (const x of [-2.4, 0, 2.4]) {
      const y = 4 + (f - 1) * 3.2 + 0.6;
      plain.box(m, [x - 0.65, y - 0.1, 0], [x + 0.65, y + 1.9, 0.08], "#f4ede1");
      glow.quad(m, [x - 0.52, y, 0.09], [x + 0.52, y, 0.09], [x + 0.52, y + 1.75, 0.09], [x - 0.52, y + 1.75, 0.09], r() < 0.5 ? "#f0a848" : "#1c2547");
    }
  const back = at(m, 0, 0, -HOUSE_D, 1, Math.PI);
  plain.box(back, [-0.6, 0, 0], [0.6, 2.2, 0.08], info.color);
}

function duckpinLot(kit: Kit, x: number, z: number) {
  const { plain, glow } = kit.batches;
  const m = at(I, x, 0, z);
  // Back wall with the sign, side rails, and a lane that runs away from the street.
  kit.batches.brick.box(m, [-4, 0, -HOUSE_D - 0.5], [4, 6.2, -HOUSE_D], "#8a3d34", 2.4);
  const uv = kit.painter.sign("Duckpins", { bg: "#26408f", fg: "#ffe2a8", w: 440, h: 130 });
  const y = 3.6;
  const o = -HOUSE_D + 0.05;
  kit.signs.quad(m, [-3, y, o], [3, y, o], [3, y + 1.8, o], [-3, y + 1.8, o], "#ffffff", uv);
  kit.bulbs.line(m, [[-3.1, y - 0.1, o], [3.1, y - 0.1, o], [3.1, y + 1.9, o], [-3.1, y + 1.9, o], [-3.1, y - 0.1, o]], ["#ffd98a", "#ff5fa2"], { gap: 0.32 });
  plain.box(m, [-4, 0, -HOUSE_D], [4, 0.06, 3.3], "#5a4a58");
  plain.box(m, [-1.25, 0.06, -HOUSE_D + 0.2], [1.25, 0.1, 3.3], "#d9a35c");
  for (const s of [-1, 1]) {
    plain.box(m, [s * 1.45 - 0.18, 0.06, -HOUSE_D + 0.2], [s * 1.45 + 0.18, 0.28, 2.6], "#7a3030");
    glow.box(m, [s * 1.45 - 0.05, 0.28, -HOUSE_D + 0.2], [s * 1.45 + 0.05, 0.33, 2.6], "#ff7fb4");
  }
}

function murals(kit: Kit) {
  const wall = (m: THREE.Matrix4, uv: [number, number, number, number], w: number, y: number, h: number) =>
    kit.signs.quad(m, [-w / 2, y, 0.04], [w / 2, y, 0.04], [w / 2, y + h, 0.04], [-w / 2, y + h, 0.04], "#c9c4d6", uv);
  const { painter } = kit;
  const welcome = painter.paint(620, 360, (c, w, h) => {
    c.fillStyle = "#1fa39a";
    c.fillRect(0, 0, w, h);
    c.translate(w / 2, h * 0.95);
    for (let i = 0; i < 24; i++) {
      c.fillStyle = i % 2 ? "#23b3a8" : "#1b948c";
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 700, (i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2);
      c.fill();
    }
    c.setTransform(1, 0, 0, 1, c.getTransform().e - w / 2, c.getTransform().f - h * 0.95);
    c.textAlign = "center";
    c.fillStyle = "#fff6e4";
    c.font = `400 78px ${painter.script}`;
    c.fillText("Welcome to", w / 2, 100);
    c.font = `400 140px ${painter.script}`;
    c.fillStyle = "#ffe28a";
    c.fillText("Hampden,", w / 2, 220, w - 40);
    c.fillStyle = "#ffb3d2";
    c.fillText("hon", w / 2, 328);
  });
  wall(facing(-54, 0, -16.5, "w"), welcome, 8, 2, 4.6);
  wall(facing(-54, 0, -73.5, "w"), welcome, 7.6, 1.5, 4.4);
  const bohemian = painter.paint(620, 360, (c, w, h) => {
    c.fillStyle = "#ff8fc0";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#7a3030";
    c.textAlign = "center";
    c.font = `700 64px ${painter.sans}`;
    c.fillText("The higher the hair,", w / 2, 130, w - 50);
    c.fillText("the closer to heaven", w / 2, 210, w - 50);
    c.font = `400 60px ${painter.script}`;
    c.fillStyle = "#fff6e4";
    c.fillText("Hampden proverb", w / 2, 306);
  });
  wall(facing(-142, 0, -73.5, "w"), bohemian, 7.6, 1.5, 4.4);
  wall(facing(-158, 0, -106.5, "e"), welcome, 7.6, 1.5, 4.4);
}

function waterTower(kit: Kit, circles: Circle[]) {
  const { plain, glow } = kit.batches;
  const m = at(I, TOWER.x, 0, TOWER.z);
  const cyl = (r0: number, r1: number, y0: number, y1: number, color: string, batch = plain) =>
    batch.shape(new THREE.CylinderGeometry(r0, r1, y1 - y0, 16), at(m, 0, (y0 + y1) / 2, 0), color);
  cyl(4.6, 5, 0, 3, "#b9a98e");
  cyl(4, 4.4, 3, 20, "#cdbb98");
  cyl(4.7, 4.3, 20, 21, "#f4ede1");
  cyl(3.5, 3.5, 21, 25, "#ffc46b", glow);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    plain.shape(new THREE.CylinderGeometry(0.28, 0.28, 4, 8), at(m, Math.cos(a) * 4, 23, Math.sin(a) * 4), "#f4ede1");
  }
  cyl(4.8, 4.6, 25, 25.8, "#f4ede1");
  plain.shape(new THREE.ConeGeometry(5.3, 5.5, 16), at(m, 0, 28.5, 0), "#a8443a");
  for (let i = 0; i < 200; i++) {
    const t = i / 200;
    const a = t * Math.PI * 14;
    const rr = 4.5 - t * 0.3;
    kit.bulbs.add(m, Math.cos(a) * rr, 3 + t * 17, Math.sin(a) * rr, HOLIDAY[i % 6], 0.6, -100);
  }
  kit.bulbs.add(m, 0, 31.8, 0, "#ffe9a0", 5, -100);
  circles.push({ x: TOWER.x, z: TOWER.z, r: 5.5 });
}

function bigFlamingo(kit: Kit) {
  // Climbing the front of a building on the Avenue, two storeys tall.
  kit.batches.plain.shape(flamingoGeometry(), at(I, -178, 3.6, AVENUE_Z + 8.6, [6.2, 6.2, 3.4]), "#ff5fa2");
  const m = facing(-178, 0, AVENUE_Z + 10, "n");
  kit.bulbs.line(m, [[-3.8, 4.1, 0.6], [3.8, 4.1, 0.6]], "#ff5fa2", { gap: 0.25, size: 0.4 });
}

function valley(kit: Kit, r: () => number) {
  const { plain } = kit.batches;
  const fir = (x: number, z: number, h: number) => {
    const m = at(I, x, -0.5, z);
    for (let i = 0; i < 3; i++)
      plain.shape(new THREE.ConeGeometry(h * (0.3 - i * 0.07), h * 0.45, 8), at(m, 0, h * (0.3 + i * 0.24), 0), pick(r, ["#1f4a3f", "#24564a", "#2a5f58"]));
  };
  for (let z = -200; z < 60; z += 5) {
    fir(-268 - r() * 8, z + r() * 3, 8 + r() * 6);
    fir(-282 - r() * 14, z + r() * 3, 11 + r() * 8);
  }
  for (const { x } of CROSS) {
    for (let k = -2; k <= 2; k++) {
      fir(x + k * 3.2, 33 + r() * 6, 7 + r() * 5);
      if (x !== TOWER.x) fir(x + k * 3.2, -156 - r() * 6, 7 + r() * 5);
    }
  }
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) fir(TOWER.x + s * (9 + k * 3), -160 - r() * 8, 8 + r() * 5);
  // Guard rail, and the light rail track in the valley.
  for (let z = -146; z < 26; z += 4) plain.box(I, [-247.1, 0, z - 0.08], [-246.9, 0.8, z + 0.08], "#8b90a8");
  plain.box(I, [-247.05, 0.6, -146], [-246.85, 0.85, 26], "#b4bccd");
  plain.box(I, [-260, 0, -230], [-255, 0.2, 90], "#4a4a5c");
  for (const x of [-258.7, -256.3]) plain.box(I, [x - 0.06, 0.2, -230], [x + 0.06, 0.32, 90], "#aab2c8");
}

function cars(kit: Kit, r: () => number, circles: Circle[]) {
  const { plain, glow } = kit.batches;
  const paint = ["#c2313f", "#1fa39a", "#e8dfd0", "#26408f", "#e0a021", "#5a2f6b", "#8fb0b8"];
  for (const { z } of STREETS.slice(1))
    for (let b = 0; b < 3; b++)
      for (let x = CROSS[b].x + 12; x < CROSS[b + 1].x - 12; x += 6.5)
        for (const s of [-1, 1]) {
          if (r() > 0.34 || (z === AVENUE_Z && (Math.abs(x - DUCKPINS.x) < 9 || Math.abs(x + 170) < 12))) continue;
          const m = at(I, x, 0.05, z + s * 3);
          const c = pick(r, paint);
          plain.box(m, [-2.1, 0.3, -0.85], [2.1, 0.88, 0.85], c);
          plain.box(m, [-1.2, 0.88, -0.75], [1.1, 1.42, 0.75], "#232a48");
          plain.box(m, [-1.15, 1.42, -0.75], [1.05, 1.54, 0.75], "#e6edff");
          for (const wx of [-1.3, 1.3])
            for (const wz of [-0.8, 0.8])
              plain.shape(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 12).rotateX(Math.PI / 2), at(m, wx, 0.33, wz), "#17141f");
          for (const wz of [-0.6, 0.6]) glow.box(m, [-2.14, 0.6, wz - 0.12], [-2.1, 0.74, wz + 0.12], "#a02030");
          if (r() < 0.25) {
            // A tree on the roof.
            plain.shape(new THREE.ConeGeometry(0.5, 2.6, 8).rotateZ(Math.PI / 2), at(m, 0, 1.95, 0), "#1f5a3d");
          }
          for (const dx of [-1.2, 0, 1.2]) circles.push({ x: x + dx, z: z + s * 3, r: 0.95 });
        }
}

function streetSigns(kit: Kit) {
  const uv = new Map(
    [...STREETS, ...CROSS].map(({ name }) => [name as string, kit.painter.sign(name, { bg: "#1f5a3d", w: 220, h: 48, script: false })]),
  );
  for (const e of STREETS)
    for (const n of CROSS) {
      const m = at(I, n.x + (n.x > 0 ? -5.4 : 5.4), 0, e.z + 5.2);
      kit.batches.plain.shape(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 6), at(m, 0, 1.35, 0), "#8b90a8");
      const blade = (frame: THREE.Matrix4, name: string, y: number) => {
        kit.batches.plain.box(frame, [-0.85, y, -0.02], [0.85, y + 0.36, 0.02], "#1f5a3d");
        for (const f of [frame, at(frame, 0, 0, 0, 1, Math.PI)])
          kit.signs.quad(f, [-0.83, y + 0.01, 0.03], [0.83, y + 0.01, 0.03], [0.83, y + 0.35, 0.03], [-0.83, y + 0.35, 0.03], "#ffffff", uv.get(name)!);
      };
      blade(m, e.name, 2.7);
      blade(at(m, 0, 0, 0, 1, Math.PI / 2), n.name, 3.08);
    }
}
