/** Source identity is an explicit non-secret configuration value, never a feed URL. */
export function sourceIdentity(value?: string): string | null {
  if (value === undefined || value === "") return null;
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(value)) throw new Error("Invalid sports source identity");
  return value;
}

export function sourceTimestamp(value?: string): string | null {
  if (value === undefined) return null;
  const match = typeof value === "string" && /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.exec(value);
  if (!match) throw new Error("Invalid sports source update timestamp");
  const [, year, month, day, hour, minute, second] = match.map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) throw new Error("Invalid sports source update timestamp");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid sports source update timestamp");
  return date.toISOString();
}
