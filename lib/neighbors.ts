/** Shops on the Avenue. Invented, so nobody's real storefront goes out of date here. */
export const SHOPS: { name: string; color: string; line: string }[] = [
  { name: "Hair Today, Hon", color: "#d8528c", line: "Wash, set and tease, $12. Ceiling fans removed for your safety." },
  { name: "The Crab Pot", color: "#c2313f", line: "Steamed by the dozen. The newspaper on the table is also the menu." },
  { name: "Falls Road Records", color: "#26408f", line: "Four crates marked “Doo-wop” and one marked “Other.”" },
  { name: "Second Husband Vintage", color: "#5a2f6b", line: "Gently used. No returns." },
  { name: "Stoop & Sons Hardware", color: "#2f6b46", line: "Marble step scrubbing kits are by the register, next to the pumice." },
  { name: "Snowball Stand", color: "#1fa39a", line: "Closed until May. Egg custard with marshmallow, if you’re planning ahead." },
  { name: "Cat’s Eye Optical", color: "#d8528c", line: "Every frame in the window comes to a point." },
  { name: "Leopard Print Shop", color: "#e0a021", line: "They do business cards too. In leopard print." },
  { name: "Oriole Park Sports Bar", color: "#d8682a", line: "Everyone inside yells one letter of the national anthem." },
  { name: "Pit Beef Pete’s", color: "#7a3030", line: "Rare, on a kaiser, with tiger sauce. That is the whole menu." },
  { name: "Painted Screens by Dee", color: "#1b6b66", line: "You can see out. Nobody can see in. There’s a swan on it." },
  { name: "Fudge Top Cookies", color: "#5a3a2a", line: "The cookie is mainly there to hold the fudge." },
  { name: "Bawlmer Books", color: "#26408f", line: "Poe is in local history, mystery, and the staff’s nightmares." },
  { name: "The Rat Czar", color: "#3a3a4a", line: "Pest control. By appointment, or just leave the alley gate open." },
  { name: "Lamps, Mostly", color: "#e0a021", line: "One leg lamp in the window. It’s a loaner." },
  { name: "Velvet Painting Gallery", color: "#5a2f6b", line: "Elvis, a panther, and Elvis with a panther." },
  { name: "Dahn the Ocean Travel", color: "#1fa39a", line: "One destination. Leaves Friday, sits on the Bay Bridge till Saturday." },
  { name: "Coffee & a Smoke", color: "#5a3a2a", line: "Just coffee now. The sign was already paid for." },
  { name: "Lake Trout Carryout", color: "#26408f", line: "It isn’t trout. It isn’t from a lake. It’s delicious." },
  { name: "Tinsel Town", color: "#c2313f", line: "Year-round Christmas. The staff would like a word with someone." },
  { name: "Wigs by Wanda", color: "#d8528c", line: "Heights up to 24 inches. Hard hats in back." },
  { name: "Jones Falls Bait", color: "#2f6b46", line: "Mostly shopping carts biting this week." },
  { name: "Formal Wear & Tires", color: "#3a3a4a", line: "Prom special: two tuxes, four radials." },
  { name: "Avenue Five & Dime", color: "#7a3030", line: "Nothing costs five or a dime. It’s a nice store, though." },
];

export type Neighbor = {
  name: string;
  x: number;
  z: number;
  heading: number;
  look: { skin: string; hair: string; coat: string; pants: string; glasses: string; leopard?: boolean; rings?: number };
  lines: string[];
};

export const NEIGHBORS: Neighbor[] = [
  {
    name: "Miss Dolores",
    x: -44, z: -5, heading: -0.9,
    look: { skin: "#f0c4a4", hair: "#e9b949", coat: "#d8528c", pants: "#1a1420", glasses: "#1fa39a", rings: 8 },
    lines: [
      "Merry Christmas, hon! My flamingos got loose. Twelve of ’em, all over Hampden. Find one and I’ll tease your hair up a little higher.",
      "The houses with the big lit-up names, them’s the Formstone Labs projects. Go on up and knock.",
      "Some of ’em went up the Avenue. I seen one by the water tower, too.",
    ],
  },
  {
    name: "Earl",
    x: -25, z: 5.2, heading: 2.9,
    look: { skin: "#8a5a3c", hair: "#5a2f6b", coat: "#26408f", pants: "#3a3040", glasses: "#ffc93c" },
    lines: [
      "The electric company sends us a fruit basket every January.",
      "Them hubcap trees started with a fella named Jim Pollock, lived right on this block. We keep one up for him.",
    ],
  },
  {
    name: "Miss Bev",
    x: 16, z: -5.2, heading: 0.3,
    look: { skin: "#c98f6a", hair: "#2a1a1a", coat: "#1fa39a", pants: "#d8528c", glasses: "#ff5fa2", rings: 10 },
    lines: [
      "That indicator house has a bar graph made outta Christmas trees. I don’t know what it indicates, but it’s up.",
      "Is that Formstone real? Hon, no Formstone is real. That’s what makes it Formstone.",
    ],
  },
  {
    name: "Little Ray",
    x: 46, z: 3.6, heading: -2.2,
    look: { skin: "#e8b48c", hair: "#c2313f", coat: "#2f6b46", pants: "#26408f", glasses: "#ffffff" },
    lines: ["You gonna drop that ball or what? It don’t have to be New Year’s. Nobody checks."],
  },
  {
    name: "Miss Yvonne",
    x: -72, z: -95.4, heading: 0.5,
    look: { skin: "#7a4a32", hair: "#7a3030", coat: "#ffffff", pants: "#1a1420", glasses: "#ffc93c", leopard: true, rings: 11 },
    lines: [
      "This here’s the Avenue. It’s really 36th Street, but don’t say that out loud.",
      "Duckpins is up on the right. Little balls, skinny pins, no excuses.",
    ],
  },
  {
    name: "Walt",
    x: -146, z: -126, heading: 0.4,
    look: { skin: "#f0c4a4", hair: "#3a3a4a", coat: "#7a3030", pants: "#4a4050", glasses: "#1a1420" },
    lines: ["That tower held the neighborhood’s water. Now it mostly holds pigeons. Pretty, though."],
  },
  {
    name: "Miss Trudy",
    x: -231, z: -94.5, heading: -0.7,
    look: { skin: "#e8b48c", hair: "#d8682a", coat: "#5a2f6b", pants: "#1fa39a", glasses: "#ff5fa2", rings: 9 },
    lines: ["That’s Falls Road, and dahn there’s the Jones Falls. Wave at the train, hon. Somebody always waves back."],
  },
];
