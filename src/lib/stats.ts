import {
  formatDateTime,
  formatDay,
  formatLength,
  formatMode,
} from "@/lib/format";
import type { Match } from "@/types/match.types";

// Opened and broken are added together everywhere in the page.
export const yours = (m: Match) => m.chestCountSearched + m.chestCountBroken;
export const teammates = (m: Match) =>
  m.teamChestCountSearched + m.teamChestCountBroken;

// Every number the page shows above the match list. With includeSquad, teammates' chests count towards all of them.
// extraChests (added by hand) is in the total only: it belongs to no match, so the averages leave it out.
export function summarize(
  matches: Match[],
  includeSquad: boolean,
  extraChests = 0,
) {
  const count = (m: Match) => yours(m) + (includeSquad ? teammates(m) : 0);
  const sum = (value: (m: Match) => number) =>
    matches.reduce((total, m) => total + value(m), 0);

  const byYou = sum(yours);
  const byTeammates = sum(teammates);
  const squad = includeSquad ? byTeammates : 0;
  const fromMatches = byYou + squad;
  const minutes = sum((m) => m.durationSeconds) / 60;
  const best = matches.reduce<Match | null>(
    (top, m) => (top === null || count(m) > count(top) ? m : top),
    null,
  );
  const times = matches.map((m) => Date.parse(m.date));

  return {
    matchCount: matches.length,
    byYou, // opened + broken, split below for the "By you" tile
    opened: sum((m) => m.chestCountSearched),
    broken: sum((m) => m.chestCountBroken),
    teamOpened: sum((m) => m.teamChestCountSearched),
    teamBroken: sum((m) => m.teamChestCountBroken),
    teammates: byTeammates, // always the full count, shown on its own tile
    squad, // the part of it that is in the total: all of it, or 0
    extraChests,
    total: fromMatches + extraChests,
    perMatch: matches.length > 0 ? fromMatches / matches.length : 0,
    perMinute: minutes > 0 ? fromMatches / minutes : 0,
    best: best && { count: count(best), date: best.date },
    from: Math.min(...times),
    to: Math.max(...times),
  };
}

export type Summary = ReturnType<typeof summarize>;

// The event's shop token: each chest, opened or broken, has a 1 in 137,500 chance to drop one.
// Both facts come from the site owner, who says Epic Games confirmed the odds; neither is read from the game.
export const TOKEN_ODDS = 137_500;

// The chance that at least one of this many chests dropped a token, as a fraction from 0 to 1.
export const tokenChance = (chests: number, odds = TOKEN_ODDS) =>
  1 - (1 - 1 / odds) ** chests;

// How many chests it takes for that chance to reach 50%: about 95,300 at the default odds.
export const chestsForEvenChance = (odds: number) =>
  odds === 1 ? 1 : Math.ceil(Math.log(0.5) / Math.log(1 - 1 / odds));

export type ChartGroup = "match" | "day";

// One bar of the chart: a match, or all the matches of one day.
export interface ChartBar {
  title: string; // tooltip heading
  day: string; // x-axis label, "Nov 6"
  you: number;
  squad: number; // 0 when squad opens are not included
  note: string; // tooltip footer
}

// The chart's bars, oldest first. Days are the visitor's local days.
export function chartBars(
  matches: Match[],
  includeSquad: boolean,
  group: ChartGroup,
): ChartBar[] {
  const sorted = [...matches].sort(
    (a, b) => Date.parse(a.date) - Date.parse(b.date),
  );
  const squad = (m: Match) => (includeSquad ? teammates(m) : 0);

  if (group === "match")
    return sorted.map((m) => ({
      title: formatDateTime(m.date),
      day: formatDay(m.date),
      you: yours(m),
      squad: squad(m),
      note: `${formatMode(m.playlist)}, ${formatLength(m.durationSeconds)}`,
    }));

  const days = new Map<string, { bar: ChartBar; matches: number }>();
  for (const m of sorted) {
    const key = new Date(m.date).toDateString(); // includes the year, so the same date in two years stays apart
    const entry = days.get(key) ?? {
      bar: {
        title: new Date(m.date).toLocaleDateString(undefined, {
          dateStyle: "medium",
        }),
        day: formatDay(m.date),
        you: 0,
        squad: 0,
        note: "",
      },
      matches: 0,
    };
    entry.bar.you += yours(m);
    entry.bar.squad += squad(m);
    entry.matches++;
    entry.bar.note = `${entry.matches} ${entry.matches === 1 ? "match" : "matches"}`;
    days.set(key, entry);
  }
  return [...days.values()].map((entry) => entry.bar);
}

// Matches whose chest times can be lined up: they have a timeline counted from the match start.
// Matches saved before timelines existed, or whose replay never sent a match start, are left out.
export const timedMatches = (matches: Match[]) =>
  matches.filter((m) => m.timeline?.from === "match");

const chestTimes = (m: Match, includeSquad: boolean) => {
  const t = m.timeline!;
  return {
    you: [...t.searched, ...t.broken].sort((a, b) => a - b),
    squad: includeSquad
      ? [...t.teamSearched, ...t.teamBroken].sort((a, b) => a - b)
      : [],
  };
};

// Names one saved match, to pick it out in the charts: its replay file, which no two saved matches share.
export const matchKey = (m: Match) => `${m.fileName}:${m.fileSize}`;

// One match's chests in each minute, as whole counts (its last minute may be partial), padded to `length` minutes.
export function matchMinutes(m: Match, includeSquad: boolean, length: number) {
  const { you, squad } = chestTimes(m, includeSquad);
  const end = Math.ceil(m.timeline!.endSeconds / 60);
  const minutes = Array.from({ length: Math.max(length, end) }, (_, minute) => ({
    minute,
    you: 0,
    squad: 0,
    playing: minute < end, // false after the match ended for the recorder
  }));
  const slot = (t: number) => minutes[Math.min(minutes.length - 1, Math.floor(Math.max(0, t) / 60))];
  for (const t of you) slot(t).you++;
  for (const t of squad) slot(t).squad++;
  return minutes;
}

// One bar of the per-minute chart: minute 0 is the first minute after the match start.
export interface MinuteBar {
  minute: number;
  you: number; // average chests in this minute, per match still being played
  squad: number; // the same for teammates; 0 when they are not included
  matches: number; // how many matches were still being played at the start of this minute
}

// The average chests opened in each minute of a match. Each match only counts for the minutes it lasted,
// and its last, partial minute counts for the part it lasted, so early eliminations do not pull the later minutes down.
export function minuteBars(matches: Match[], includeSquad: boolean): MinuteBar[] {
  const timed = timedMatches(matches);
  const length = Math.ceil(
    Math.max(0, ...timed.map((m) => m.timeline!.endSeconds)) / 60,
  );
  const bars = Array.from({ length }, (_, minute) => ({
    minute,
    you: 0,
    squad: 0,
    matches: 0,
    played: 0, // minutes of play in this slot, summed over matches
  }));
  for (const m of timed) {
    const end = m.timeline!.endSeconds;
    for (const bar of bars) {
      const played = Math.min(60, end - bar.minute * 60) / 60;
      if (played <= 0) break;
      bar.played += played;
      bar.matches++;
    }
    const { you, squad } = chestTimes(m, includeSquad);
    const slot = (t: number) =>
      bars[Math.min(length - 1, Math.floor(Math.max(0, t) / 60))];
    for (const t of you) slot(t).you++;
    for (const t of squad) slot(t).squad++;
  }
  return bars.map(({ played, ...bar }) => ({
    ...bar,
    you: played > 0 ? bar.you / played : 0,
    squad: played > 0 ? bar.squad / played : 0,
  }));
}

// A match's running total of chests, as [seconds, chests] corners of a step line from the match start to the replay's end.
export interface RunningLine {
  key: string; // matchKey of its match
  title: string;
  points: [number, number][];
}

// Every match's running total, plus the average running total of the matches still being played at each moment.
// The average stops once fewer than `few` matches are left, where one long match would swing it.
export function runningTotals(
  matches: Match[],
  includeSquad: boolean,
  step = 15, // seconds between points of the average line
  few = 3,
) {
  const timed = timedMatches(matches);
  const lines: RunningLine[] = timed.map((m) => {
    const { you, squad } = chestTimes(m, includeSquad);
    const times = [...you, ...squad].sort((a, b) => a - b);
    const points: [number, number][] = [[0, 0]];
    times.forEach((t, i) =>
      points.push([Math.max(0, t), i], [Math.max(0, t), i + 1]),
    );
    points.push([m.timeline!.endSeconds, times.length]);
    return {
      key: matchKey(m),
      title: `${formatDateTime(m.date)} · ${formatMode(m.playlist)}`,
      points,
    };
  });
  const end = Math.max(0, ...timed.map((m) => m.timeline!.endSeconds));
  const average: [number, number][] = [];
  for (let t = 0; t <= end; t += step) {
    const alive = lines.filter((l) => l.points.at(-1)![0] >= t);
    if (alive.length < Math.min(few, lines.length) || alive.length === 0) break;
    const at = (l: RunningLine) => l.points.filter(([s]) => s <= t).at(-1)![1];
    average.push([t, alive.reduce((sum, l) => sum + at(l), 0) / alive.length]);
  }
  return { lines, average, endSeconds: end };
}

// Self-check, dev only: two made-up matches with known answers.
if (import.meta.env.DEV) {
  const match = (you: number, team: number, seconds: number, date: string) =>
    ({
      chestCountSearched: you,
      chestCountBroken: 0,
      teamChestCountSearched: team,
      teamChestCountBroken: 0,
      durationSeconds: seconds,
      date,
      playlist: "Playlist_Test",
    }) as Match;
  const sample = [
    match(10, 5, 600, "2026-01-01T00:00:00Z"),
    match(30, 15, 600, "2026-01-02T00:00:00Z"),
  ];
  // local noon, so the two land on the same day in every time zone
  const sameDay = [
    match(1, 2, 60, new Date(2026, 0, 5, 12).toISOString()),
    match(3, 4, 60, new Date(2026, 0, 5, 13).toISOString()),
    match(5, 6, 60, new Date(2026, 0, 6, 12).toISOString()),
  ];
  const byDay = chartBars(sameDay, true, "day");
  console.assert(
    byDay.length === 2 &&
      byDay[0].you === 4 &&
      byDay[0].squad === 6 &&
      byDay[0].note === "2 matches" &&
      chartBars(sameDay, false, "match").length === 3 &&
      chartBars(sameDay, false, "day")[0].squad === 0,
    "chartBars() self-check failed",
  );
  console.assert(
    tokenChance(0) === 0 &&
      Math.abs(tokenChance(7194) - 0.05098) < 0.0001 &&
      // as many chests as the odds gives 1 - 1/e, not 100%
      Math.abs(tokenChance(TOKEN_ODDS) - 0.6321) < 0.0001 &&
      tokenChance(5, 1) === 1 &&
      chestsForEvenChance(TOKEN_ODDS) === 95_308 &&
      chestsForEvenChance(2) === 1,
    "tokenChance() self-check failed",
  );
  const solo = summarize(sample, false);
  const withSquad = summarize(sample, true);
  console.assert(
    solo.total === 40 &&
      solo.perMatch === 20 &&
      solo.perMinute === 2 &&
      solo.best?.count === 30 &&
      withSquad.total === 60 &&
      withSquad.best?.count === 45 &&
      summarize([], false).perMatch === 0 &&
      summarize(sample, false, 100).total === 140 &&
      summarize(sample, false, 100).perMatch === 20 &&
      solo.opened + solo.broken === solo.byYou &&
      solo.teamOpened + solo.teamBroken === solo.teammates,
    "summarize() self-check failed",
  );
  // A lasts 2 minutes with chests at 0:10 and 1:10; B lasts 1.5 minutes with chests at 0:30 and 0:31 and a teammate's at 1:20.
  const timed = (end: number, mine: number[], team: number[]) =>
    ({
      ...match(mine.length, team.length, end, "2026-12-01T00:00:00Z"),
      timeline: { from: "match", endSeconds: end, searched: mine, broken: [], teamSearched: team, teamBroken: [] },
    }) as Match;
  const pair = [timed(120, [10, 70], []), timed(90, [30, 31], [80])];
  const minutes = minuteBars(pair, true);
  const running = runningTotals(pair, false, 60);
  console.assert(
    minutes.length === 2 &&
      minutes[0].you === 1.5 && // 3 chests over 2 match-minutes
      minutes[0].matches === 2 &&
      Math.abs(minutes[1].you - 1 / 1.5) < 1e-9 && // 1 chest over 1 + 0.5 match-minutes
      Math.abs(minutes[1].squad - 1 / 1.5) < 1e-9 &&
      minuteBars(pair, false)[1].squad === 0 &&
      // at 0:00 both have 0; at 1:00 A has 1 and B has 2; at 2:00 only A is still playing, so the average stops
      running.average.map(([, n]) => n).join() === "0,1.5" &&
      runningTotals(pair, false, 60, 1).average.map(([, n]) => n).join() === "0,1.5,2" &&
      minuteBars([{ ...pair[0], timeline: undefined }], true).length === 0 &&
      matchMinutes(pair[1], true, 3).map((x) => `${x.you}/${x.squad}/${x.playing}`).join() === "2/0/true,0/1/true,0/0/false",
    "minuteBars() / runningTotals() self-check failed",
  );
}
