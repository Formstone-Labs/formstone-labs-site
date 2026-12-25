import * as THREE from "three";
import { Batch } from "./build";
import { duckpinLane } from "./duckpins";
import { newBatches, paintedScreens, paintSigns, shell, trimmings, type Kit, type Surface } from "./houses";
import { BALL_DROP } from "./layout";
import { frontOf, map, type Solids } from "./map";
import { Bulbs, bulbMaterial, reflectionMaterial, windowMaterial, Windows, type Materials, type SignPainter } from "./materials";
import { avenue, barricades, Furniture, groundPlan, layGround, murals, streetSigns, wires } from "./street";
import { ballPole, dressHouses, LIT, thirtyFourthStreet } from "./thirtyFourth";

const TILE = 72;
/** Nothing shows through the fog past here. */
const FAR = 255;
/** Curbs, cars and lamp posts are too small to miss past here. */
const SMALL = 150;

type Tile = {
  x0: number;
  z0: number;
  ids: number[];
  near: number[];
  group?: THREE.Group;
  furniture?: THREE.Group;
  detail?: THREE.Group;
  close?: boolean;
};

/**
 * Hampden, in squares. The walls and lights of a square are built once, nearest
 * first; the carpentry on the houses comes and goes with whoever is walking.
 */
export class World {
  readonly group = new THREE.Group();
  private tiles: Tile[] = [];
  private queue: Tile[] = [];
  private windows = windowMaterial();
  private bulbs = bulbMaterial();
  private reflections = reflectionMaterial();
  private signs: THREE.Material;
  private furniture: Furniture;
  private plan = groundPlan(TILE);
  private screens: Kit["screens"];
  /** Called when something that throws a shadow has been added or taken away. */
  onChange = () => {};

  constructor(
    private mats: Materials,
    private painter: SignPainter,
    private solids: Solids,
    heightAt: (x: number, z: number) => number,
    private reach: number,
  ) {
    dressHouses();
    this.screens = paintedScreens(painter);
    paintSigns(painter);
    this.signs = painter.material();
    this.furniture = new Furniture(mats, solids);

    const index = new Map<string, Tile>();
    const tileAt = (x: number, z: number) => {
      const [i, j] = [Math.floor(x / TILE), Math.floor(z / TILE)];
      const k = `${i},${j}`;
      let t = index.get(k);
      if (!t) {
        t = { x0: i * TILE, z0: j * TILE, ids: [], near: [] };
        index.set(k, t);
        this.tiles.push(t);
      }
      return t;
    };
    map.buildings.forEach((b, id) => {
      if (LIT.has(id)) return;
      const f = b.e.includes("2") ? frontOf(b) : { x: b.p[0] / 10, z: b.p[1] / 10 };
      const t = tileAt(f.x, f.z);
      t.ids.push(id);
      if (!b.far && !b.k && b.e.includes("2")) t.near.push(id);
    });
    for (const list of [map.lamps, map.cars, map.trees, map.poles]) for (const p of list) tileAt(p[0] / 10, p[1] / 10);
    for (const k of this.plan.keys()) {
      const [i, j] = k.split(",").map(Number);
      tileAt((i + 0.5) * TILE, (j + 0.5) * TILE);
    }
    this.queue = [...this.tiles];

    this.group.add(wires((p) => new THREE.LineBasicMaterial(p)));

    const block = this.kit();
    thirtyFourthStreet(block);
    ballPole(block, BALL_DROP);
    this.meshes(block, this.group);

    const extra = this.kit();
    streetSigns(extra, heightAt);
    barricades(extra);
    avenue(extra, heightAt);
    murals(extra, painter);
    duckpinLane(extra);
    this.meshes(extra, this.group);
  }

  private kit(): Kit {
    return { batches: newBatches(), windows: new Windows(), bulbs: new Bulbs(), painter: this.painter, screens: this.screens, solids: this.solids };
  }
  private meshes(kit: Kit, group: THREE.Group) {
    for (const [name, batch] of Object.entries(kit.batches) as [Surface, Batch][]) {
      if (!batch.count) continue;
      const mesh = new THREE.Mesh(batch.geometry(), name === "signs" ? this.signs : this.mats[name]);
      mesh.castShadow = name !== "glow" && name !== "signs";
      mesh.receiveShadow = name !== "glow" && name !== "signs";
      group.add(mesh);
    }
    if (kit.windows.count) group.add(new THREE.Mesh(kit.windows.geometry(), this.windows));
    if (kit.bulbs.count) {
      const g = kit.bulbs.geometry();
      group.add(new THREE.Points(g, this.bulbs));
      const wet = new THREE.Points(g, this.reflections);
      // Right after the road, before anything that should cover it.
      wet.renderOrder = -10;
      group.add(wet);
    }
  }

  private distance(t: Tile, x: number, z: number) {
    return Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - TILE), Math.max(t.z0 - z, 0, z - t.z0 - TILE));
  }
  private build(t: Tile) {
    const kit = this.kit();
    for (const id of t.ids) shell(kit, id);
    t.group = new THREE.Group();
    t.furniture = new THREE.Group();
    const plan = this.plan.get(`${t.x0 / TILE},${t.z0 / TILE}`);
    if (plan) layGround(this.mats, plan, t.group, t.furniture, 77 + t.x0 * 31 + t.z0);
    this.furniture.place(t.furniture, kit.bulbs, (x, z) => x >= t.x0 && x < t.x0 + TILE && z >= t.z0 && z < t.z0 + TILE);
    this.meshes(kit, t.group);
    t.group.add(t.furniture);
    this.group.add(t.group);
  }

  /** Builds what is close straight away, or one square per call further off. */
  update(x: number, z: number, now = false) {
    let changed = false;
    if (this.queue.length) {
      this.queue.sort((a, b) => this.distance(b, x, z) - this.distance(a, x, z));
      const until = now ? 110 : 30;
      let quota = 1;
      while (this.queue.length) {
        const d = this.distance(this.queue[this.queue.length - 1], x, z);
        if (d > until && (now || quota-- <= 0)) break;
        this.build(this.queue.pop()!);
        changed = true;
      }
    }
    let quota = now ? 99 : 1;
    for (const t of this.tiles) {
      if (!t.group) continue;
      const d = this.distance(t, x, z);
      t.group.visible = d < FAR;
      t.furniture!.visible = d < SMALL;
      const close = d < 30;
      if (t.close !== close) {
        t.close = close;
        for (const o of t.furniture!.children) if (o.name) o.visible = (o.name === "near") === close;
        changed = true;
      }
      if (!t.detail && t.near.length && d < this.reach && quota > 0) {
        quota--;
        const kit = this.kit();
        for (const id of t.near) trimmings(kit, id);
        t.detail = new THREE.Group();
        this.meshes(kit, t.detail);
        t.group.add(t.detail);
        changed = true;
      } else if (t.detail && d > this.reach + 30) {
        t.group.remove(t.detail);
        t.detail.traverse((o) => (o instanceof THREE.Mesh || o instanceof THREE.Points) && o.geometry.dispose());
        t.detail = undefined;
      }
    }
    if (changed) this.onChange();
    return this.queue.length;
  }
}
