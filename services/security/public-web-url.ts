/** Accept only public HTTPS source links without embedded credentials. */
export function publicWebUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !url.hostname.includes(".") || url.hostname.endsWith(".") ||
        /^(?:\d+\.)*\d+$/.test(url.hostname) ||
        /(^|\.)(?:localhost|local|internal|test|invalid|example)$/.test(url.hostname)) return undefined;
    return url.href;
  } catch { return undefined; }
}
