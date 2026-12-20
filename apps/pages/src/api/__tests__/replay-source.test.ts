import { it, expect } from "vitest";
import {
  failure,
  identify,
  timing,
} from "../../components/sports-replay/source";
import { resolveWorkspaceContext } from "../../routes/workspace-context";

const origin = "https://portal.test";
const read = (url: string) => identify(url, origin, () => true);
it("keeps the replay route in the Sports workspace", () => {
  expect(
    resolveWorkspaceContext(
      new URL("/portal/domains/max-sports/replay", origin),
      "Read Only",
    ),
  ).toMatchObject({ domain: "MAX-SPORTS", workspace: { id: "sports" } });
});
it.each([
  "not a URL",
  "//media.test/a.mp4",
  "javascript:alert(0)",
  "https://user:secret@media.test/a.webm",
  "http://media.test/a.webm",
  "https://media.test/a.mp4?token=secret",
  "https://media.test/a.mp4#secret",
  "https://portal.test/api/other.webm",
  "https://other.test/api/sports/research/film?grant=secret",
  "https://portal.test/api/stream/token?redirect=secret",
  "https://127.0.0.1/video.mp4",
  "https://media.test/a.avi",
])("withholds unsafe or unsupported playback: %s", (input) => {
  const source = read(input);
  expect(source.playback).toBeUndefined();
  expect(JSON.stringify(source)).not.toContain("secret");
});
it("canonicalizes a single video without forwarding extra parameters or trusting a similar domain", () => {
  const source = read("https://youtube.com/watch?v=abcdefghijk&list=secret");
  expect(source.playback).toBe(
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
  );
  expect(source.status).toBe("REVIEW_REQUIRED");
  expect(JSON.stringify(source)).not.toContain("secret");
  expect(read("https://youtu.be/abcdefghijk").playback).toBe(source.playback);
  expect(
    read("https://youtube.com.evil.test/watch?v=abcdefghijk").playback,
  ).toBeUndefined();
  expect(
    read("https://youtube.com/watch?v=a&v=abcdefghijk").playback,
  ).toBeUndefined();
});
it("does not infer present transmission from a live URL or a manifest", () => {
  expect(read("https://www.youtube.com/live/abcdefghijk").liveCandidate).toBe(
    true,
  );
  expect(timing(42, true)).toBe("Recorded");
  expect(timing(Infinity)).toContain("unverified");
  expect(timing(NaN)).toBe("Timing unknown");
});
it.each([
  ["m3u8", "HLS"],
  ["mpd", "DASH"],
  ["mp4", "MP4"],
  ["webm", "WebM"],
])("requires browser capability for %s", (suffix, method) => {
  const url = "https://media.test/movie." + suffix;
  expect(read(url)).toMatchObject({
    method,
    playback: url,
    status: "REVIEW_REQUIRED",
  });
  const unsupported = identify(url, origin, () => false);
  expect(unsupported.status).toBe("FORMAT_UNSUPPORTED");
  expect(unsupported.playback).toBeUndefined();
});
it("does not turn broadcaster pages or subscriptions into direct streams", () => {
  expect(read("https://www.espn.com/embed/video.mp4")).toMatchObject({
    provider: "ESPN",
    status: "EMBED_RESTRICTED",
    method: "External only",
  });
  expect(read("https://nba.com/leaguepass").status).toBe(
    "AUTHENTICATION_REQUIRED",
  );
  expect(read("https://unknown.test/watch").status).toBe("REVIEW_REQUIRED");
});
it("accepts only scoped film addresses and keeps the grant out of provenance", () => {
  const path =
    "/api/sports/research/film?grant=secret&tenant=a&snapshot=b&branch=baseline&digest=c";
  expect(read(path)).toMatchObject({
    method: "Research film",
    playback: path,
    status: "INTERNAL_MAX_SOURCE",
  });
  expect(read(path).reference).not.toContain("secret");
  expect(read(path + "&grant=extra").playback).toBeUndefined();
  expect(read("https://other.test" + path).playback).toBeUndefined();
  expect(read("/api/stream/token").method).toBe("MAX Stream");
});
it("distinguishes access denial, stale film and interruption", () => {
  expect(failure(401).status).toBe("AUTHENTICATION_REQUIRED");
  expect(failure(403).status).toBe("EMBED_RESTRICTED");
  expect(failure(409).status).toBe("REVIEW_REQUIRED");
  expect(failure().status).toBe("SOURCE_UNAVAILABLE");
});
