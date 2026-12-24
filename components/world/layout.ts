import { projects, studio, vacancy } from "@/lib/content";

/**
 * A walkable, compressed Hampden. Street names and their order are real;
 * distances are not. Units are metres: +x is east, +z is south, y is up.
 */
export const STREETS = [
  { name: "W 34th St", z: 0, front: 12 },
  { name: "W 35th St", z: -45, front: 10 },
  { name: "W 36th St", z: -90, front: 10 },
  { name: "W 37th St", z: -135, front: 10 },
] as const;
export const AVENUE_Z = STREETS[2].z;

export const CROSS = [
  { name: "Falls Rd", x: -238 },
  { name: "Roland Ave", x: -150 },
  { name: "Chestnut Ave", x: -62 },
  { name: "Keswick Rd", x: 62 },
] as const;

export const HOUSE_W = 6;
export const HOUSE_D = 9;
/** Rows stop this far short of a cross street's centre line. */
export const CORNER = 8;
export const BOUNDS = { minX: -246, maxX: 69, minZ: -143, maxZ: 23 };

export type Box = { x0: number; x1: number; z0: number; z1: number };
export type Circle = { x: number; z: number; r: number };
export type Side = "north" | "south";

/** Centre x of a house on the lit 700 block of 34th Street. */
export const houseX = (index: number) => -54 + HOUSE_W * (index + 0.5);

export function doorstep(house: { side: Side; index: number }) {
  const s = house.side === "north" ? -1 : 1;
  return { x: houseX(house.index), z: s * 6, heading: s < 0 ? Math.PI : 0 };
}

export const DUCKPINS = { x: -106, z: AVENUE_Z - 7.2 };
export const BALL_DROP = { x: 56, z: 0 };
export const TOWER = { x: -150, z: -157 };

export type Stop = {
  id: string;
  label: string;
  kind: "project" | "place";
  x: number;
  z: number;
  heading: number;
};

/** Everywhere the map can take you. */
export const STOPS: Stop[] = [
  ...[...projects, studio, vacancy].map((p) => ({
    id: p.id,
    label: p.name,
    kind: "project" as const,
    ...doorstep(p.house),
  })),
  { id: "ball", label: "New Year’s ball", kind: "place", x: 49, z: 0, heading: Math.PI / 2 },
  { id: "avenue", label: "The Avenue", kind: "place", x: -66, z: AVENUE_Z, heading: -Math.PI / 2 },
  { id: "duckpins", label: "Duckpins", kind: "place", x: DUCKPINS.x, z: AVENUE_Z - 4, heading: Math.PI },
  { id: "flamingo", label: "The big flamingo", kind: "place", x: -171, z: AVENUE_Z - 5, heading: -0.45 },
  { id: "tower", label: "Water tower", kind: "place", x: TOWER.x, z: -122, heading: Math.PI },
];

/** Where the pink flamingos are hiding. */
export const FLAMINGOS: [number, number][] = [
  [-41, 7.6],
  [22, -7.8],
  [65, 14],
  [30, -23.5],
  [-20, -51.5],
  [-66, -23],
  [-35, -112.5],
  [40, -96],
  [-120, -51],
  [-155, -112],
  [-200, -38.6],
  [-243, -90],
];
