/** Project the existing tab draft into a portable, explicitly unofficial record. */
export function competitionRecord(players: readonly string[], winners: readonly (string | null)[], champion: string | null) {
  if (players.length !== 4 || players.some(player => !player.trim()) ||
      new Set(players.map(player => player.trim().toLocaleLowerCase())).size !== 4 ||
      winners.length !== 2) return null;

  const semifinals = [0, 1].map(index => {
    const pairing = players.slice(index * 2, index * 2 + 2);
    const winner = winners[index];
    return { pairing, winner: winner && pairing.includes(winner) ? winner : null };
  });
  const finalists = semifinals.flatMap(match => match.winner ? [match.winner] : []);
  return {
    format: "max-chess/local-bracket/1",
    authority: "manual-unverified",
    formatName: "four-player single elimination",
    semifinals,
    final: finalists.length === 2
      ? { pairing: finalists, winner: champion && finalists.includes(champion) ? champion : null }
      : null,
  };
}

/** Accept only records produced by the existing unofficial bracket format. */
export function readCompetitionRecord(text: string) {
  const object = (value: unknown): Record<string, unknown> | undefined =>
    value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  const reject = () => { throw new Error("Invalid unofficial bracket."); };
  if (!text.trim() || text.length > 10_000) return reject();
  const input = object(JSON.parse(text));
  if (input?.format !== "max-chess/local-bracket/1" || input?.authority !== "manual-unverified" ||
      input?.formatName !== "four-player single elimination" ||
      !Array.isArray(input.semifinals) || input.semifinals.length !== 2) return reject();

  const players: string[] = [];
  const winners: (string | null)[] = [];
  for (const value of input.semifinals) {
    const match = object(value);
    if (!match || !Array.isArray(match.pairing) || match.pairing.length !== 2) return reject();
    const [one, two] = match.pairing;
    if (typeof one !== "string" || typeof two !== "string" || [one, two].some(p => p.length > 32 || p !== p.trim())) return reject();
    const winner = match.winner;
    if (winner !== null && winner !== one && winner !== two) return reject();
    players.push(one, two);
    winners.push(winner);
  }
  const finalists = winners.filter(winner => winner !== null);
  let champion: string | null = null;
  if (finalists.length === 2) {
    const final = object(input.final);
    if (!final || !Array.isArray(final.pairing) || final.pairing.length !== 2 ||
        final.pairing[0] !== finalists[0] || final.pairing[1] !== finalists[1]) return reject();
    const winner = final.winner;
    if (winner !== null && winner !== finalists[0] && winner !== finalists[1]) return reject();
    champion = winner;
  } else if (input.final !== null) return reject();
  if (!competitionRecord(players, winners, champion)) return reject();
  return { players, winners, champion };
}
