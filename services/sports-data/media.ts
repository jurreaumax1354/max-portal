// Reviewed frame metadata must be supplied by the rights custodian, never inferred from playback.
export type Edition = {
  tenant: string;
  game: string;
  snapshot: string;
  edition: string;
  contentHash: string;
  origin: string;
  expires: number;
  revoked: boolean;
  review: string;
  frames: {
    index: number;
    at: number;
    event: string;
    player: string;
    fact: string;
  }[];
};
export function alignEdition(
  m: Edition,
  scope: {
    tenant: string;
    game: string;
    snapshot: string;
    origin: string;
    edition: string;
    contentHash: string;
    players: Map<string, string>;
    events: Map<string, number>;
  },
  now: number,
  position: number,
) {
  if (
    m.revoked ||
    !m.review.trim() ||
    !m.edition ||
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(m.expires) ||
    now >= m.expires ||
    m.tenant !== scope.tenant ||
    m.origin !== scope.origin ||
    m.snapshot !== scope.snapshot ||
    m.edition !== scope.edition ||
    m.game !== scope.game ||
    m.contentHash !== scope.contentHash ||
    !/^[a-f0-9]{64}$/.test(m.contentHash)
  )
    throw Error("Unqualified media edition");
  let active = null;
  for (const [i, f] of m.frames.entries()) {
    if (
      !Number.isSafeInteger(f.index) ||
      f.index < 0 ||
      !Number.isFinite(f.at) ||
      f.at < 0 ||
      (i > 0 &&
        (m.frames[i - 1].at >= f.at || m.frames[i - 1].index >= f.index)) ||
      scope.players.get(f.fact) !== f.player ||
      scope.events.get(f.event) !== f.at
    )
      throw Error("Media alignment mismatch");
    if (f.at <= position) active = f;
  }
  return active && Number.isFinite(position)
    ? {
        ...active,
        elapsed: position - active.at,
        edition: m.edition,
        review: m.review,
      }
    : null;
}
