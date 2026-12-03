import { RiMap2Line } from "@remixicon/react";
import { useState } from "react";
import { MatchPicker } from "@/components/match-picker";
import { Choice } from "@/components/matches-card";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCount, formatLength } from "@/lib/format";
import {
  CHEST_KIND_LABEL,
  chestSpots,
  ISLAND,
  isTeammates,
  MAP_CENTER,
  MAP_IMAGE,
  MAP_SPAN,
  momentStretch,
  routePieces,
  squareAround,
  type ChestSpot,
  type Moment,
  type RoutePoint,
} from "@/lib/map";
import { matchKey } from "@/lib/stats";
import type { Match } from "@/types/match.types";

type Zoom = "route" | "island";

// The island with where you went and where your chests were: one match's route, or every match's chests at once.
export function MapCard({
  matches,
  includeSquad,
  picked,
  onPick,
  moment,
  onMoment,
}: {
  matches: Match[];
  includeSquad: boolean;
  picked?: string; // matchKey, shared with the chests-over-time card
  onPick: (key: string | undefined) => void;
  moment?: Moment; // what the chart or the map is pointing at, shown on both
  onMoment: (moment: Moment | undefined) => void;
}) {
  const [zoom, setZoom] = useState<Zoom>("route");
  const mapped = matches.filter((m) => m.map).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const match = mapped.find((m) => matchKey(m) === picked);
  const missing = matches.length - mapped.length;

  const route = match ? routePieces(match.map!.route) : [];
  const squad = match && includeSquad ? match.map!.squadRoutes.flatMap(routePieces) : [];
  const chests = match ? chestSpots(match.map!, includeSquad) : mapped.flatMap((m) => chestSpots(m.map!, includeSquad));
  const view = match && zoom === "route" ? squareAround([...route.flat(), ...chests]) : ISLAND;
  const stretch = moment && momentStretch(moment);
  const inWindow = stretch ? chests.filter((c) => c.t >= stretch[0] && c.t <= stretch[1]).length : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl font-black tracking-wide uppercase">
          <RiMap2Line className="size-6" />
          Route map
        </CardTitle>
        <CardDescription>
          {mapped.length === 0
            ? "Where you went in a match and where you found your chests."
            : match
              ? `Your route through this match, from your jump to the end, getting brighter as the match goes on. Each dot is a chest; hover one for when.`
              : `Every chest ${includeSquad ? "you and your teammates" : "you"} opened or broke in ${formatCount(mapped.length, "match")}. Pick a match to see its route.`}
        </CardDescription>
        {match && (
          <CardAction>
            <Choice options={{ route: "Route", island: "Whole island" }} value={zoom} onChange={setZoom} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {mapped.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No matches with a map yet.</p>
        ) : (
          <>
            <MatchPicker
              matches={mapped}
              picked={match && picked}
              onPick={onPick}
              includeSquad={includeSquad}
              allLabel="every chest"
            />
            <IslandMap
              view={view}
              route={route}
              squad={squad}
              chests={chests}
              many={!match}
              stretch={stretch}
              onMoment={onMoment}
            />
            {/* what the highlight shows, or how to get one */}
            <p className="mt-2 h-5 text-sm text-muted-foreground tabular-nums">
              {stretch
                ? `${at(stretch[0])} to ${at(stretch[1])}: ${formatCount(inWindow, "chest")}${match ? "; the yellow dot is where you were" : ` across ${formatCount(mapped.length, "match")}`}`
                : "Hover the chests-over-time chart to see that moment here, or hover the map to find it on the chart."}
            </p>
            <Legend includeSquad={includeSquad} withRoute={!!match} />
          </>
        )}
      </CardContent>
      <CardFooter className="flex-col items-start gap-1 text-sm text-muted-foreground">
        {missing > 0 && (
          <span>
            {formatCount(missing, "match")} {missing === 1 ? "has" : "have"} no map: counted before maps were saved.
            Choose your replay folder and count again to add the ones whose replays you still have.
          </span>
        )}
        <span className="text-xs">
          Map image from fortnite-api.com. Chests the replay gives no spot for are placed where their opener stood.
        </span>
      </CardFooter>
    </Card>
  );
}

// Seconds into the match, as m:ss.
const at = (t: number) => formatLength(Math.max(0, Math.round(t)));

// Splits a piece of route by minute of the match, so each minute can be drawn brighter than the one before.
function byMinute(piece: RoutePoint[]) {
  const minutes: { minute: number; points: RoutePoint[] }[] = [];
  for (const p of piece) {
    const minute = Math.floor(p.t / 60);
    if (minutes.at(-1)?.minute !== minute)
      // each minute starts at the last point of the one before, so the line has no gaps
      minutes.push({ minute, points: minutes.length ? [minutes.at(-1)!.points.at(-1)!] : [] });
    minutes.at(-1)!.points.push(p);
  }
  return minutes;
}

const toPoints = (route: RoutePoint[]) => route.map((p) => `${p.x},${p.y}`).join(" ");

// The map, drawn in game metres: the image is placed where it belongs, and the view is a square of the island.
function IslandMap({
  view,
  route,
  squad,
  chests,
  many,
  stretch,
  onMoment,
}: {
  view: { x: number; y: number; size: number };
  route: RoutePoint[][]; // pieces, split where the recorder teleported
  squad: RoutePoint[][];
  chests: ChestSpot[];
  many: boolean; // every match's chests: smaller, see-through dots
  stretch?: [number, number]; // match seconds to highlight
  onMoment: (moment: Moment | undefined) => void;
}) {
  const minutes = route.flatMap(byMinute);
  const lastMinute = Math.max(1, ...minutes.map((m) => m.minute));
  const dot = view.size / (many ? 260 : 150);
  const start = route[0]?.[0];
  const end = route.at(-1)?.at(-1);
  const lit = (t: number) => !!stretch && t >= stretch[0] && t <= stretch[1];
  // the route inside the highlighted stretch, and where the recorder was at its end
  const litRoute = stretch ? route.map((piece) => piece.filter((p) => lit(p.t))).filter((piece) => piece.length > 1) : [];
  const here = stretch && route.flat().filter((p) => p.t <= stretch[1]).at(-1);
  const leave = () => onMoment(undefined);
  return (
    <svg
      role="img"
      aria-label={
        many
          ? `Map of ${chests.length} chests across your matches.`
          : `Map of one match: your route and ${chests.length} chests.`
      }
      viewBox={`${view.x} ${view.y} ${view.size} ${view.size}`}
      // a square no taller than most of the screen, centred when that makes it narrower than the card
      className="mx-auto aspect-square w-full max-w-[75vh] rounded-md bg-[#1f6fb5]"
    >
      <image
        href={MAP_IMAGE}
        x={MAP_CENTER.x - MAP_SPAN / 2}
        y={MAP_CENTER.y - MAP_SPAN / 2}
        width={MAP_SPAN}
        height={MAP_SPAN}
        preserveAspectRatio="none"
      />
      {/* darkens the map a little, so the route and chests stand out */}
      <rect x={view.x} y={view.y} width={view.size} height={view.size} fill="black" opacity={0.25} />
      {squad.map((r, i) => (
        <polyline
          key={i}
          points={toPoints(r)}
          fill="none"
          stroke="var(--chart-2)"
          strokeOpacity={0.7}
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {minutes.map(({ minute, points }, i) => (
        <g
          key={i}
          onPointerEnter={() => onMoment({ from: minute * 60, to: (minute + 1) * 60, source: "map" })}
          onPointerLeave={leave}
        >
          {/* a wide invisible stroke, so the route is easy to hover */}
          <polyline points={toPoints(points)} fill="none" stroke="transparent" strokeWidth={12} vectorEffect="non-scaling-stroke" />
          <polyline
            points={toPoints(points)}
            fill="none"
            stroke="white"
            strokeOpacity={(stretch ? 0.4 : 1) * (0.35 + (0.65 * minute) / lastMinute)}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          >
            <title>Minute {minute + 1}</title>
          </polyline>
        </g>
      ))}
      {litRoute.map((piece, i) => (
        <polyline
          key={i}
          points={toPoints(piece)}
          fill="none"
          stroke="var(--chart-1)"
          strokeWidth={4}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          className="pointer-events-none"
        />
      ))}
      {chests.map((c, i) => (
        <circle
          key={i}
          cx={c.x}
          cy={c.y}
          r={lit(c.t) ? dot * 1.6 : dot}
          fill={isTeammates(c.kind) ? "var(--chart-2)" : "var(--chart-1)"}
          fillOpacity={stretch && !lit(c.t) ? 0.2 : many ? 0.55 : 1}
          stroke={lit(c.t) ? "white" : many ? "none" : "black"}
          strokeWidth={lit(c.t) ? 2 : 1}
          vectorEffect="non-scaling-stroke"
          onPointerEnter={() => onMoment({ from: c.t, to: c.t, source: "map" })}
          onPointerLeave={leave}
        >
          <title>
            {at(c.t)} · {CHEST_KIND_LABEL[c.kind]}
          </title>
        </circle>
      ))}
      {start && (
        <circle cx={start.x} cy={start.y} r={dot * 1.6} fill="none" stroke="white" strokeWidth={2.5} vectorEffect="non-scaling-stroke">
          <title>{at(start.t)} · jumped</title>
        </circle>
      )}
      {end && (
        <rect
          x={end.x - dot * 1.4}
          y={end.y - dot * 1.4}
          width={dot * 2.8}
          height={dot * 2.8}
          fill="white"
          stroke="black"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        >
          <title>{at(end.t)} · end of the replay</title>
        </rect>
      )}
      {here && (
        <circle
          cx={here.x}
          cy={here.y}
          r={dot * 1.8}
          fill="var(--chart-1)"
          stroke="black"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          className="pointer-events-none"
        />
      )}
    </svg>
  );
}

function Legend({ includeSquad, withRoute }: { includeSquad: boolean; withRoute: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-chart-1" /> Your chests
      </span>
      {includeSquad && (
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-chart-2" /> Teammates' chests
        </span>
      )}
      {withRoute && (
        <>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-white" /> Your route
          </span>
          {includeSquad && (
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-chart-2" /> Teammates' routes
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-white" /> Jumped
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 border border-black bg-white" /> End
          </span>
        </>
      )}
    </div>
  );
}
