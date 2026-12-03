import { readJson, writeJson } from "@/lib/storage";
import type { Match, MatchMap, ReplayFile, Timeline } from "@/types/match.types";

const MATCHES_KEY = "chest-counter:matches";
const TIMED_OUT_KEY = "chest-counter:timed-out";

// A saved list, or an empty one when storage is empty, blocked or holds something else.
const readList = (key: string) => {
  const saved = readJson(key);
  return Array.isArray(saved) ? (saved as unknown[]) : [];
};

const isReplayFile = (f: unknown): f is ReplayFile =>
  typeof (f as ReplayFile)?.fileName === "string" &&
  typeof (f as ReplayFile).fileSize === "number";

const COUNTS = [
  "chestCountBroken",
  "chestCountSearched",
  "teamChestCountSearched",
  "teamChestCountBroken",
] as const;

const TIMES = ["searched", "broken", "teamSearched", "teamBroken"] as const;

const isTimeline = (t: unknown): t is Timeline =>
  ((t as Timeline)?.from === "match" || (t as Timeline)?.from === "replay") &&
  Number.isFinite((t as Timeline).endSeconds) &&
  TIMES.every(
    (k) =>
      Array.isArray((t as Timeline)[k]) &&
      (t as Timeline)[k].every(Number.isFinite),
  );

const numbers = (list: unknown, groupOf: number) =>
  Array.isArray(list) && list.length % groupOf === 0 && list.every(Number.isFinite);

const isMatchMap = (m: unknown): m is MatchMap =>
  numbers((m as MatchMap)?.route, 3) &&
  numbers((m as MatchMap).chests, 4) &&
  Array.isArray((m as MatchMap).squadRoutes) &&
  (m as MatchMap).squadRoutes.every((r) => numbers(r, 3));

// The entries of a list that are matches; also checks imported files, so the counts must be real numbers.
// A broken timeline or map is dropped rather than the whole match, so the counts still add up.
export const toMatches = (list: unknown[]) =>
  list
    .filter(
      (m): m is Match =>
        isReplayFile(m) &&
        typeof (m as Match).matchId === "string" &&
        typeof (m as Match).playlist === "string" &&
        typeof (m as Match).date === "string" &&
        COUNTS.every((k) => Number.isFinite((m as Match)[k])),
    )
    .map((m): Match => ({
      ...m,
      timeline: m.timeline === undefined || isTimeline(m.timeline) ? m.timeline : undefined,
      map: m.map === undefined || isMatchMap(m.map) ? m.map : undefined,
    }));

// Whether a saved match has everything a fresh count gives it, so its replay need not be read again.
export const hasEverything = (m: Match) => !!m.timeline && !!m.map;

// Matches counted on earlier visits.
export const loadMatches = () => toMatches(readList(MATCHES_KEY));

// The saved matches plus the ones in `incoming` that are not already saved.
export const mergeMatches = (saved: Match[], incoming: Match[]) => {
  const all = [...saved];
  for (const m of incoming) {
    const dupe = all.some((s) =>
      m.matchId
        ? s.matchId === m.matchId
        : s.fileName === m.fileName && s.fileSize === m.fileSize,
    );
    if (!dupe) all.push(m);
  }
  return all;
};

export const saveMatches = (matches: Match[]) => writeJson(MATCHES_KEY, matches);

// Replays that hit the time limit, so they are not tried again on every upload.
export const loadTimedOut = () => readList(TIMED_OUT_KEY).filter(isReplayFile);

export const saveTimedOut = (files: ReplayFile[]) =>
  writeJson(TIMED_OUT_KEY, files);
