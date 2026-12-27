import { declaredSource } from "./source-contract";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useGovernor } from "../layouts/GovernorLayout";
import { rolePolicy } from "../security/RolePolicy";
import type { ModuleManifest } from "../types/module";

const sources = [
  "MAX-SIM",
  "MAX-PHYSICS",
  "MAX-RENDER",
  "MAX-VIRTUAL",
  "MAX-REALITY",
  "MVE",
];
const load = (signal: AbortSignal) =>
  api<ModuleManifest[]>("/api/modules", { signal });

/** Catalog evidence only. A module declaration does not grant access to telemetry. */
export function ComponentSources() {
  const { role } = useGovernor();
  const { canViewModule } = rolePolicy(role);
  const { data, loading, error, reload } = useApi(load);
  return (
    <section aria-label="Component sources">
      <h2>Portal-OS1 · Component sources</h2>
      <p>
        These declarations describe dependencies, not current service health.
      </p>
      {loading ? (
        <p role="status">Reading module catalog…</p>
      ) : error || !Array.isArray(data) ? (
        <p role="alert">UNAVAILABLE · Cannot verify the catalog.</p>
      ) : (
        sources.filter(canViewModule).map((id) => {
          const entry = declaredSource(data, id);
          return (
            <article key={id}>
              <h3>{id}</h3>
              {!entry ? (
                <p>UNAVAILABLE · No unique registration in this catalog.</p>
              ) : (
                <>
                  <p>
                    {entry.availability === "PLANNED"
                      ? "CONCEPTUAL · Planned"
                      : "Catalog entry only"}{" "}
                    · {entry.description}
                  </p>
                  <p>Owners: {entry.owners.join(", ") || "Not registered"}</p>
                  <p>
                    Dependencies:{" "}
                    {entry.dependencies.join(", ") || "None declared"}
                  </p>
                </>
              )}
            </article>
          );
        })
      )}
      <button type="button" onClick={reload}>
        Refresh sources
      </button>{" "}
      <Link to="/beemax/modules">Module catalog</Link>
    </section>
  );
}
