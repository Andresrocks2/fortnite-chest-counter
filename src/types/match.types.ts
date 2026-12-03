// A file from the last count that could not be counted, and why.
export interface Issue {
  fileName: string;
  message: string;
}

// Name and size together identify a replay file without parsing it.
export interface ReplayFile {
  fileName: string; // from the browser File, not the parser
  fileSize: number; // bytes, also from the File
}

export interface Match extends ReplayFile {
  matchId: string; // used to skip the same match uploaded twice
  playlist: string; // solo, duo, squad...
  durationSeconds: number;
  date: string;
  version: string;
  chestCountBroken: number; // yours, broken
  chestCountSearched: number; // yours, opened
  teamChestCountSearched: number; // teammates', for the "Include squad opens" option
  teamChestCountBroken: number; // teammates', for the "Include squad opens" option
  timeline?: Timeline; // missing on matches counted before timelines existed
  map?: MatchMap; // missing on matches counted before maps existed
}

// Where the recorder went and where the chests were (wasm/Timeline.cs Map). Flat lists to keep saved matches small:
// positions in game metres, times in seconds as in Timeline.
export interface MatchMap {
  route: number[]; // t, x, y, t, x, y, ...
  squadRoutes: number[][]; // one route like the above per teammate seen in the replay
  chests: number[]; // t, x, y, kind, ... kind: 0 opened by you, 1 broken by you, 2 opened by a teammate, 3 broken by a teammate
}

// When each chest was opened or broken, in seconds from the match start, as the bus sets off (wasm/Timeline.cs). Each list is sorted.
export interface Timeline {
  from: "match" | "replay"; // "replay": the replay has no match start, so seconds count from its first moment
  endSeconds: number; // the last moment the replay saw
  searched: number[];
  broken: number[];
  teamSearched: number[];
  teamBroken: number[];
}
