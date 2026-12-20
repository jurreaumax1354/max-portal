import matrix from "../../../../tests/fixtures/revenue-matrix.json";
import { revenueRehearsal } from "../../../../icvs/mmos/revenue-rehearsal";
import { commercePipeline } from "../../../../icvs/mmos/commerce-pipeline";
import { useCallback, useState } from "react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { OpportunityQueue } from "./OpportunityQueue";
import type { Opportunity } from "../../../../icvs/mmos/marketplace-interest";

const path = "/api/marketplace/opportunities";
export function CommerceInbox() {
  const [cursor, page] = useState(0);
  const [team, filter] = useState("");
  const load = useCallback(
    (signal: AbortSignal) =>
      api<{ items: Opportunity[]; nextCursor: number | null }>(
        path + "?cursor=" + cursor + (team ? "&team=" + team : ""),
        { signal },
      ),
    [team, cursor],
  );
  const state = useApi(load);
  return (
    <section className="panel">
      <label>
        Opportunity inbox{" "}
        <select
          value={team}
          onChange={(e) => {
            page(0);
            filter(e.target.value);
          }}
        >
          <option value="">All teams</option>
          <option>MAX-COMMERCE</option>
          <option>MAX-ART</option>
        </select>
      </label>
      <button onClick={state.reload}>Refresh inbox</button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.data && !state.error && (
        <section aria-label="Commercial pipeline">
          <h2>Commercial pipeline · current page</h2>
          <p>
            Governor review only. Interest does not qualify a prospect or
            authorize an order, partnership or spending.
          </p>
          <RelationshipExercise />
          {commercePipeline(state.data.items).map((group) => (
            <details key={group.team}>
              <summary>
                {group.team} · {group.open} open · {group.customers} active
                customers · {group.interests} purchase interests
              </summary>
              <ul>
                {group.steps.map(([step, count]) => (
                  <li key={step}>
                    {step}: {count}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}
      {state.data && (
        <OpportunityQueue
          items={state.data.items}
          save={async (id, version, stage, team, note) => {
            await api(path + "/" + id + "/activity", {
              method: "POST",
              body: JSON.stringify({ version, stage, team, note }),
            });
            state.reload();
          }}
        />
      )}
      {cursor > 0 && (
        <button onClick={() => page(cursor - 20)}>Previous</button>
      )}
      {state.data?.nextCursor && (
        <button onClick={() => page(cursor + 20)}>Next</button>
      )}
    </section>
  );
}

// Keep the training fixture independent of inbox customers and their consent.
function RelationshipExercise() {
  const [path, select] = useState("partner");
  const report = revenueRehearsal(matrix, 1800000000001, {
    demandId: "learning-demand",
    capabilityId: "workshop",
    channelId: path === "partner" ? "distributor" : "storefront",
    consent: path !== "suppressed",
  });
  const journey = "clientJourney" in report ? report.clientJourney : null;
  return (
    <details>
      <summary>Practice qualification · synthetic records only</summary>
      <p>
        {report.brief.readyForReview} of {report.brief.demandSignals} demand
        signals ready for review
      </p>
      <ul>
        {report.opportunities.map((row) => (
          <li key={row.demand.id}>
            {row.demand.category} · {row.demand.market} · {row.status}{" "}
            {row.blockers.join("; ")}
          </li>
        ))}
      </ul>
      <label>
        Relationship scenario{" "}
        <select value={path} onChange={(e) => select(e.target.value)}>
          <option value="partner">Distributor proposal</option>
          <option value="customer">Consenting prospect</option>
          <option value="suppressed">No contact consent</option>
        </select>
      </label>
      {journey && (
        <p role="status">
          {journey.disposition} · Simulated orders: {journey.orders} · Converted
          leads: {journey.converted}
        </p>
      )}
      <p>No inbox records used. No contact, agreement or financial action.</p>
    </details>
  );
}
