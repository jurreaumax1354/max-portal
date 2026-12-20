// Local browser exercise only. No network, sessions, database or production entry point.
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { OwnerUpload } from "../../apps/pages/src/components/OwnerUpload";
import { SubmissionPreview } from "../../apps/pages/src/components/SubmissionPreview";
import { ArtGallery } from "../../apps/marketplace/src/components/ArtGallery";
import { ListingInterest } from "../../apps/marketplace/src/components/ListingInterest";
import { OpportunityQueue } from "../../apps/pages/src/components/OpportunityQueue";
import {
  receive,
  transition,
  advance,
  type Listing,
  type Opportunity,
} from "../../icvs/mmos/marketplace-interest";

const staff = {
  domain: "staff",
  id: "fixture-governor",
  role: "Governor",
} as const;
const visitor = { domain: "customer", id: "fixture-visitor" } as const;
let listing: Listing | undefined;
let file: {
  contentBase64: string;
  title: string;
  summary: string;
  category: string;
  priceMinor: number;
};
window.fetch = async (path, options) => {
  if (
    path === "/api/marketplace/owner-submissions" &&
    options?.method === "POST"
  ) {
    file = JSON.parse(String(options.body));
    const bytes = Uint8Array.from(atob(file.contentBase64), (c) =>
      c.charCodeAt(0),
    );
    const assetDigest = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    listing = transition(
      staff,
      {
        id: "fixture",
        title: file.title,
        category: file.category,
        revision: 1,
        assetDigest,
        state: "draft",
      },
      1,
      "submitted",
    );
    return Response.json({ replayed: false });
  }
  if (path === "/api/marketplace/owner-submissions/fixture/file")
    return Response.json(file);
  if (String(path).startsWith("/api/art?"))
    return Response.json({
      items:
        listing?.state === "published"
          ? [
              {
                id: listing.id,
                slug: "fixture",
                title: file.title,
                summary: file.summary,
                type: file.category,
                creatorName: "Test fixture",
                currency: "USD",
                priceMinor: file.priceMinor,
              },
            ]
          : [],
    });
  throw Error("Unexpected request");
};
function Exercise() {
  const [state, setState] = useState<Listing>();
  const [items, setItems] = useState<Opportunity[]>([]);
  function move(to: Listing["state"]) {
    listing = transition(staff, state!, 1, to);
    setState(listing);
  }
  return (
    <main>
      <strong>LOCAL EXERCISE · Synthetic data only</strong>
      {!state ? (
        <OwnerUpload actorId={staff.id} onComplete={() => setState(listing)} />
      ) : (
        <section>
          <h2>
            {state.title} · {state.state}
          </h2>
          {state.state === "submitted" && (
            <>
              <SubmissionPreview
                endpoint="/api/marketplace/owner-submissions/fixture/file"
                digest={state.assetDigest}
              />
              <button onClick={() => move("approved")}>Approve revision</button>
            </>
          )}
          {state.state === "approved" && (
            <button onClick={() => move("published")}>Publish locally</button>
          )}
          {state.state === "published" && (
            <>
              <button onClick={() => move("withdrawn")}>Withdraw</button>
              <MemoryRouter initialEntries={["/art/gallery"]}>
                <Routes>
                  <Route path="/art/gallery" element={<ArtGallery />} />
                  <Route
                    path="/product/fixture"
                    element={
                      <ListingInterest
                        listingId={state.id}
                        revision={1}
                        submit={async (input) => {
                          const prior = items.find(
                            (i) => i.submission.key === input.key,
                          );
                          const record = receive(visitor, state, input, prior);
                          if (!prior) setItems([...items, record]);
                          return { id: record.id };
                        }}
                      />
                    }
                  />
                </Routes>
              </MemoryRouter>
            </>
          )}
        </section>
      )}
      <OpportunityQueue
        items={items}
        save={async (id, version, stage, team, note) => {
          setItems(
            items.map((item) =>
              item.id === id
                ? advance(staff, item, version, stage, team, note)
                : item,
            ),
          );
        }}
      />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Exercise />);
