import { RiTimeLine } from "@remixicon/react";
import { useState } from "react";
import { Choice } from "@/components/matches-card";
import { MatchPicker } from "@/components/match-picker";
import { niceCeil } from "@/components/matches-chart";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCount, formatLength, formatNumber } from "@/lib/format";
import {
  matchKey,
  matchMinutes,
  minuteBars,
  runningTotals,
  timedMatches,
  type MinuteBar,
} from "@/lib/stats";
import type { Moment } from "@/lib/map";
import { cn } from "@/lib/utils";
import type { Match } from "@/types/match.types";

type View = "minute" | "running";

// Fewer matches than this still being played in a minute: the average there is faded, since one match decides it.
const FEW = 3;

// When in a match the chests were opened, lined up from the match start: per minute, or as a running total.
// Shows the average of every match, or one match against that average.
export function TimelineCard({
  matches,
  includeSquad,
  picked,
  onPick,
  moment,
  onMoment,
}: {
  matches: Match[];
  includeSquad: boolean;
  picked?: string; // matchKey, or undefined for all matches; shared with the map
  onPick: (key: string | undefined) => void;
  moment?: Moment; // what the chart or the map is pointing at, shown on both
  onMoment: (moment: Moment | undefined) => void;
}) {
  const [view, setView] = useState<View>("minute");
  // newest first, like the table
  const timed = timedMatches(matches).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const match = timed.find((m) => matchKey(m) === picked); // undefined also when the picked match was cleared
  const missing = matches.length - timed.length;
  const who = includeSquad ? "you and your teammates" : "you";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl font-black tracking-wide uppercase">
          <RiTimeLine className="size-6" />
          Chests over time
        </CardTitle>
        <CardDescription>
          {timed.length === 0
            ? "When in a match you open your chests, from the moment the match starts."
            : match
              ? view === "minute"
                ? `Chests ${who} opened in each minute of this match. The white marks are your average for that minute.`
                : `Chests ${who} had opened so far in this match (white), against your average (yellow).`
              : view === "minute"
                ? `Chests ${who} opened in each minute of a match, on average. Each match only counts for the minutes it lasted.`
                : `Chests ${who} had opened so far at each point of a match. Thin lines are single matches, the bold line their average. Click a line to see that match.`}
        </CardDescription>
        {timed.length > 0 && (
          <CardAction>
            <Choice
              options={{ minute: "Per minute", running: "Running total" }}
              value={view}
              onChange={setView}
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {timed.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No matches with chest times yet.</p>
        ) : (
          <>
            <MatchPicker
              matches={timed}
              picked={match && picked}
              onPick={onPick}
              includeSquad={includeSquad}
              allLabel="the average"
            />
            {view === "minute" ? (
              <MinuteChart
                bars={minuteBars(matches, includeSquad)}
                match={match}
                includeSquad={includeSquad}
                moment={moment}
                onMoment={onMoment}
              />
            ) : (
              <RunningChart
                {...runningTotals(matches, includeSquad)}
                picked={match && picked}
                onPick={onPick}
                moment={moment}
                onMoment={onMoment}
              />
            )}
          </>
        )}
      </CardContent>
      {missing > 0 && (
        <CardFooter className="text-sm text-muted-foreground">
          {formatCount(missing, "match")} {missing === 1 ? "is" : "are"} not shown: counted before chest times were
          saved, or the replay never recorded the match start. Choose your replay folder and count again to add the
          ones whose replays you still have.
        </CardFooter>
      )}
    </Card>
  );
}

// The y axis of both charts: 0, half and top, like the chests-per-match chart.
function YAxis({ top }: { top: number }) {
  return (
    <div className="relative mb-5 w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
      {[0, 0.5, 1].map((at) => (
        <span key={at} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${at * 100}%` }}>
          {formatNumber(top * at)}
        </span>
      ))}
    </div>
  );
}

function Gridlines() {
  return (
    <>
      {[0, 0.5, 1].map((at) => (
        <div key={at} className="absolute inset-x-0 border-t border-foreground/10" style={{ bottom: `${at * 100}%` }} />
      ))}
    </>
  );
}

// A minute label every 2 minutes, or every 5 in a long match, so they never crowd.
const labelEvery = (minutes: number) => (minutes > 24 ? 5 : 2);

function Tooltip({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-3 py-2 text-xs whitespace-nowrap shadow-lg"
      style={{ left: Math.min(Math.max(x, 120), window.innerWidth - 120), top: y - 8 }}
    >
      {children}
    </div>
  );
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-2.5", className)} /> {label}
    </span>
  );
}

function TipRow({ swatch, value, label }: { swatch: string; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn("h-0.5 w-3", swatch)} />
      <strong className="text-sm tabular-nums">{formatNumber(value)}</strong>
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}

// One column per minute of a match, teammates stacked on top when included.
// With a match picked, the columns are that match and a white mark shows the average for the minute.
function MinuteChart({
  bars,
  match: picked,
  includeSquad,
  moment,
  onMoment,
}: {
  bars: MinuteBar[];
  match?: Match;
  includeSquad: boolean;
  moment?: Moment;
  onMoment: (moment: Moment | undefined) => void;
}) {
  const [tip, setTip] = useState<{ index: number; x: number; y: number }>();
  // padded to the average's length, so every column has both
  const match = picked && matchMinutes(picked, includeSquad, bars.length);
  const columns = Math.max(bars.length, match?.length ?? 0);
  const total = (i: number) => {
    const shown = match ? match[i] : bars[i];
    return shown ? shown.you + shown.squad : 0;
  };
  const average = (i: number) => (bars[i] ? bars[i].you + bars[i].squad : 0);
  const top = niceCeil(
    Math.max(1, ...Array.from({ length: columns }, (_, i) => Math.ceil(Math.max(total(i), average(i))))),
  );
  const every = labelEvery(columns);
  const at = tip?.index;
  // the minute the map points at, outlined so it can be found
  const pointed = moment?.source === "map" ? Math.floor(Math.max(0, moment.from) / 60) : undefined;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
        <Swatch className="bg-chart-1" label={match ? "You, this match" : "You"} />
        {includeSquad && <Swatch className="bg-chart-2" label="Teammates" />}
        {match && <Swatch className="h-0.5 bg-foreground" label="Your average" />}
      </div>
      <div className="flex gap-2">
        <YAxis top={top} />
        <div
          role="img"
          aria-label={`Chests in each of ${columns} minutes of a match${match ? ", for one match against the average" : ", on average"}.`}
          className="relative flex h-60 min-w-0 flex-1"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5">
            <Gridlines />
          </div>
          {Array.from({ length: columns }, (_, i) => {
            const shown = match ? match[i] : bars[i];
            const faded = match ? !match[i].playing : (bars[i]?.matches ?? 0) < FEW;
            return (
              <div
                key={i}
                onPointerEnter={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  setTip({ index: i, x: box.left + box.width / 2, y: box.top });
                  onMoment({ from: i * 60, to: (i + 1) * 60, source: "chart" });
                }}
                onPointerLeave={() => {
                  setTip(undefined);
                  onMoment(undefined);
                }}
                className={cn(
                  "relative flex h-full min-w-1.5 flex-1 flex-col items-center justify-end px-px pb-5",
                  at === i && "bg-foreground/5",
                  pointed === i && "bg-foreground/10 outline outline-foreground/40",
                )}
              >
                <div
                  className={cn(
                    "flex w-full max-w-8 flex-col gap-0.5",
                    faded && "opacity-40",
                    (at === i || pointed === i) && "brightness-125",
                  )}
                  style={{ height: `${(total(i) / top) * 100}%` }}
                >
                  {shown && shown.squad > 0 && (
                    <div className="min-h-0 basis-0 bg-chart-2 first:rounded-t-xs" style={{ flexGrow: shown.squad }} />
                  )}
                  {shown && shown.you > 0 && (
                    <div className="min-h-0 basis-0 bg-chart-1 first:rounded-t-xs" style={{ flexGrow: shown.you }} />
                  )}
                </div>
                {match && bars[i] && (
                  // the plot area above the minute labels, so the mark lines up with the bars and gridlines
                  <div className="pointer-events-none absolute inset-x-1 top-0 bottom-5">
                    <div
                      className={cn("absolute inset-x-0 h-0.5 bg-foreground", bars[i].matches < FEW && "opacity-40")}
                      style={{ bottom: `${(average(i) / top) * 100}%` }}
                    />
                  </div>
                )}
                {i % every === 0 && (
                  <span className="absolute bottom-0 left-0 text-xs leading-5 whitespace-nowrap text-muted-foreground tabular-nums">
                    {i}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-1 text-right text-xs text-muted-foreground">Minutes since the match started</p>

      {tip && at !== undefined && (
        <Tooltip x={tip.x} y={tip.y}>
          <div className="mb-1 text-muted-foreground">
            Minute {at + 1} ({formatLength(at * 60)} to {formatLength((at + 1) * 60)})
          </div>
          {match ? (
            <>
              <TipRow swatch="bg-chart-1" value={match[at].you} label="by you in this match" />
              {includeSquad && <TipRow swatch="bg-chart-2" value={match[at].squad} label="by teammates" />}
              <TipRow swatch="bg-foreground" value={average(at)} label="your average" />
              {!match[at].playing && <div className="mt-1 text-muted-foreground">This match was over by now</div>}
            </>
          ) : (
            bars[at] && (
              <>
                <TipRow swatch="bg-chart-1" value={bars[at].you} label="by you, on average" />
                {includeSquad && <TipRow swatch="bg-chart-2" value={bars[at].squad} label="by teammates" />}
                <div className="mt-1 text-muted-foreground">
                  {formatCount(bars[at].matches, "match")} still going
                  {bars[at].matches < FEW && ", too few to go by"}
                </div>
              </>
            )
          )}
        </Tooltip>
      )}
    </div>
  );
}

// Every match's running total as a thin step line, and their average as a bold one. A picked match is drawn in white on top.
function RunningChart({
  lines,
  average,
  endSeconds,
  picked,
  onPick,
  moment,
  onMoment,
}: ReturnType<typeof runningTotals> & {
  picked?: string;
  onPick: (key: string) => void;
  moment?: Moment;
  onMoment: (moment: Moment | undefined) => void;
}) {
  const [tip, setTip] = useState<{ index: number; x: number; y: number }>();
  const top = niceCeil(Math.max(1, ...lines.map((l) => l.points.at(-1)![1])));
  const x = (t: number) => (t / endSeconds) * 1000;
  const y = (n: number) => 1000 - (n / top) * 1000;
  // the plot is drawn in a 1000 x 1000 box and stretched to fit; strokes keep their width
  const toPath = (points: [number, number][]) =>
    points.map(([t, n], i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(n).toFixed(1)}`).join("");
  const minutes = Math.floor(endSeconds / 60);
  const every = labelEvery(minutes);
  const step = average[1]?.[0] ?? 15;
  const active = tip && average[tip.index];
  const going = active && lines.filter((l) => l.points.at(-1)![0] >= active[0]).length;
  const pickedLine = lines.find((l) => l.key === picked);
  const valueAt = (line: (typeof lines)[number], t: number) => line.points.filter(([s]) => s <= t).at(-1)![1];

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
        <Swatch className="h-0.5 bg-chart-1" label="Average" />
        {pickedLine ? <Swatch className="h-0.5 bg-foreground" label="This match" /> : <Swatch className="h-px bg-chart-1/40" label="Each match" />}
      </div>
      <div className="flex gap-2">
        <YAxis top={top} />
        <div className="relative h-60 min-w-0 flex-1 pb-5">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5">
            <Gridlines />
          </div>
          <svg
            role="img"
            aria-label={`Running total of chests across ${lines.length} matches; the average reaches ${formatNumber(average.at(-1)?.[1] ?? 0)}.`}
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="relative h-full w-full overflow-visible"
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const t = ((e.clientX - box.left) / box.width) * endSeconds;
              const index = Math.max(0, Math.min(average.length - 1, Math.round(t / step)));
              const [at, n] = average[index];
              setTip({ index, x: box.left + (at / endSeconds) * box.width, y: box.top + (1 - n / top) * box.height });
              onMoment({ from: at, to: at, source: "chart" });
            }}
            onPointerLeave={() => {
              setTip(undefined);
              onMoment(undefined);
            }}
          >
            {lines.map((line) => (
              <g key={line.key} className="cursor-pointer" onClick={() => onPick(line.key)}>
                <title>{line.title}</title>
                {/* a wide invisible stroke, so a thin line is easy to click */}
                <path d={toPath(line.points)} fill="none" stroke="transparent" strokeWidth={10} vectorEffect="non-scaling-stroke" />
                <path
                  d={toPath(line.points)}
                  fill="none"
                  stroke="var(--chart-1)"
                  strokeOpacity={pickedLine ? 0.12 : 0.25}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
            <path
              d={toPath(average)}
              fill="none"
              stroke="var(--chart-1)"
              strokeWidth={3}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="pointer-events-none"
            />
            {pickedLine && (
              <path
                d={toPath(pickedLine.points)}
                fill="none"
                stroke="var(--foreground)"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
                className="pointer-events-none"
              />
            )}
            {/* the moment the map points at */}
            {!active && moment?.source === "map" && (
              <line
                x1={x(moment.from)}
                x2={x(moment.from)}
                y1={0}
                y2={1000}
                stroke="currentColor"
                strokeOpacity={0.6}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
                className="pointer-events-none"
              />
            )}
            {active && (
              <line
                x1={x(active[0])}
                x2={x(active[0])}
                y1={0}
                y2={1000}
                stroke="currentColor"
                strokeOpacity={0.3}
                vectorEffect="non-scaling-stroke"
                className="pointer-events-none"
              />
            )}
          </svg>
          {Array.from({ length: Math.floor(minutes / every) + 1 }, (_, i) => i * every).map((minute) => (
            <span
              key={minute}
              className="absolute bottom-0 -translate-x-1/2 text-xs leading-5 text-muted-foreground tabular-nums"
              style={{ left: `${((minute * 60) / endSeconds) * 100}%` }}
            >
              {minute}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-1 text-right text-xs text-muted-foreground">Minutes since the match started</p>

      {active && (
        <Tooltip x={tip.x} y={tip.y}>
          <div className="mb-1 text-muted-foreground">{formatLength(active[0])} into the match</div>
          {pickedLine && pickedLine.points.at(-1)![0] >= active[0] && (
            <TipRow swatch="bg-foreground" value={valueAt(pickedLine, active[0])} label="chests so far in this match" />
          )}
          <TipRow swatch="bg-chart-1" value={active[1]} label="chests so far, on average" />
          <div className="mt-1 text-muted-foreground">across {formatCount(going ?? 0, "match")} still going</div>
        </Tooltip>
      )}
    </div>
  );
}
