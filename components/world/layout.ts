import { projects, studio, vacancy } from "@/lib/content";
import { EAST, frontOf, lotOf, on34th, type Side } from "./map";

/** Where someone stands to knock. */
export function doorstep(house: { side: Side; index: number }, back = 6) {
  const f = frontOf(lotOf(house));
  return { x: f.x + f.nx * back, z: f.z + f.nz * back, heading: Math.atan2(-f.nx, -f.nz) };
}

export const BALL_DROP = on34th(54, 0);
/** A closed-off lane beside the lot at 36th and Roland. `heading` is the way the ball rolls. */
export const DUCKPINS = { x: -365, z: -299, heading: -Math.PI / 2 };
export const BIG_FLAMINGO = "The Duchess";

export type Stop = { id: string; label: string; kind: "project" | "place"; x: number; z: number; heading: number };

export const STOPS: Stop[] = [
  ...[...projects, studio, vacancy].map((p) => ({ id: p.id, label: p.name, kind: "project" as const, ...doorstep(p.house, 9.5) })),
  { id: "avenue", label: "36th Street at Chestnut", kind: "place", x: -80, z: -284.5, heading: -EAST },
  { id: "flamingo", label: "36th Street at Roland", kind: "place", x: -346, z: -268, heading: -EAST },
  { id: "falls", label: "36th Street at Falls Road", kind: "place", x: -528, z: -258, heading: EAST },
  { id: "duckpins", label: "Duckpins", kind: "place", x: DUCKPINS.x + 3.2, z: DUCKPINS.z, heading: DUCKPINS.heading },
  { id: "ball", label: "New Year’s ball", kind: "place", ...on34th(48.5, 0.6), heading: EAST },
  { id: "church", label: "St. Luke’s Church", kind: "place", x: -62, z: -304, heading: -1.2 },
];
