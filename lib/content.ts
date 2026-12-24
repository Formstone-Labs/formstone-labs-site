export type Project = {
  id: string;
  name: string;
  status: string;
  description: string;
  /** Which side of the 700 block the house is on, and how many houses east of Chestnut Avenue. */
  house: { side: "north" | "south"; index: number };
  link?: { href: string; label: string };
};

/**
 * Every entry here becomes a decorated house on 34th Street, a pin on the map
 * and a listing in the directory. To add a project, pick a free house (0–14 on
 * the north side, 0–11 on the south). For a custom yard display, add a case in world/thirtyFourth.ts.
 */
export const projects: Project[] = [
  {
    id: "lunchbox-league",
    name: "Lunchbox League",
    status: "Building now",
    description:
      "An app helping families navigate childhood food allergies. Your child’s allergy passport for schools, caregivers, and everyday life.",
    house: { side: "north", index: 4 },
  },
  {
    id: "indicator-health",
    name: "Indicator Health",
    status: "Building now",
    description:
      "A platform for exploring and understanding healthcare data, bringing transparency to an opaque industry.",
    house: { side: "south", index: 4 },
  },
  {
    id: "avhana-health",
    name: "Avhana Health",
    status: "Acquired in 2021",
    description:
      "Healthcare software company co-founded by Nathaniel Weiner. Amalgam Rx acquired it in 2021.",
    house: { side: "north", index: 11 },
  },
];

export const studio = {
  id: "formstone-labs",
  name: "Formstone Labs",
  headline: "Useful software for healthcare and everyday life.",
  description:
    "An independent software studio building tools for healthcare data and consumer health.",
  about:
    "Formstone Labs is run by Nathaniel Weiner, a healthcare software builder and co-founder of Avhana Health, which was acquired by Amalgam Rx in 2021. It’s a home for independent projects and experiments.",
  formstone:
    "Formstone is the fake stone that covers so many Baltimore rowhouses. John Waters called it “the polyester of brick.” We named the place after it anyway.",
  founderUrl: "https://nathanielweiner.com",
  email: "nate@formstonelabs.com",
  house: { side: "north" as const, index: 8 },
};

export const vacancy = {
  id: "vacancy",
  name: "This house could be yours",
  description:
    "The lights are off because nobody has moved in yet. If you have an idea for healthcare or everyday life, come talk about it.",
  house: { side: "south" as const, index: 8 },
};
