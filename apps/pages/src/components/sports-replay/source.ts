export type Rights =
  | "EMBED_SUPPORTED"
  | "AUTHENTICATION_REQUIRED"
  | "EMBED_RESTRICTED"
  | "DRM_RESTRICTED"
  | "FORMAT_UNSUPPORTED"
  | "SOURCE_UNAVAILABLE"
  | "INTERNAL_MAX_SOURCE"
  | "REVIEW_REQUIRED";
export type Method =
  | "External only"
  | "YouTube player"
  | "MAX Stream"
  | "Research film"
  | "HLS"
  | "DASH"
  | "WebM"
  | "MP4"
  | "Ogg";
export interface Source {
  provider: string;
  method: Method;
  status: Rights;
  reason: string;
  reference: string;
  // Only the active player receives this value. Never serialize a grant.
  playback?: string;
  external?: string;
  liveCandidate?: boolean;
}
const types = {
  HLS: "application/vnd.apple.mpegurl",
  DASH: "application/dash+xml",
  WebM: "video/webm",
  MP4: "video/mp4",
  Ogg: "video/ogg",
};
const providers = [
  ["espn.com", "ESPN"],
  ["nbcsports.com", "NBC Sports"],
  ["foxsports.com", "FOX Sports"],
  ["skysports.com", "Sky Sports"],
  ["bbc.co.uk", "BBC Sport"],
  ["nba.com", "NBA"],
  ["nfl.com", "NFL"],
  ["mlb.com", "MLB"],
  ["nhl.com", "NHL"],
  ["uefa.tv", "UEFA"],
  ["dazn.com", "DAZN"],
];
const filmPath = "/api/sports/research/film";
export function identify(
  input: string,
  origin: string,
  playable: (mime: string) => boolean,
): Source {
  const raw = input.trim();
  const invalid: Source = {
    provider: "Unknown",
    reference: "Withheld",
    method: "External only",
    status: "FORMAT_UNSUPPORTED",
    reason:
      "Enter an HTTPS video URL or a supported MAX address without credentials.",
  };
  if (
    !raw ||
    raw.length > 4096 ||
    /[\s\\\u0000-\u001f]/.test(raw) ||
    !/^(https?:\/\/[^/]|\/(?!\/))/i.test(raw)
  )
    return invalid;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return invalid;
  }
  const { hostname: host, pathname: path, searchParams: q } = url;
  if (url.username || url.password || url.hash) return invalid;
  const local = url.origin === origin;
  const fixture =
    local &&
    ["localhost", "127.0.0.1"].includes(host) &&
    /^\/replay-fixtures\/[\w-]+\.webm$/.test(path);
  if (local && !fixture) {
    const base = {
      provider: "MAX-SPORTS",
      reference: url.origin + path,
      status: "INTERNAL_MAX_SOURCE" as const,
    };
    if (path === "/api/stream/token" && !url.search)
      return {
        ...base,
        provider: "Portal Stream",
        method: "MAX Stream",
        playback: path,
        reason: "Staff session required. Stream timing is not verified.",
        liveCandidate: true,
      };
    if (path === filmPath) {
      const keys = ["tenant", "grant", "snapshot", "branch", "digest"];
      if (
        [...q].length === keys.length &&
        keys.every((k) => /^[\w-]{1,160}$/.test(q.get(k) ?? "")) &&
        ["baseline", "opponent"].includes(q.get("branch")!)
      )
        return {
          ...base,
          method: "Research film",
          reference:
            base.reference + " · " + q.get("branch") + " · " + q.get("digest"),
          playback: path + url.search,
          reason:
            "Governor grant required. Synthetic twin film, not match footage.",
        };
    }
    return {
      ...invalid,
      provider: "Portal",
      status: "EMBED_RESTRICTED",
      reason:
        "Only the staff stream or an exact research film reference can be opened here.",
    };
  }
  if (
    !fixture &&
    (url.protocol !== "https:" ||
      url.port ||
      !host.includes(".") ||
      /^[\d.]+$|(?:^|\.)(localhost|local|internal)$/.test(host))
  )
    return invalid;
  if (
    path.startsWith("/api/") ||
    /\/(?:grant|token|auth|signature)\//i.test(path)
  )
    return {
      ...invalid,
      status: "EMBED_RESTRICTED",
      reason:
        "Do not paste private endpoints or access links from another domain.",
    };
  const youtube = [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtube-nocookie.com",
  ].includes(host);
  if (youtube) {
    const id =
      host === "youtu.be"
        ? path.slice(1)
        : path === "/watch" && q.getAll("v").length === 1
          ? q.get("v")
          : path.match(/^\/(?:embed|live|shorts)\/([^/]+)\/?$/)?.[1];
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id))
      return {
        ...invalid,
        provider: "YouTube",
        reference: url.origin,
        reason: "Paste a single YouTube video or live video link.",
      };
    const reference = "https://www.youtube.com/watch?v=" + id;
    return {
      provider: "YouTube",
      method: "YouTube player",
      reference,
      external: reference,
      playback: "https://www.youtube-nocookie.com/embed/" + id,
      status: "REVIEW_REQUIRED",
      liveCandidate: path.startsWith("/live/"),
      reason:
        "YouTube controls embedding, sign-in and availability. Check the player for broadcast status.",
    };
  }
  if (url.search)
    return {
      ...invalid,
      provider: host,
      reference: url.origin,
      status: "REVIEW_REQUIRED",
      reason:
        "Query links may contain private access tokens. Use a clean public address.",
    };
  const provider = providers.find(
    ([domain]) => host === domain || host.endsWith("." + domain),
  )?.[1];
  const external: Source = {
    provider: provider || host,
    reference: url.href,
    external: url.href,
    method: "External only",
    status: "REVIEW_REQUIRED",
    reason: "No approved embed integration. View on the provider site.",
  };
  if (provider) {
    if (
      /\/(?:login|signin|subscribe|auth|leaguepass|tv\/login)(?:\/|$)/i.test(
        path,
      )
    )
      return {
        ...external,
        status: "AUTHENTICATION_REQUIRED",
        reason:
          "Use your own account on the provider site. Sign-in does not grant embedding rights.",
      };
    return {
      ...external,
      status: "EMBED_RESTRICTED",
      reason:
        "This broadcaster or league has no approved player integration here. Subscription and regional rules may apply.",
    };
  }
  const method = /\.m3u8$/i.test(path)
    ? "HLS"
    : /\.mpd$/i.test(path)
      ? "DASH"
      : /\.webm$/i.test(path)
        ? "WebM"
        : /\.(mp4|m4v)$/i.test(path)
          ? "MP4"
          : /\.og[gv]$/i.test(path)
            ? "Ogg"
            : null;
  if (!method)
    return /\.(avi|mkv|mov|flv|wmv|ts)$/i.test(path)
      ? {
          ...external,
          status: "FORMAT_UNSUPPORTED",
          reason: "This container is not supported here.",
        }
      : external;
  const adaptive = method === "HLS" || method === "DASH";
  if (
    !playable(types[method]) &&
    !(method === "HLS" && playable("application/x-mpegURL"))
  )
    return {
      ...external,
      method,
      status: "FORMAT_UNSUPPORTED",
      reason:
        "No native " +
        method +
        " playback in this browser. Use the provider’s player.",
    };
  return {
    ...external,
    method,
    playback: url.href,
    status: "REVIEW_REQUIRED",
    liveCandidate: adaptive,
    reason:
      "Native playback requires authorized, browser-readable media. No subscription or DRM handling.",
  };
}

export function failure(status?: number): Pick<Source, "status" | "reason"> {
  if (status === 401)
    return {
      status: "AUTHENTICATION_REQUIRED",
      reason: "Sign in to Portal again.",
    };
  if (status === 403)
    return {
      status: "EMBED_RESTRICTED",
      reason: "Access denied. Check Governor permissions and the film grant.",
    };
  if (status === 409 || status === 410)
    return {
      status: "REVIEW_REQUIRED",
      reason:
        "The edition or grant may have changed. Obtain a current reference.",
    };
  return {
    status: "SOURCE_UNAVAILABLE",
    reason:
      "Playback unavailable. Check the connection, codec and provider access, then retry.",
  };
}

export function timing(duration: number, liveCandidate = false) {
  if (Number.isFinite(duration) && duration > 0) return "Recorded";
  return liveCandidate || duration === Infinity
    ? "Live monitor · timing unverified"
    : "Timing unknown";
}
