import { freeze, utc, unique, type Cut } from "../studio/evidence.js";
import { type Source } from "../studio/workspace.js";
import { geometry, panel } from "../studio/structures.js";
import { fingerprint } from "../nfl-comparison.js";

export type Membership = {
  team: string;
  player: string;
  from: string;
  until: string | null;
  recorded: string;
  ref: string;
};
export function rosterAt(rows: Membership[], cutoff: string, knownAt = cutoff) {
  utc(cutoff);
  const known = rows.filter((x) => utc(x.recorded) <= utc(knownAt));
  const active = known.filter((x) => {
    if (
      !x.team ||
      !x.player ||
      !x.ref ||
      (x.until !== null && utc(x.until) <= utc(x.from))
    )
      throw Error("Invalid roster interval");
    return utc(x.from) <= cutoff && (x.until === null || cutoff < x.until);
  });
  if (unique(active.map((x) => x.player)).length !== active.length)
    throw Error("Ambiguous roster interval");
  return active;
}
export async function qualify(s: Source, membership?: Membership[]) {
  const c = await freeze(s.archive, s.game, s.cutoff);
  const roster = membership ? rosterAt(membership, c.cutoff) : null;
  const coverage = c.included.map(({ packet: p, ref }) => {
    const ids = p.segments.map((x) =>
      p.sport === "NFL" ? x.drive : x.possession,
    );
    return {
      ref,
      game: p.game,
      periods: unique(p.segments.map((x) => x.period)),
      probes: p.segments.length,
      linked: ids.filter(Boolean).length,
      complete:
        ids.every(Boolean) &&
        (!membership ||
          p.segments.every((probe) =>
            rosterAt(membership, p.ended, c.cutoff).some(
              (x) => x.player === probe.unit && x.team === p.team,
            ),
          )) &&
        p.segments.length === 4 &&
        [1, 2, 3, 4].every((n) => p.segments.some((x) => x.period === n)),
    };
  });
  const intervals = [c.game.home, c.game.away].flatMap((t) =>
    t.players.flatMap((player) => {
      const items = player.bulletins
        .slice()
        .sort((a, b) => a.updated.localeCompare(b.updated));
      if (unique(items.map((x) => x.updated)).length !== items.length)
        throw Error("Ambiguous availability");
      return items.map((b, i) => ({
        team: t.id,
        player: player.id,
        from: b.updated,
        until: items[i + 1]?.updated ?? null,
        status: b.status,
      }));
    }),
  );
  return {
    version: "probe-qualification-v1",
    c,
    coverage,
    roster,
    intervals,
    ready:
      coverage.every((x) => x.complete) &&
      [c.game.home, c.game.away].every((t) =>
        c.included.some((x) => x.packet.team === t.id),
      ),
    attempts: s.archive.attempts,
  };
}
export async function restrict(
  c: Cut,
  from: string,
  omitRival = "",
  omitPlayer = "",
) {
  if (utc(from) > c.cutoff) throw Error("Future window");
  const included = c.included.filter(
    (x) =>
      x.packet.ended >= from &&
      x.packet.rival !== omitRival &&
      !x.packet.segments.some((s) => s.unit === omitPlayer),
  );
  const omitted = c.included
    .filter((x) => !included.includes(x))
    .map((x) => x.ref);
  const policy = {
    from,
    omitRival,
    omitPlayer,
    omitted,
    source: c.digest,
    version: "whole-block-v1",
  };
  const subset = {
    ...c,
    included,
    digest: await fingerprint(policy),
    excluded: [
      ...c.excluded,
      ...omitted.map((ref) => ({
        ref,
        reason: "window, rival or unit exclusion",
      })),
    ],
  };
  const g = await geometry(subset);
  return {
    policy,
    g,
    teams: await Promise.all(
      [c.game.home, c.game.away].map((t) => panel(subset, g, t.id)),
    ),
    status: g.metrics.some((m) => m.pooled.support && m.pooled.gaps)
      ? "RESEARCH_ONLY"
      : "INSUFFICIENT_SUPPORT",
  };
}
export async function history(s: Source) {
  const { c } = await qualify(s);
  const dates = unique([
    ...c.included.map((x) => x.packet.ingested),
    ...c.game.home.players
      .concat(c.game.away.players)
      .flatMap((p) => p.bulletins.map((b) => b.updated)),
    c.cutoff,
  ]).sort();
  return Promise.all(
    dates.map(async (cutoff) => {
      const cut = await freeze(s.archive, s.game, cutoff),
        g = await geometry(cut);
      return {
        cutoff,
        source: cut.digest,
        teams: await Promise.all(
          [cut.game.home, cut.game.away].map(async (t) => ({
            assessment: await panel(cut, g, t.id),
            players: t.players.map((p) => ({
              player: p.id,
              status:
                p.bulletins
                  .slice()
                  .sort((a, b) => b.updated.localeCompare(a.updated))[0]
                  ?.status ?? "UNKNOWN",
              probes: cut.included
                .filter((x) => x.packet.team === t.id)
                .flatMap((x) =>
                  x.packet.segments
                    .filter((y) => y.unit === p.id)
                    .map((y) => y.id),
                ),
            })),
          })),
        ),
      };
    }),
  );
}
export function review(
  assessment: Awaited<ReturnType<typeof panel>>,
  labels: {
    author: string;
    assessment: string;
    segment: string;
    key: string;
    value: boolean;
  }[],
  reviewer: string,
) {
  if (
    !reviewer ||
    labels.some(
      (x) =>
        !x.author ||
        x.author === reviewer ||
        x.assessment !== assessment.id ||
        !assessment.segments.includes(x.segment) ||
        !assessment.facts.some((f) => f.key === x.key) ||
        typeof x.value !== "boolean",
    )
  )
    throw Error("Independent linked labels required");
  const pairs = assessment.facts.flatMap((f) =>
    assessment.segments.map((segment) => {
      const rows = labels.filter(
        (l) => l.key === f.key && l.segment === segment,
      );
      return {
        key: f.key,
        segment,
        agreement:
          rows.length === 2 && rows[0].author !== rows[1].author
            ? rows[0].value === rows[1].value
            : null,
      };
    }),
  );
  return {
    reviewer,
    protocol: assessment.version,
    assessment: assessment.id,
    pairs,
    complete: pairs.length > 0 && pairs.every((x) => x.agreement === true),
    sufficiency: "NOT_ESTABLISHED",
  };
}
