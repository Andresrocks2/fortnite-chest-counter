import type { MatchMap } from "@/types/match.types";

// The island, without place names, from the fan-run fortnite-api.com (images/map.png, 2048 x 2048). It follows the live season,
// so when the island changes the numbers below must be measured again.
export const MAP_IMAGE = "https://fortnite-api.com/images/map.png";

// Where the image sits in game metres, measured on 2026-12-03 by lining up the place names printed on images/map_en.png with
// the place positions fortnite-api.com/v1/map lists: the image is a square MAP_SPAN metres wide centred on MAP_CENTER,
// with game x running left to right and game y top to bottom.
export const MAP_SPAN = 3094;
export const MAP_CENTER = { x: 73.8, y: 15.7 };

// The part of the image that is land, for the whole-island view.
export const ISLAND = { x: -780, y: -780, size: 2000 };

// A stretch of match time that the chart or the map points at, for the other one to show. Seconds since the match start;
// from === to for a single moment, such as one chest or a point on the running total.
export interface Moment {
  from: number;
  to: number;
  source: "chart" | "map";
}

// The stretch a moment covers on the map: a single moment shows the half minute either side of it.
export const momentStretch = (m: Moment): [number, number] => (m.to > m.from ? [m.from, m.to] : [m.from - 30, m.from + 30]);

export interface RoutePoint {
  t: number; // seconds since the match start
  x: number;
  y: number;
}

export type ChestKind = 0 | 1 | 2 | 3; // opened by you, broken by you, opened by a teammate, broken by a teammate

export interface ChestSpot extends RoutePoint {
  kind: ChestKind;
}

export const CHEST_KIND_LABEL: Record<ChestKind, string> = {
  0: "opened by you",
  1: "broken by you",
  2: "opened by a teammate",
  3: "broken by a teammate",
};

export const isTeammates = (kind: ChestKind) => kind >= 2;

// Faster than anyone moves, even gliding: two points this far apart are a teleport, a reboot or a gap in the replay, not travel.
const TELEPORT_SPEED = 80; // m/s

// A saved flat route, back into points, split into pieces wherever it leaps so no straight line is drawn across the island.
// Points before the match start are left out: that is where the recorder waited for the bus (matches counted before the reader skipped them).
export function routePieces(flat: number[]): RoutePoint[][] {
  const pieces: RoutePoint[][] = [];
  let last: RoutePoint | undefined;
  for (let i = 0; i + 2 < flat.length; i += 3) {
    const p = { t: flat[i], x: flat[i + 1], y: flat[i + 2] };
    if (p.t < 0) continue;
    const leap = last && Math.hypot(p.x - last.x, p.y - last.y) > TELEPORT_SPEED * Math.max(p.t - last.t, 0.1);
    if (!last || leap) pieces.push([]);
    pieces.at(-1)!.push(p);
    last = p;
  }
  return pieces;
}

export const chestSpots = (map: MatchMap, includeSquad: boolean): ChestSpot[] =>
  Array.from({ length: map.chests.length / 4 }, (_, i) => ({
    t: map.chests[4 * i],
    x: map.chests[4 * i + 1],
    y: map.chests[4 * i + 2],
    kind: map.chests[4 * i + 3] as ChestKind,
  })).filter((c) => includeSquad || !isTeammates(c.kind));

// A square view around some points, with room around them and never closer in than `least` metres across.
export function squareAround(points: { x: number; y: number }[], pad = 80, least = 350) {
  if (points.length === 0) return ISLAND;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(least, maxX - minX + 2 * pad, maxY - minY + 2 * pad);
  return { x: (minX + maxX - size) / 2, y: (minY + maxY - size) / 2, size };
}
