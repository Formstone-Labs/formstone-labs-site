export type Neighbor = {
  name: string;
  /** Metres from the middle of the 700 block of W 34th Street: east, then south. */
  x: number;
  z: number;
  heading: number;
  look: {
    skin: string;
    hair: string;
    coat: string;
    pants: string;
    glasses: string;
    leopard?: boolean;
    rings?: number;
    extra?: "bow" | "flower" | "scarf" | "star";
  };
  lines: string[];
};

export const NEIGHBORS: Neighbor[] = [
  {
    name: "Miss Dolores",
    x: -42, z: -1.8, heading: -0.9,
    look: { skin: "#f0c4a4", hair: "#e9b949", coat: "#d8528c", pants: "#1a1420", glasses: "#1fa39a", rings: 8, extra: "bow" },
    lines: [
      "Merry Christmas, hon! My flamingos got loose. Twelve of ’em, all over Hampden. Find one and I’ll tease your hair up a little higher.",
      "The houses with the big lit-up names, them’s the Formstone Labs projects. Go on up and knock.",
      "Most of ’em went up the Avenue. That’s 36th Street. Turn around, make a right on Chestnut, two blocks.",
    ],
  },
  {
    name: "Earl",
    x: -22, z: 5.6, heading: 2.9,
    look: { skin: "#8a5a3c", hair: "#5a2f6b", coat: "#26408f", pants: "#3a3040", glasses: "#ffc93c" },
    lines: [
      "The electric company sends us a fruit basket every January.",
      "Them hubcap trees started with a fella named Jim Pollock, lived right on this block. We keep one up for him.",
    ],
  },
  {
    name: "Miss Bev",
    x: 10.5, z: -5.6, heading: 0.3,
    look: { skin: "#c98f6a", hair: "#3a201c", coat: "#1fa39a", pants: "#d8528c", glasses: "#ff5fa2", rings: 10, extra: "flower" },
    lines: [
      "That indicator house has a bar graph made outta Christmas trees. I don’t know what it indicates, but it’s up.",
      "Is that Formstone real? Hon, no Formstone is real. That’s what makes it Formstone.",
    ],
  },
  {
    name: "Little Ray",
    x: 46, z: 2.4, heading: -2.2,
    look: { skin: "#e8b48c", hair: "#c2313f", coat: "#2f6b46", pants: "#26408f", glasses: "#ffffff" },
    lines: ["You gonna drop that ball or what? It don’t have to be New Year’s. Nobody checks."],
  },
  {
    name: "Miss Yvonne",
    x: -82, z: -277, heading: 1.2,
    look: { skin: "#7a4a32", hair: "#8a2f34", coat: "#ffffff", pants: "#1a1420", glasses: "#ffc93c", leopard: true, rings: 11, extra: "scarf" },
    lines: [
      "This here’s the Avenue. It’s really 36th Street, but don’t say that out loud.",
      "Walk it all the way dahn to Falls Road. Duckpins is halfway, up by Roland. Little balls, skinny pins, no excuses.",
    ],
  },
  {
    name: "Miss Peaches",
    x: -214, z: -270.5, heading: 0.4,
    look: { skin: "#e8b48c", hair: "#e58a4a", coat: "#6b3fa0", pants: "#d8528c", glasses: "#26d0c0", rings: 12, extra: "star" },
    lines: [
      "Two cans of spray and a prayer, hon. It don’t move in the wind. I don’t either.",
      "Every June the whole Avenue’s full of beehives. The rest of the year it’s just me keepin’ it up.",
    ],
  },
  {
    name: "Walt",
    x: -343, z: -274, heading: 1.2,
    look: { skin: "#f0c4a4", hair: "#3a3a4a", coat: "#7a3030", pants: "#4a4050", glasses: "#1a1420" },
    lines: [
      "You see that bird? For years there was a big pink one hangin’ off that corner. I put it back. In my head, anyways.",
      "Duckpins is right up Roland, on the left. The lane runs a little crooked. So do I.",
    ],
  },
  {
    name: "Miss Trudy",
    x: -538, z: -252, heading: 1.3,
    look: { skin: "#e8b48c", hair: "#d8682a", coat: "#5a2f6b", pants: "#1fa39a", glasses: "#ff5fa2", rings: 9, extra: "flower" },
    lines: [
      "That’s Falls Road. Past that it’s the Jones Falls, and the expressway, and other people’s neighborhoods.",
      "You walked the whole Avenue! In them shoes?",
    ],
  },
];
