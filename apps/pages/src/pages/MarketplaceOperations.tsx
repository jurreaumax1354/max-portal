import { Link } from "react-router-dom";
import { useState } from "react";
import { api } from "../api/client";
import type { MarketplaceOperations as Data } from "../api/universe";
import { useApi } from "../hooks/useApi";
import { AsyncState } from "../components/AsyncState";
import { BemaxHud } from "../components/bemax/BemaxHud";
import { SellerReview } from "../components/SellerReview";
import { OwnerUpload } from "../components/OwnerUpload";
import { useGovernor } from "../layouts/GovernorLayout";
const load = (signal?: AbortSignal) =>
  api<Data>("/api/marketplace/operations", { signal });

const storefrontUrl = (() => {
  try {
    const url = new URL(import.meta.env.VITE_MARKETPLACE_URL ?? "https://market-place.maxjurrreau1350.workers.dev");
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return url.href;
  } catch { /* Invalid storefront configuration. */ }
  return null;
})();

export default function MarketplaceOperations() {
  const state = useApi(load, 15000);
  const { role, actorId } = useGovernor();
  const [submissionRevision, setSubmissionRevision] = useState(0);
  const [showBemax, setShowBemax] = useState(false);
  const [openedBemax, setOpenedBemax] = useState(false);
  const [showSubmissions, setShowSubmissions] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MARKETPLACE OPERATIONS</div>
          <h1>
            Made. Released. Discovered<span className="title-dot">.</span>
          </h1>
          <p>
            Products, creators, purchases, libraries and download analytics.
          </p>
        </div>
        <div>
          {storefrontUrl && <a href={storefrontUrl} target="_blank" rel="noopener noreferrer">Open Marketplace storefront ↗</a>}{" "}
          <Link to="/portal/publishing">Publishing queue ↗</Link>
        </div>
      </div>
      <section className="panel" aria-label="BEEMAX in Marketplace">
        <button type="button" aria-expanded={showBemax} aria-controls="marketplace-bemax" onClick={() => { setOpenedBemax(true); setShowBemax(!showBemax); }}>
          {showBemax ? "Hide BEEMAX" : "Ask BEEMAX"}
        </button>
        <div id="marketplace-bemax" hidden={!showBemax}>
          <p className="muted">BEEMAX does not automatically receive Marketplace data. Include any details you want it to consider.</p>
          {openedBemax && <BemaxHud />}
        </div>
      </section>
      {role === "Governor" && <OwnerUpload key={actorId} actorId={actorId} onComplete={() => setSubmissionRevision(value => value + 1)} />}
      {role === "Governor" && <section className="panel">
        <button type="button" aria-expanded={showSubmissions} onClick={() => setShowSubmissions(!showSubmissions)}>{showSubmissions ? "Hide submissions" : "Review submissions"}</button>
        {showSubmissions && <SellerReview key={submissionRevision} />}
      </section>}
      <AsyncState {...state} retry={state.reload} />
      {state.data && (
        <>
          <p className="muted">{state.data.source}</p>
          <section className="panel">
            <h2>Product analytics</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Type</th>
                    <th>Release status</th>
                    <th>Downloads</th>
                    <th>Paid/free acquisitions</th>
                    <th>Library entitlements</th>
                    <th>Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.products.map((p) => (
                    <tr key={p.releaseId}>
                      <td>
                        <Link
                          to={`/portal/products/${encodeURIComponent(p.id)}/twin`}
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td>{p.type}</td>
                      <td>{p.withdrawnAt ? "Withdrawn" : "Published"}</td>
                      <td>{p.downloads}</td>
                      <td>{p.paidOrders}</td>
                      <td>{p.libraries}</td>
                      <td>{p.rating ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!state.data.products.length && (
              <p>No verified marketplace releases yet.</p>
            )}
          </section>
          <div className="analytics-grid">
            <section className="panel">
              <h2>Creator analytics</h2>
              {state.data.creators.map((c) => (
                <div className="stat-row" key={c.id}>
                  <strong>{c.name}</strong>
                  <span>
                    {c.releases} releases · {c.downloads} download grants
                  </span>
                </div>
              ))}
              {!state.data.creators.length && <p>No published creators yet.</p>}
            </section>
            <section className="panel">
              <h2>Revenue analytics · minor units</h2>
              {state.data.currencies.map((r, i) => (
                <div className="stat-row" key={i}>
                  <span>
                    {r.productId} · {r.currency}
                  </span>
                  <strong>
                    {r.paidMinor} settled · {r.refundedMinor} refunded
                  </strong>
                </div>
              ))}
              {!state.data.currencies.length && (
                <p>No marketplace payments recorded.</p>
              )}
              <p className="muted">
                Currencies remain separate. Download grants count authorised
                URLs issued, rather than completed file transfers.
              </p>
            </section>
          </div>
        </>
      )}
    </>
  );
}
