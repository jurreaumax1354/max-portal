/** Shared P4 chronology check: reject calendar rollovers and unzoned timestamps. */
export function timestamp(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))
    return NaN;
  const date = new Date(value.slice(0, 10));
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value.slice(0, 10)
    ? Date.parse(value)
    : NaN;
}
