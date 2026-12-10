/** SQL expression for a home handicap: negative favors the home team.
 * The supported baseline writers derive spreads from rounded projected scores.
 * Return NULL when neither historical convention can be established from those scores.
 */
export function normalizedSpreadSql(alias = ""): string {
  if (alias && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(alias)) throw new TypeError("Invalid SQL alias");
  const prefix = alias ? `${alias}.` : "";
  const spread = `${prefix}projected_spread`;
  const margin = `ROUND(${prefix}projected_away_score - ${prefix}projected_home_score, 1)`;
  return `CASE WHEN ABS(${spread} - ${margin}) < 0.00001 THEN ${spread} WHEN ABS(${spread} + ${margin}) < 0.00001 THEN -${spread} ELSE NULL END`;
}
