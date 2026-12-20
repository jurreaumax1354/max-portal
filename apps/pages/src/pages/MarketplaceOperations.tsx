import { CommerceExceptions } from "../components/CommerceExceptions";
import { Link } from "react-router-dom";
import { lazy, Suspense, useState } from "react";
import { api } from "../api/client";
import type { MarketplaceOperations as Data } from "../api/universe";
import { useApi } from "../hooks/useApi";
import { AsyncState } from "../components/AsyncState";
import { CommerceInbox } from "../components/CommerceInbox";
import { SellerReview } from "../components/SellerReview";
import { OwnerUpload } from "../components/OwnerUpload";
import { useGovernor } from "../layouts/GovernorLayout";
const Command = import.meta.env.VITE_MMOS_LOCAL_EVIDENCE === "true" ? lazy(() => import("../components/MissionControl")) : null;
const Register = import.meta.env.VITE_MMOS_LOCAL_EVIDENCE === "true" ? lazy(() => import("../components/FinancialEvidence")) : null;
const Drill = import.meta.env.DEV ? lazy(() => import("../components/OperatingDrill")) : null;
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
          <Link to="/portal/publishing">Publishing queue ↗</Link>{" · "}
          <Link to="/portal/departments?department=GROWTH">Growth department</Link>
        </div>
      </div>
      {Command && role === "Governor" && actorId !== "dev-bypass" && <Suspense fallback={<p>Loading command…</p>}><Command key={actorId} /></Suspense>}
      {Register && role === "Governor" && actorId !== "dev-bypass" && <CommerceExceptions key={"exceptions:"+actorId} />}
      {role === "Governor" && <CommerceInbox key={"queue:"+actorId}/>}
      {role === "Governor" && <OwnerUpload key={actorId} actorId={actorId} onComplete={() => setSubmissionRevision(value => value + 1)} />}
      {role === "Governor" && <section className="panel">
        <button type="button" aria-expanded={showSubmissions} onClick={() => setShowSubmissions(!showSubmissions)}>{showSubmissions ? "Hide submissions" : "Review submissions"}</button>
        {showSubmissions && <SellerReview key={submissionRevision} />}
      </section>}
      {Drill && role === "Governor" && <Suspense fallback={<p>Loading exercise…</p>}><Drill key={actorId} /></Suspense>}
      {Register && role === "Governor" && actorId !== "dev-bypass" && <Suspense fallback={<p>Loading register…</p>}><Register key={actorId} /></Suspense>}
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
                    {r.paidMinor} paid order face value · {r.refundedMinor} face value of orders marked refunded (actual refunds and settlement unknown)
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
