import { expect, test } from "vitest";
import {
  receive,
  advance,
  transition,
  revise,
  type Listing,
} from "../../icvs/mmos/marketplace-interest";

const staff = { domain: "staff", role: "Governor", id: "reviewer" } as const;
const customer = { domain: "customer", id: "visitor" } as const;
const draft: Listing = {
  id: "work",
  title: "Fixture",
  category: "art",
  state: "draft",
  revision: 1,
  assetDigest: "a".repeat(64),
};
const submitted = transition(staff, draft, 1, "submitted");
const approved = transition(staff, submitted, 1, "approved");
const live = transition(staff, approved, 1, "published");
const input = {
  key: crypto.randomUUID(),
  listingId: "work",
  revision: 1,
  kind: "enquiry",
  message: "Available?",
  consent: true,
} as const;

test.each(["enquiry", "purchase interest"] as const)(
  "routes %s, preserves original message and handles lost receipt",
  (kind) => {
    const body = { ...input, kind };
    const item = receive(customer, live, body);
    const assessed = advance(
      staff,
      item,
      1,
      "assessed",
      "MAX-ART",
      "Availability checked",
    );
    const routed = advance(
      staff,
      assessed,
      2,
      "routed",
      "MAX-COMMERCE",
      "Coordinate response",
    );
    const updated = advance(
      staff,
      routed,
      3,
      "follow-up",
      "MAX-COMMERCE",
      "Awaiting response",
    );
    expect(updated.history.map((x) => x.stage)).toEqual([
      "received",
      "assessed",
      "routed",
      "follow-up",
    ]);
    expect(updated.submission).toEqual(body);
    expect(item.history).toHaveLength(1);
    expect(receive(customer, live, body, updated)).toBe(updated);
    expect(() =>
      receive(customer, live, { ...body, message: "Changed" }, updated),
    ).toThrow();
    expect(() =>
      receive({ ...customer, id: "another" }, live, body, updated),
    ).toThrow();
    expect(() =>
      advance(staff, updated, 3, "closed", "MAX-COMMERCE", "Done"),
    ).toThrow();
    expect(() =>
      advance(
        { ...customer, role: "Governor" },
        updated,
        4,
        "closed",
        "MAX-COMMERCE",
        "Done",
      ),
    ).toThrow();
  },
);
test("private revisions, withdrawn and archived work cannot take interest", () => {
  const withdrawn = transition(staff, live, 1, "withdrawn");
  const revised = revise(staff, live, { ...live, assetDigest: "b".repeat(64) });
  expect(revised).toMatchObject({ state: "draft", revision: 2 });
  expect(live.assetDigest).toBe(draft.assetDigest);
  for (const listing of [
    draft,
    submitted,
    approved,
    revised,
    withdrawn,
    transition(staff, withdrawn, 1, "archived"),
  ])
    expect(() =>
      receive(customer, listing, { ...input, revision: listing.revision }),
    ).toThrow();
  expect(() => transition(staff, submitted, 1, "published")).toThrow();
  expect(() => transition(staff, approved, 2, "published")).toThrow();
  expect(() => transition(customer, approved, 1, "published")).toThrow();
  expect(() =>
    transition({ ...staff, role: "Operator" }, submitted, 1, "approved"),
  ).toThrow();
});
test("requires customer, exact revision, source and consent", () => {
  expect(() => receive(staff, live, input)).toThrow();
  for (const patch of [
    { consent: false },
    { listingId: "other" },
    { revision: 2 },
    { message: " " },
    { message: "a".repeat(1001) },
  ])
    expect(() => receive(customer, live, { ...input, ...patch })).toThrow();
});
