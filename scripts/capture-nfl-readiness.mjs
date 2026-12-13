// Local research capture. No live provider, licensing, or deployment is implied.
import { createHash } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('Usage: node scripts/capture-nfl-readiness.mjs <output-directory>');
const target = resolve(dir);
await mkdir(target, { recursive: true });
async function capture(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const raw = await response.text();
  const capturedAt = new Date().toISOString();
  return { data: JSON.parse(raw), source: { url, capturedAt, sourceTimestamp: null, sha256: createHash('sha256').update(raw).digest('hex') } };
}
const scoreboard = await capture('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=14&limit=100');
if (scoreboard.data.season?.year !== 2026 || scoreboard.data.week?.number !== 14 || scoreboard.data.events?.length !== 15) throw new Error('Unexpected schedule; inspect the source before use');
const teamIds = new Set();
const games = [];
for (const event of scoreboard.data.events) {
  const competition = event.competitions?.[0];
  const home = competition?.competitors?.find(c => c.homeAway === 'home');
  const away = competition?.competitors?.find(c => c.homeAway === 'away');
  if (!home || !away || !Number.isFinite(Date.parse(event.date))) throw new Error(`Invalid game ${event.id}`);
  for (const c of [home, away]) {
    if (teamIds.has(c.team.id)) throw new Error(`Duplicate team ${c.team.id}`);
    teamIds.add(c.team.id);
  }
  const summary = await capture(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${encodeURIComponent(event.id)}`);
  const assessmentAt = new Date().toISOString();
  const beforeKickoff = Date.parse(assessmentAt) < Date.parse(event.date) && event.status?.type?.name === 'STATUS_SCHEDULED';
  const team = c => ({ id: c.team.id, name: c.team.displayName, city: c.team.location, nickname: c.team.name, abbreviation: c.team.abbreviation, record: c.records?.find(r => r.type === 'total')?.summary ?? null, leaders: (c.leaders ?? []).map(l => ({ category: l.displayName, athlete: l.leaders?.[0]?.athlete?.displayName ?? null, value: l.leaders?.[0]?.displayValue ?? null })) });
  const injuries = (summary.data.injuries ?? []).flatMap(group => (group.injuries ?? []).map(i => ({ team: group.team?.abbreviation ?? null, athlete: i.athlete?.displayName ?? null, status: i.status ?? null, reportedAt: i.date ?? null })));
  const recent = (summary.data.lastFiveGames ?? []).map(group => ({ team: group.team?.abbreviation ?? null, games: (group.events ?? []).filter(g => Date.parse(g.gameDate) < Date.parse(summary.source.capturedAt)).map(g => ({ date: g.gameDate, opponent: g.opponent?.abbreviation ?? null, result: g.gameResult ?? null, score: g.score ?? null })) }));
  const predictor = summary.data.predictor;
  const benchmark = beforeKickoff && predictor ? { name: predictor.header ?? 'ESPN matchup predictor', homePercent: predictor.homeTeam?.gameProjection ?? null, awayPercent: predictor.awayTeam?.gameProjection ?? null, modelVersion: null, capturedAt: summary.source.capturedAt, source: summary.source.url, methodology: 'not independently verified' } : null;
  const book = beforeKickoff ? summary.data.pickcenter?.[0] : null;
  const market = book ? { provider: book.provider?.name ?? 'unknown', spread: book.details ?? null, total: book.overUnder ?? null, capturedAt: summary.source.capturedAt, source: summary.source.url, kind: 'single bookmaker; not consensus' } : null;
  games.push({ id: `nfl_2026_14_${away.team.abbreviation}_${home.team.abbreviation}`, espnEventId: event.id, kickoff: new Date(event.date).toISOString(), venue: competition.venue?.fullName ?? null, status: event.status?.type?.description ?? 'unknown', home: team(home), away: team(away), homeScore: event.status?.type?.completed ? Number(home.score) : null, awayScore: event.status?.type?.completed ? Number(away.score) : null, scheduleSource: scoreboard.source, evidenceSource: summary.source, injuries, recent, assessment: beforeKickoff ? { createdAt: assessmentAt, eligibility: 'pregame', decision: 'abstain', modelVersion: 'sicm-001-research-unapproved', dimensions: { TI: null, PS: null, FR: null, MG: null, CP: null, CSP: null }, reason: 'Measurement rules and an evaluated forecasting model are unavailable.' } : null, benchmark, market });
}
if (teamIds.size !== 30) throw new Error('Unexpected team coverage');
const result = { purpose: 'Local research reference; provider licensing and freshness unverified', capturedAt: new Date().toISOString(), games, missing: ['licensed live feed', 'approved SICM measurement rules', 'evaluated MAX forecasts', 'independent model evaluation', 'market consensus'] };
await writeFile(resolve(target, 'slate-records.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
const csv = v => `"${String(v ?? '').replaceAll('"', '""')}"`;
await writeFile(resolve(target, 'week14.csv'), ['game_id,kickoff_utc,away,home,venue,status,assessment,benchmark_source,bookmaker', ...games.map(g => [g.id,g.kickoff,g.away.name,g.home.name,g.venue,g.status,g.assessment?.decision,g.benchmark?.name,g.market?.provider].map(csv).join(','))].join('\n') + '\n', { flag: 'wx' });
console.log(JSON.stringify({ games: games.length, teams: teamIds.size, assessments: games.filter(g => g.assessment).length, benchmarks: games.filter(g => g.benchmark).length, markets: games.filter(g => g.market).length, injuries: games.reduce((n,g) => n + g.injuries.length,0), output: target }));
