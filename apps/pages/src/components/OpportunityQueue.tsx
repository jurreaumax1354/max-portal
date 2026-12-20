import { useState } from "react";
import type {
  Opportunity,
  Stage,
} from "../../../../icvs/mmos/marketplace-interest";

type Save = (
  id: string,
  version: number,
  stage: Stage,
  team: string,
  note: string,
) => Promise<void>;
export function OpportunityQueue({
  items,
  save,
}: {
  items: Opportunity[];
  save: Save;
}) {
  const open = items.filter(
    (item) => !["closed", "withdrawn"].includes(item.history.at(-1)!.stage),
  );
  return (
    <section>
      <h2 style={{ color: "inherit", marginBlock: "1rem" }}>Opportunities · {open.length} unresolved on this page</h2>
      {items.map((item) => (
        <Case
          key={item.id + ":" + item.history.length}
          item={item}
          save={save}
        />
      ))}
    </section>
  );
}

function Case({ item, save }: { item: Opportunity; save: Save }) {
  const last = item.history.at(-1)!;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Stage>(
    (
      {
        received: "assessed",
        assessed: "routed",
        routed: "follow-up",
        "follow-up": "follow-up",
        closed: "closed",
        withdrawn: "withdrawn",
      } as const
    )[last.stage],
  );
  return (
    <article className="panel" style={{ overflowWrap: "anywhere" }}>
      <h3>
        {item.listing.title} · v{item.listing.revision} · {item.submission.kind}
      </h3>
      <p>
        Reference {item.id} · Customer {item.customerId}
      </p>
      <blockquote>{item.submission.message}</blockquote>
      <ol>
        {item.history.map((entry, i) => (
          <li key={i}>
            {entry.at} · {entry.actor} · {entry.team} · {entry.stage}{" "}
            {entry.note}
          </li>
        ))}
      </ol>
      {last.stage !== "closed" && last.stage !== "withdrawn" && (
        <form style={{display:"grid",gap:"0.75rem"}}
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setBusy(true);
            setFailed(false);
            try {
              await save(
                item.id,
                item.history.length,
                stage,
                String(data.get("team") ?? last.team),
                String(data.get("note")),
              );
            } catch {
              setFailed(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Next status{" "}
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as Stage)}
            >
              {(last.stage === "follow-up"
                ? ["follow-up", "routed", "closed"]
                : [stage]
              ).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          {stage === "routed" && (
            <label>
              Route to{" "}
              <select name="team" defaultValue="MAX-COMMERCE">
                <option>MAX-COMMERCE</option>
                <option>MAX-ART</option>
              </select>
            </label>
          )}
          <label>
            Activity note <textarea style={{display:"block",width:"100%",boxSizing:"border-box"}} name="note" required maxLength={1000} />
          </label>
          <button disabled={busy}>Record activity</button>
          {failed && (
            <p role="alert">
              Could not save. Check the note and refresh the opportunity.
            </p>
          )}
        </form>
      )}
    </article>
  );
}
