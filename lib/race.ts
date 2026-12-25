/**
 * The race the vehicles on our streets come from, and what their riders tell you.
 * The facts are from the race (kineticbaltimore.com) and the American Visionary Art Museum.
 */
export const RACE_URL = "https://www.kineticbaltimore.com/";

export type RideWords = { id: string; name: string; lines: string[] };
export const RIDES: RideWords[] = [
  {
    id: "fifi",
    name: "Fifi",
    lines: [
      "That’s Fifi, hon. The real one is a 15-foot pink poodle built by the American Visionary Art Museum, and she’s the mascot of the Kinetic Sculpture Race.",
      "You’re a barnacle now. That’s the official word for a passenger who doesn’t pedal.",
      "The race started here in 1999. Fifteen miles, all of it by foot power, and some of it in the harbor.",
    ],
  },
  {
    id: "croc",
    name: "the crocodile",
    lines: [
      "Six trikes in a row under one crocodile. This is our salute to Tick Tock the Croc, who has been racing since 2009.",
      "The jaw opens, the eyes move and the tail wags. Somebody back there is in charge of the tail.",
    ],
  },
  {
    id: "platypus",
    name: "PLATYPUS",
    lines: [
      "PLATYPUS is a pontoon boat, eight bicycles and the insides of a Suzuki Samurai. The name is short for Personal Long-range All-Terrain Yacht Proven Un-Safe.",
      "Eight people pedal. One person has a megaphone.",
    ],
  },
  {
    id: "crab",
    name: "the bottle crab",
    lines: [
      "A blue crab made of soda bottles, after one called CLAWdia. If you’re going in the harbor, you may as well float.",
      "Every sculpture has to carry a homemade sock creature, all day long. It’s in the rules.",
    ],
  },
  {
    id: "bear",
    name: "the working bear",
    lines: [
      "This one tips its hat to a bear called Working Hard, or Bearly Working. It broke an axle in 2023, got welded in a garage and still finished.",
      "There’s a prize for the best breakdown. There’s also a prize for coming in second to last.",
    ],
  },
  {
    id: "rowhouse",
    name: "the rolling rowhouse",
    lines: [
      "This one’s ours. It has never been in the race. It’s a rowhouse, it’s got Formstone, and the steps are real marble, sort of.",
      "Pedal-powered, so the heat’s included.",
    ],
  },
];
