import type { Neighbor } from "./neighbors";

export type RoomText = {
  /** What the button says when you stand by the thing to play with. */
  play: string;
  /** Said as you walk in. */
  welcome: { who: string; text: string };
  /** Whoever is home. */
  host: { name: string; look: Neighbor["look"]; lines: string[]; after: string[] };
  /** Things on the walls and shelves worth a closer look. */
  looks: Record<string, { label: string; who: string; text: string }>;
};

/** What people say inside each house. The furniture is in components/world/roomSets.ts. */
export const rooms: Record<string, RoomText> = {
  "avhana-health": {
    play: "See the patient",
    welcome: { who: "Avhana Health", text: "The doctor will see you now. Matter of fact, you’re the doctor." },
    host: {
      name: "Miss Loretta",
      look: { skin: "#e8b48c", hair: "#d9d4dc", coat: "#6b3fa0", pants: "#1fa39a", glasses: "#ff5fa2", rings: 7, extra: "flower" },
      lines: ["I been waitin’ since Tuesday, hon. The computer’s over there. See what I’m due for.", "Don’t read me the whole binder. Just the parts that’s about me."],
      after: ["Three things, and you told me why. My last doctor just printed the binder."],
    },
    looks: {
      binders: { label: "Look at the binders", who: "Medical guidelines", text: "Every one of these is good advice, and they keep getting revised. Nobody can hold all of it in their head during a visit. That was the problem Avhana went after." },
      paper: { label: "Read the clipping", who: "On the wall", text: "Avhana Health started in Baltimore in 2014 and was co-founded by Nathaniel Weiner. Its software sat inside the electronic record and showed doctors which guidelines applied to the patient in front of them. Amalgam Rx acquired it in 2021." },
      chart: { label: "Read the eye chart", who: "Eye chart", text: "If you can read the bottom line, you’re from here." },
    },
  },
  "indicator-health": {
    play: "Sort the pile",
    welcome: { who: "Indicator Health", text: "Watch your step. That’s everybody’s medical records on the floor. Made-up everybody, but still." },
    host: {
      name: "Miss Dot",
      look: { skin: "#c98f6a", hair: "#8a2f34", coat: "#1f3a8c", pants: "#1a1420", glasses: "#ffc93c", rings: 9, extra: "bow" },
      lines: ["I got one nurse, one afternoon, and that pile. Tell me who to call.", "Half of it’s faxes, hon. Faxes!"],
      after: ["Three names and three reasons. That I can use.", "I can see my floor!"],
    },
    looks: {
      fax: { label: "Look at the fax machine", who: "The fax machine", text: "It has been printing since March. Nobody knows how to make it stop, and one clinic across town won’t send records any other way." },
      board: { label: "Look at the board", who: "The board", text: "This is what the pile is for. A pile tells you everything. A board tells you what to do next." },
    },
  },
  "lunchbox-league": {
    play: "Pack a lunch",
    welcome: { who: "Lunchbox League", text: "Wash your hands, hon. We’re packing lunch, and in this kitchen we read the label." },
    host: {
      name: "Miss Carol",
      look: { skin: "#f0c4a4", hair: "#e58a4a", coat: "#138f86", pants: "#d8528c", glasses: "#7a3030", rings: 8, extra: "scarf" },
      lines: ["Frankie’s allergic to milk, peanuts and sesame. Milk’s the sneaky one. It goes by whey, too.", "The bus comes at ten of eight. No pressure."],
      after: ["Now the substitute knows, the coach knows, and I can sit down."],
    },
    looks: {
      fridge: { label: "Look at the fridge", who: "On the fridge", text: "Four phone numbers, a doctor’s note, a drawing of a crab and a list in three colors of ink. The idea behind the allergy passport is to get all that onto one page anybody can read." },
      phone: { label: "Look at the phone", who: "The kitchen phone", text: "The cord reaches the stove, the table and halfway down the cellar steps." },
    },
  },
  "formstone-labs": {
    play: "Teach the robot",
    welcome: { who: "Formstone Labs", text: "This is the workshop. That’s HON-410 on the bench. It hasn’t learned anything yet, so be nice." },
    host: {
      name: "HON-410",
      look: { skin: "#c9ced6", hair: "#ff5fa2", coat: "#c9ced6", pants: "#4a4050", glasses: "#1fa39a" },
      lines: ["HELLO, HON. I DO NOT KNOW ANYTHING YET. PLEASE TEACH ME.", "I WAS ONCE A TOASTER, A RADIO AND A SCREEN DOOR."],
      after: ["WHEN I AM NOT SURE, I ASK A PERSON. THIS IS MY BEST FEATURE.", "I AM VERY SMALL MODEL. BIG HAIR."],
    },
    looks: {
      stone: { label: "Knock on the wall", who: "Formstone", text: "It’s on the inside too. It’s the fake stone that covers so many Baltimore rowhouses. John Waters called it “the polyester of brick.”" },
      wall: { label: "Look at the pictures", who: "The founder’s wall", text: "Nathaniel Weiner builds healthcare software and co-founded Avhana Health, which was acquired by Amalgam Rx in 2021. The work he’s proudest of is taking messy healthcare data and building something people can act on." },
      shelf: { label: "Look at the shelf", who: "The shelf", text: "One little rowhouse for every project. There’s room for more." },
    },
  },
  vacancy: {
    play: "Fix the place up",
    welcome: { who: "The empty house", text: "It’s got good bones. New Year’s Eve is a week off, and the whole block wants to come. You’ve got ten days of work in you and no more." },
    host: {
      name: "Miss Pat",
      look: { skin: "#f0c4a4", hair: "#3a201c", coat: "#e0a021", pants: "#26408f", glasses: "#ffffff", rings: 8, extra: "star" },
      lines: ["Everybody on this block’s got an opinion about this house. The list is on the sawhorse.", "They’ll all tell you what they want. Listen for what’s stopping ’em."],
      after: ["Look at that. People in here.", "Didn’t need the hot tub, did we?"],
    },
    looks: {
      wall: { label: "Look at the wallpaper", who: "The wallpaper", text: "There are four layers. The bottom one is from 1922, and it was the best." },
    },
  },
};

export type Job = { id: string; name: string; days: number; needs?: string; note: string };
export type Guest = { id: string; name: string; asks: string; needs: string[]; /** What was really in the way. */ because: string; look: Neighbor["look"] };

/** The product call in the empty house. Ten days, and more jobs than days. */
export const BUDGET = 10;
export const jobs: Job[] = [
  { id: "wiring", name: "New wiring", days: 3, note: "Nothing plugs in until this is done." },
  { id: "rail", name: "A handrail on the steps", days: 1, note: "An afternoon and a trip to the lumber yard." },
  { id: "heat", name: "Get the radiators going", days: 3, note: "They bang, but they work." },
  { id: "jukebox", name: "A jukebox", days: 2, needs: "wiring", note: "Needs the wiring first." },
  { id: "table", name: "A long table", days: 1, note: "Two sawhorses, one door and a tablecloth." },
  { id: "chandelier", name: "A chandelier", days: 3, needs: "wiring", note: "It’s gorgeous. Needs the wiring first." },
  { id: "tub", name: "A hot tub", days: 6, needs: "wiring", note: "In the parlor. Needs the wiring first." },
];
export const guests: Guest[] = [
  { id: "loretta", name: "Miss Loretta", asks: "“You should put in an elevator, hon.”", needs: ["rail"], because: "Three steps and nothing to hold on to. She never needed an elevator.", look: { skin: "#e8b48c", hair: "#d9d4dc", coat: "#6b3fa0", pants: "#1fa39a", glasses: "#ff5fa2", rings: 7, extra: "flower" } },
  { id: "earl", name: "Earl", asks: "“Get a hot tub. I’m always freezing.”", needs: ["heat"], because: "He didn’t want a tub. He wanted to be warm.", look: { skin: "#8a5a3c", hair: "#5a2f6b", coat: "#26408f", pants: "#3a3040", glasses: "#ffc93c" } },
  { id: "peaches", name: "Miss Peaches", asks: "“It needs a chandelier. I can’t dance in the dark.”", needs: ["wiring", "jukebox"], because: "You can dance without a chandelier. You can’t dance without music.", look: { skin: "#e8b48c", hair: "#e58a4a", coat: "#6b3fa0", pants: "#d8528c", glasses: "#26d0c0", rings: 12, extra: "star" } },
  { id: "ray", name: "Little Ray", asks: "“Is there gonna be food?”", needs: ["table"], because: "No table, no food. No food, no Ray.", look: { skin: "#e8b48c", hair: "#c2313f", coat: "#2f6b46", pants: "#26408f", glasses: "#ffffff" } },
  { id: "bev", name: "Miss Bev", asks: "“I’m bringing the baby, so make it nice.”", needs: ["heat"], because: "“Nice” meant warm enough for a baby.", look: { skin: "#c98f6a", hair: "#3a201c", coat: "#1fa39a", pants: "#d8528c", glasses: "#ff5fa2", rings: 10, extra: "flower" } },
  { id: "walt", name: "Walt", asks: "“Paint it pink. And I’m bringing the crab dip, so I’ll need somewhere to put it.”", needs: ["table"], because: "The dip was the real request. Pink was a maybe.", look: { skin: "#f0c4a4", hair: "#3a3a4a", coat: "#7a3030", pants: "#4a4050", glasses: "#1a1420" } },
];
