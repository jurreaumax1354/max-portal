import {
  mapEvent,
  type EventInput,
  type ObservationInput,
} from "../src/sports-matchup";
export const at = (hour: number) =>
  new Date(Date.UTC(2099, 0, 1, hour)).toISOString();
export const event: EventInput = {
  provider: "fixture-alpha",
  event: "one",
  reference: "fixture://alpha/one",
  raw: { synthetic: true, id: "one" },
  published: at(0),
  observed: at(1),
  ingested: at(2),
  leagueId: "league_nfl",
  season: 2099,
  homeTeamId: "h",
  awayTeamId: "a",
  gameDate: at(24),
  phase: "regular",
  round: "week-1",
  leg: "single",
  neutral: false,
  venue: null,
  status: "scheduled",
};
export async function enroll(db: D1Database) {
  const { id } = await mapEvent(db, event, "research");
  const input: ObservationInput = {
    provider: event.provider,
    event: event.event,
    reference: "fixture://alpha/team/h",
    receipt: id,
    game: "research",
    team: "h",
    player: null,
    category: "team",
    field: "identity",
    quality: "confirmed",
    raw: { synthetic: true, team: "h" },
    value: "h",
    published: at(3),
    observed: at(4),
    ingested: at(5),
    validFrom: null,
    validUntil: null,
  };
  return input;
}
