import { useState, type ReactNode } from "react";
import type {
  PaperCommand,
  PaperState,
} from "../../../../../icvs/sports-paper";
import "./paper-desk.css";

type Props = {
  state: PaperState;
  submit: (command: PaperCommand) => void;
  busy: boolean;
};
type Actor = keyof PaperState["accounts"];
type Market = PaperState["markets"][number];
const views = [
  "Market board",
  "Stakes Vector",
  "Positions",
  "Outcomes & disputes",
  "Funds & transactions",
  "Trust & marketplace",
] as const;

function Records({
  title,
  columns,
  rows,
}: {
  title: string;
  columns: string[];
  rows: ReactNode[][];
}) {
  return (
    <article>
      <h3>{title}</h3>
      {rows.length ? (
        <div
          className="pd-scroll"
          tabIndex={0}
          role="region"
          aria-label={title}
        >
          <table aria-label={title}>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col} scope="col">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={columns[j]}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No records yet.</p>
      )}
    </article>
  );
}

function Side() {
  return (
    <label>
      Side
      <select name="side">
        <option value="home">Home</option>
        <option value="away">Away</option>
      </select>
    </label>
  );
}

function Ticket({
  actor,
  market,
  submit,
}: Pick<Props, "submit"> & { actor: Actor; market: number }) {
  return (
    <article>
      <h3>Create offer · Participant {actor}</h3>
      <p>
        Opposite offers match when prices total at least 100. Best price matches
        first, then earliest offer. Each fill uses the resting offer’s price.
        Winners pay one point per unit.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          submit({
            type: "offer",
            actor,
            market,
            side: data.get("side") === "home" ? "home" : "away",
            price: Number(data.get("price")),
            units: Number(data.get("units")),
            ttl: Number(data.get("ttl")),
          });
        }}
      >
        <Side />
        <label>
          Price per 100
          <input
            required
            type="number"
            name="price"
            min={1}
            max={99}
            defaultValue={50}
          />
        </label>
        <label>
          Units
          <input
            required
            type="number"
            name="units"
            min={1}
            max={100}
            defaultValue={10}
          />
        </label>
        <label>
          Lifetime (seconds)
          <input
            required
            type="number"
            name="ttl"
            min={60}
            max={86400}
            defaultValue={3600}
          />
        </label>
        <button type="submit">Publish offer</button>
      </form>
    </article>
  );
}

function Outcome({
  actor,
  current,
  submit,
}: Pick<Props, "submit"> & { actor: Actor; current: Market }) {
  const { id: market, status, source, side, reason, decision } = current;
  return (
    <article>
      <h3>Outcome verification · #{market}</h3>
      <p>
        Result: {side ?? "—"} · Sources:{" "}
        {[source, current.confirmation].filter(Boolean).join(" / ") || "—"} ·
        Decision: {decision ?? "—"}
      </p>
      {reason && (
        <p>
          Participant {current.claimant}: {reason}
        </p>
      )}
      {current.decisionReason && (
        <p>Review findings: {current.decisionReason}</p>
      )}
      {status === "pending" && (
        <>
          <p>
            Confirm the same winner with the synthetic play log and box score.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              submit({
                type: "verify",
                market,
                side: data.get("side") === "home" ? "home" : "away",
                source: String(data.get("source")),
              });
            }}
          >
            <Side />
            <label>
              Source
              <select name="source" key={source} required>
                {["SYN-001-PLAYS", "SYN-001-BOX"]
                  .filter((id) => id !== source)
                  .map((id) => (
                    <option key={id}>{id}</option>
                  ))}
              </select>
            </label>
            <button type="submit">Verify result</button>
          </form>
        </>
      )}
      {status === "verified" && (
        <button onClick={() => submit({ type: "settle", market })}>
          Settle positions
        </button>
      )}
      {(status === "settled" || status === "disputed") && (
        <form
          key={status + actor}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const reason = String(data.get("reason")).trim();
            submit(
              status === "settled"
                ? { type: "dispute", market, actor, reason }
                : {
                    type: "resolve",
                    market,
                    decision:
                      data.get("decision") === "void" ? "void" : "uphold",
                    reason,
                  },
            );
          }}
        >
          {status === "disputed" && (
            <label>
              Decision
              <select name="decision">
                <option value="uphold">Uphold result</option>
                <option value="void">Void & reverse</option>
              </select>
            </label>
          )}
          <label>
            {status === "settled" ? "Dispute reason" : "Review findings"}
            <input name="reason" pattern=".*\S.*" required maxLength={160} />
          </label>
          <button type="submit">
            {status === "settled"
              ? "Open dispute as " + actor
              : "Record decision"}
          </button>
        </form>
      )}
      {status === "settled" && (
        <details>
          <summary>Release proceeds</summary>
          <p>Finalizing closes the dispute window for this market.</p>
          <button onClick={() => submit({ type: "finalize", market })}>
            Finalize settlement
          </button>
        </details>
      )}
    </article>
  );
}

export function PaperDesk({ state, submit, busy }: Props) {
  const [view, setView] = useState<(typeof views)[number]>("Market board");
  const [actor, setActor] = useState<Actor>("A");
  const { markets, orders, positions, accounts, journal } = state;
  const actors = Object.keys(accounts) as Actor[];
  const current = markets.at(-1);
  const market = current?.id;
  const account = accounts[actor];

  return (
    <section
      aria-label="P2P paper exchange"
      className="paper-desk"
      aria-busy={busy}
    >
      <fieldset disabled={busy}>
        <header>
          <div>
            <h2>P2P Exchange</h2>
            <strong>PAPER ONLY · Synthetic participants and points</strong>
          </div>
          <div className="pd-row">
            <label>
              Act as
              <select
                value={actor}
                onChange={(e) => setActor(e.target.value as Actor)}
              >
                {actors.map((id) => (
                  <option key={id} value={id}>
                    Participant {id}
                  </option>
                ))}
              </select>
            </label>
            <span className="pd-stat">
              Balance<strong>{account.balance} pts</strong>
            </span>
            <span className="pd-stat">
              Exposure<strong>{account.exposure} / 5000</strong>
            </span>
          </div>
        </header>
        <nav aria-label="P2P exchange sections">
          {views.map((label) => (
            <button
              key={label}
              aria-pressed={view === label}
              onClick={() => setView(label)}
            >
              {label}
            </button>
          ))}
        </nav>
        {current && (
          <p>
            Market #{market} · {current.event} · Home / Away winner ·{" "}
            <strong>{current.status}</strong>
          </p>
        )}
        {view === "Market board" && (
          <>
            <article>
              <h3>Exchange administration</h3>
              {current?.status === "open" && (
                <p>
                  To simulate a match, publish an offer, switch participant,
                  then offer the opposite side. Closing cancels all unmatched
                  units.
                </p>
              )}
              <div className="pd-row">
                {(!current ||
                  current.status === "final" ||
                  current.status === "void") && (
                  <button
                    onClick={() => submit({ type: "market", event: "SYN-001" })}
                  >
                    Create SYN-001 winner market
                  </button>
                )}
                {current &&
                  (current.status === "open" ||
                    current.status === "suspended") && (
                    <>
                      <button
                        onClick={() =>
                          submit({
                            type:
                              current.status === "open" ? "suspend" : "resume",
                            market: current.id,
                          })
                        }
                      >
                        {current.status === "open" ? "Suspend" : "Resume"}{" "}
                        market
                      </button>
                      <button onClick={() => submit({ type: "tick" })}>
                        Process expirations
                      </button>
                      <button
                        onClick={() =>
                          submit({ type: "close", market: current.id })
                        }
                      >
                        Close for verification
                      </button>
                    </>
                  )}
                {current && (
                  <button onClick={() => setView("Outcomes & disputes")}>
                    Review outcomes
                  </button>
                )}
              </div>
            </article>
            {current?.status === "open" && !account.excluded && (
              <Ticket
                key={current.id}
                submit={submit}
                market={current.id}
                actor={actor}
              />
            )}
            {account.excluded && <p>Participant {actor} is excluded.</p>}
            <Records
              title="Participant offers"
              columns={[
                "Offer",
                "Owner",
                "Side",
                "Price",
                "Remaining",
                "State",
                "Expiry",
                "Action",
              ]}
              rows={orders
                .filter((o) => o.market === market)
                .map((o) => [
                  o.id,
                  o.actor,
                  o.side,
                  o.price,
                  o.remaining,
                  o.status,
                  new Date(o.expires).toLocaleString(),
                  o.actor === actor && o.remaining > 0 ? (
                    <button
                      onClick={() =>
                        submit({ type: "cancel", actor, order: o.id })
                      }
                    >
                      Cancel #{o.id}
                    </button>
                  ) : (
                    "—"
                  ),
                ])}
            />
          </>
        )}
        {view === "Stakes Vector" && (
          <Records
            title="Stakes Vector Center"
            columns={[
              "Stake / Offer",
              "Owner",
              "Market",
              "Condition",
              "Units",
              "Price",
              "State",
              "Lifecycle",
            ]}
            rows={orders.map((o) => [
              o.id,
              o.actor,
              o.market,
              o.side,
              o.units,
              o.price,
              o.status,
              <details>
                <summary>{o.history.length} transitions</summary>
                <ol>
                  {o.history.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </details>,
            ])}
          />
        )}
        {view === "Positions" && (
          <>
            <Records
              title="Participant matching & positions"
              columns={[
                "Match",
                "Market",
                "Maker / Taker offers",
                "Home",
                "Away",
                "Home price",
                "Units",
                "State",
              ]}
              rows={positions.map((p) => [
                p.id,
                p.market,
                p.maker + " / " + p.taker,
                p.home,
                p.away,
                p.price,
                p.units,
                p.status,
              ])}
            />
            <Records
              title="Exposure by participant"
              columns={[
                "Participant",
                "Balance including exposure",
                "Exposure",
                "Access",
              ]}
              rows={actors.map((id) => [
                id,
                accounts[id].balance,
                accounts[id].exposure,
                accounts[id].excluded ? "Excluded" : "Active",
              ])}
            />
          </>
        )}
        {view === "Outcomes & disputes" && (
          <>
            {current && (
              <Outcome actor={actor} current={current} submit={submit} />
            )}
            <Records
              title="Settlement history"
              columns={[
                "Market",
                "Event",
                "State",
                "Result",
                "Evidence",
                "Decision",
              ]}
              rows={markets.map((m) => [
                m.id,
                m.event,
                m.status,
                m.side ?? "—",
                [m.source, m.confirmation].filter(Boolean).join(" / ") || "—",
                m.decision ? (
                  <details>
                    <summary>{m.decision}</summary>
                    <p>
                      {m.claimant}: {m.reason}
                    </p>
                    <p>Review: {m.decisionReason}</p>
                  </details>
                ) : (
                  "—"
                ),
              ])}
            />
          </>
        )}
        {view === "Funds & transactions" && (
          <>
            <p role="status">
              Journal:{" "}
              <strong>
                {state.reconciled ? "Reconciled" : "Out of balance"}
              </strong>{" "}
              · Fees {state.fees} pts · Subscriptions {state.subscriptions} pts
            </p>
            <Records
              title="Transaction journal"
              columns={[
                "Entry",
                "Revision",
                "Position",
                "From",
                "To",
                "Points",
                "Memo",
              ]}
              rows={journal.map((j, i) => [
                i + 1,
                j.version,
                j.position ?? "—",
                j.from,
                j.to,
                j.amount,
                j.memo,
              ])}
            />
          </>
        )}
        {view === "Trust & marketplace" && (
          <>
            <article>
              <h3>Participant {actor} · Trust Center</h3>
              {account.excluded ? (
                <p>Self-exclusion active.</p>
              ) : (
                <details key={actor}>
                  <summary>Self-exclusion</summary>
                  <p>
                    Block future offers by participant {actor}. This cannot be
                    undone here.
                  </p>
                  <button onClick={() => submit({ type: "exclude", actor })}>
                    Exclude {actor}
                  </button>
                </details>
              )}
            </article>
            <article>
              <h3>MAX Marketplace · Premium</h3>
              <p>Paper membership · 500 points</p>
              {state.receipts
                .filter((r) => r.actor === actor)
                .map((r) => (
                  <p key={r.instruction}>
                    {r.provider} #{r.instruction} · {r.status} · {r.amount}{" "}
                    points
                  </p>
                ))}
              {!account.premium && !account.excluded && (
                <button
                  onClick={() =>
                    submit({ type: "subscribe", actor, simulateDecline: true })
                  }
                >
                  Simulate provider decline
                </button>
              )}
              {account.premium ? (
                <strong>Subscribed</strong>
              ) : (
                <button
                  disabled={account.excluded}
                  onClick={() => submit({ type: "subscribe", actor })}
                >
                  Subscribe as {actor}
                </button>
              )}
            </article>
          </>
        )}
      </fieldset>
    </section>
  );
}
