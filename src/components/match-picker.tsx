import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { Button } from "@/components/ui/button";
import { formatCount, formatDateTime, formatLength, formatMode } from "@/lib/format";
import { matchKey, teammates, yours } from "@/lib/stats";
import type { Match } from "@/types/match.types";

// All matches, or one, stepped through newest to oldest with the arrows. The chests-over-time card and the map share the pick.
export function MatchPicker({
  matches,
  picked,
  onPick,
  includeSquad,
  allLabel,
}: {
  matches: Match[]; // newest first
  picked?: string; // matchKey, or undefined for all
  onPick: (key: string | undefined) => void;
  includeSquad: boolean;
  allLabel: string; // what "all matches" shows, such as "the average"
}) {
  const index = matches.findIndex((m) => matchKey(m) === picked);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Newer match"
        disabled={index <= 0}
        onClick={() => onPick(matchKey(matches[index - 1]))}
      >
        <RiArrowLeftSLine />
      </Button>
      <select
        aria-label="Match"
        value={index >= 0 ? picked : ""}
        onChange={(e) => onPick(e.target.value || undefined)}
        className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm sm:max-w-md"
      >
        <option value="">
          All {formatCount(matches.length, "match")}: {allLabel}
        </option>
        {matches.map((m) => (
          <option key={matchKey(m)} value={matchKey(m)}>
            {formatDateTime(m.date)} · {formatMode(m.playlist)} ·{" "}
            {formatCount(yours(m) + (includeSquad ? teammates(m) : 0), "chest")}
            {m.timeline && ` in ${formatLength(Math.round(m.timeline.endSeconds))}`}
          </option>
        ))}
      </select>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Older match"
        disabled={index === matches.length - 1}
        onClick={() => onPick(matchKey(matches[index + 1]))}
      >
        <RiArrowRightSLine />
      </Button>
    </div>
  );
}
