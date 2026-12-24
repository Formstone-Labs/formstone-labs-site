"use client";
import { Doctor } from "./Doctor";
import { FixUp } from "./FixUp";
import { Lunch } from "./Lunch";
import type { GameProps } from "./parts";
import { Pile } from "./Pile";
import { Robot } from "./Robot";

/** What there is to play with in each house, by project id. */
export const games: Record<string, { title: string; Game: React.ComponentType<GameProps> }> = {
  "avhana-health": { title: "Doctor’s orders", Game: Doctor },
  "indicator-health": { title: "The pile", Game: Pile },
  "lunchbox-league": { title: "Read the label", Game: Lunch },
  "formstone-labs": { title: "HON-410", Game: Robot },
  vacancy: { title: "Fix her up", Game: FixUp },
};
