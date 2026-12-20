// Inputs from authenticated handlers and the authoritative listing repository only.
export type Principal = {
  domain: "customer" | "staff";
  id: string;
  role?: string;
};
export type Listing = {
  id: string;
  revision: number;
  title: string;
  category: string;
  state:
    | "draft"
    | "submitted"
    | "approved"
    | "published"
    | "withdrawn"
    | "archived"
    | "rejected";
  assetDigest: string;
};
export type Interest = {
  listingId: string;
  revision: number;
  key: string;
  kind: "enquiry" | "purchase interest";
  message: string;
  consent: boolean;
};
export type Stage = "received" | "assessed" | "routed" | "follow-up" | "closed" | "withdrawn";
export type Opportunity = {
  id: string;
  customerId: string;
  submission: Interest;
  listing: Listing;
  history: {
    stage: Stage;
    at: string;
    actor: string;
    team: string;
    note: string;
  }[];
};

function governor(actor: Principal) {
  if (actor.domain !== "staff" || actor.role !== "Governor" || !actor.id)
    throw Error("Governor required");
}

const transitions: Record<Listing["state"], Listing["state"][]> = {
  draft: ["submitted", "archived"],
  submitted: ["approved", "rejected", "withdrawn"],
  approved: ["published", "withdrawn"],
  published: ["withdrawn"],
  rejected: ["archived"],
  withdrawn: ["archived"],
  archived: [],
};

export function transition(
  actor: Principal,
  listing: Listing,
  revision: number,
  state: Listing["state"],
) {
  governor(actor);
  if (
    listing.revision !== revision ||
    !transitions[listing.state].includes(state)
  )
    throw Error("Invalid listing transition");
  if (!listing.assetDigest || !listing.title.trim())
    throw Error("Incomplete listing");
  return { ...listing, state };
}

export function revise(
  actor: Principal,
  listing: Listing,
  content: Pick<Listing, "title" | "category" | "assetDigest">,
): Listing {
  governor(actor);
  if (listing.state === "archived") throw Error("Archived listing");
  return {
    id: listing.id,
    revision: listing.revision + 1,
    state: "draft",
    title: content.title,
    category: content.category,
    assetDigest: content.assetDigest,
  };
}

// Commit lookup/replay and insert atomically under (customerId, key).
export function receive(
  actor: Principal,
  current: Listing,
  input: Interest,
  previous?: Opportunity,
): Opportunity {
  if (actor.domain !== "customer" || !actor.id)
    throw Error("Customer required");
  const { listingId, revision, key, kind, message, consent } = input;
  if (
    consent !== true ||
    !["enquiry", "purchase interest"].includes(kind) ||
    typeof message !== "string" ||
    !message.trim() ||
    message.length > 1000 ||
    typeof key !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(key)
  )
    throw Error("Invalid submission");
  const submission = { listingId, revision, key, kind, message, consent };
  if (previous) {
    if (
      previous.customerId !== actor.id ||
      Object.entries(submission).some(
        ([k, v]) => previous.submission[k as keyof Interest] !== v,
      )
    )
      throw Error("Conflicting retry");
    return previous;
  }
  if (
    current.id !== listingId ||
    current.revision !== revision ||
    current.state !== "published"
  )
    throw Error("Listing unavailable or revised");
  const team = current.category === "art" ? "MAX-ART" : "MAX-COMMERCE";
  return {
    id: crypto.randomUUID(),
    customerId: actor.id,
    submission,
    listing: { ...current },
    history: [
      {
        stage: "received",
        actor: actor.id,
        team,
        note: "",
        at: new Date().toISOString(),
      },
    ],
  };
}

const next: Record<Stage, Stage[]> = {
  received: ["assessed"],
  assessed: ["routed"],
  routed: ["follow-up"],
  "follow-up": ["routed", "follow-up", "closed"],
  closed: [],
  withdrawn: [],
};
export function advance(
  actor: Principal,
  record: Opportunity,
  version: number,
  stage: Stage,
  team: string,
  note: string,
): Opportunity {
  governor(actor);
  const last = record.history.at(-1);
  if (
    !last ||
    version !== record.history.length ||
    !next[last.stage].includes(stage) ||
    !["MAX-ART", "MAX-COMMERCE"].includes(team) ||
    (stage !== "routed" && team !== last.team) ||
    typeof note !== "string" ||
    !note.trim() ||
    note.length > 1000
  )
    throw Error("Invalid or stale activity");
  return {
    ...record,
    history: [
      ...record.history,
      { stage, at: new Date().toISOString(), actor: actor.id, team, note },
    ],
  };
}
