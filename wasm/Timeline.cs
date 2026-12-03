// When and where in the match each chest was opened or broken, for the chests-over-time chart and the map.
// One Timeline and one MatchMap in src/types/match.types.ts.
using System.Text.Json.Nodes;

static class Timeline
{
    // Seconds are counted from the match start (as the bus sets off), so matches line up at the same moment.
    // A replay with no match start counts from its first second instead, and says so in "from".
    public static double Zero(ChestReader reader) => reader.MatchStart ?? reader.FirstTime ?? 0;

    public static JsonObject Build(ChestReader reader, List<LootEvent> mine, List<LootEvent> team)
    {
        var zero = Zero(reader);
        JsonArray Times(IEnumerable<LootEvent> events) =>
            new(events.Select(e => Math.Round(e.Time - zero, 1)).Order().Select(t => (JsonNode)t).ToArray());
        return new JsonObject
        {
            ["from"] = reader.MatchStart != null ? "match" : "replay",
            ["endSeconds"] = Math.Round(reader.LastTime - zero, 1), // the last moment the replay saw: the recorder left or the match ended
            ["searched"] = Times(mine.Where(e => !e.Destroyed)),
            ["broken"] = Times(mine.Where(e => e.Destroyed)),
            ["teamSearched"] = Times(team.Where(e => !e.Destroyed)),
            ["teamBroken"] = Times(team.Where(e => e.Destroyed)),
        };
    }

    // Kinds of chest on the map, in the "chests" list.
    const int Searched = 0, Broken = 1, TeamSearched = 2, TeamBroken = 3;

    // Routes and chest spots, as flat number lists to keep saved matches small: positions in whole metres, times as in Build.
    // route: t, x, y, t, x, y, ...    chests: t, x, y, kind, ...    Chests with no known position are left out.
    public static JsonObject Map(ChestReader reader, Player me, List<LootEvent> mine, List<LootEvent> team)
    {
        var zero = Zero(reader);
        JsonArray Route(Player p) => new(p.Route
            .SelectMany(r => new[] { Math.Round(r.Time - zero, 1), Math.Round(r.Pos.X / 100), Math.Round(r.Pos.Y / 100) })
            .Select(n => (JsonNode)n).ToArray());
        var chests = mine.Select(e => (e, kind: e.Destroyed ? Broken : Searched))
            .Concat(team.Select(e => (e, kind: e.Destroyed ? TeamBroken : TeamSearched)))
            .Where(c => c.e.At != null)
            .OrderBy(c => c.e.Time)
            .SelectMany(c => new[] { Math.Round(c.e.Time - zero, 1), Math.Round(c.e.At.X / 100), Math.Round(c.e.At.Y / 100), c.kind });
        return new JsonObject
        {
            ["route"] = Route(me),
            ["squadRoutes"] = new JsonArray(reader.Players.Values
                .Where(p => p != me && p.Route.Count > 1)
                .Select(p => (JsonNode)Route(p)).ToArray()),
            ["chests"] = new JsonArray(chests.Select(n => (JsonNode)n).ToArray()),
        };
    }
}
