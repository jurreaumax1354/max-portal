// Local serialized UTF-8 budgets, not hosted D1 quotas. See the WP009 report.
export const byteLimits = {
  evidence: 32 * 1024,
  snapshot: 64 * 1024,
  dependencies: 512 * 1024,
  page: 64 * 1024,
  checkpoint: 2048,
  abandonment: 1024,
  findings: 128 * 1024,
} as const;
type Kind = keyof typeof byteLimits;
const encoder = new TextEncoder();
export function charge(kind: Kind, text: string, used = 0) {
  const remaining = byteLimits[kind] - used;
  // Each UTF-16 unit requires at least one UTF-8 byte. Reject before allocating.
  if (text.length > remaining) throw Error(`${kind} byte limit exceeded`);
  const bytes = encoder.encode(text).length;
  if (bytes > remaining) throw Error(`${kind} byte limit exceeded`);
  return used + bytes;
}

// Key order cannot affect byte length. Walk before sorting/cloning, charging
// punctuation, escaping and multibyte strings exactly as canonical JSON does.
export function measureJson(kind: Kind, value: unknown) {
  let used = 0;
  const add = (s: string) => {
    used = charge(kind, s, used);
  };
  function visit(v: unknown, depth: number) {
    if (depth > 40) throw Error("JSON depth limit exceeded");
    if (typeof v === "string" && v.length > byteLimits[kind] - used)
      throw Error(`${kind} byte limit exceeded`);
    if (
      v === null ||
      typeof v === "string" ||
      typeof v === "boolean" ||
      (typeof v === "number" && Number.isFinite(v))
    ) {
      add(JSON.stringify(v));
      return;
    }
    if (Array.isArray(v)) {
      add("[]");
      for (let i = 0; i < v.length; i++) {
        if (i) add(",");
        visit(v[i], depth + 1);
      }
      return;
    }
    if (typeof v !== "object" || Object.getPrototypeOf(v) !== Object.prototype)
      throw Error("Expected JSON evidence");
    add("{}");
    let first = true;
    for (const key in v) {
      if (!Object.prototype.hasOwnProperty.call(v, key)) continue;
      if (!first) add(",");
      first = false;
      visit(key, depth + 1);
      add(":");
      visit((v as Record<string, unknown>)[key], depth + 1);
    }
  }
  visit(value, 0);
  return used;
}
