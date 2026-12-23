import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { type ProjectSummary, getProject, listProjects } from "../api/projects";
import { useGovernor } from "../layouts/GovernorLayout";
import { useApi } from "../hooks/useApi";
import { navigation } from "../routes/launchers";
import { Icon } from "./Icon";
import { Orbit } from "./Orbit";
import { orderProjectSteps } from "../pages/mission-control/components/project-step-order";
import { projectStepStatus } from "./project-status";
import type { SystemHealth } from "../types";

const recent = (signal: AbortSignal) => listProjects(null, signal);
function Tasks({ id }: { id: string }) {
  const { actorId } = useGovernor();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const project = await getProject(id, signal);
      if (project.actor !== actorId || project.id !== id)
        throw new Error("Project unavailable");
      return orderProjectSteps(project.steps, project.dependencies);
    },
    [id, actorId],
  );
  const { data, error, loading, reload } = useApi(load, 30000);
  return (
    <div className="os-tasks">
      {loading && "Loading tasks…"}
      {error && <button onClick={reload}>Tasks unavailable · Retry</button>}
      {!error &&
        data?.map((step) => (
          <div key={step.id}>
            <Icon name="pipeline" size={15} />
            <span>
              {step.name}
              <small>{step.icvId}</small>
              {step.workflowId && (
                <small>Workflow node · {step.workflowId}</small>
              )}
            </span>
            <span>{projectStepStatus(step).label}</span>
          </div>
        ))}
      {!error && data && !data.length && "No recorded tasks"}
      <Link
        to={
          "/portal/mission-control?project=" +
          encodeURIComponent(id) +
          "#projects"
        }
      >
        Open project →
      </Link>
    </div>
  );
}

function ProjectRows() {
  const { actorId } = useGovernor();
  const { data, error, loading, reload } = useApi(recent, 30000);
  const projects = data?.items.filter((project) => project.actor === actorId);
  return (
    <section className="os-box">
      <div className="os-row">
        <h2>My projects</h2>
        <Link to="/portal/mission-control#projects">All projects →</Link>
      </div>
      {loading && <p>Loading projects…</p>}
      {error && <button onClick={reload}>Projects unavailable · Retry</button>}
      {!error && projects && !projects.length && <p>No projects to display.</p>}
      {!error &&
        projects
          ?.slice(0, 4)
          .map((item) => <ProjectRow key={item.id} item={item} />)}
    </section>
  );
}

function ProjectRow({ item }: { item: ProjectSummary }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="os-project"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <Icon name="portfolio" />
        <span>
          {item.name}
          <small>{item.module}</small>
        </span>
        <span className="os-status">{item.status}</span>
        <Icon name="down" size={15} />
      </summary>
      {open && <Tasks id={item.id} />}
    </details>
  );
}

const launch = [
  ["sports", "MAX Sports", "Activity & telemetry", "health"],
  ["games", "MAX Games", "Game workspaces", "controller"],
  ["media", "MAX Media", "Discovery & projects", "media"],
  ["sim", "MAX Sim", "Simulations", "layers"],
  ["marketplace", "Marketplace", "Store operations", "store"],
  ["revenue", "Commerce", "Revenue & reports", "analytics"],
] as const;

export function CommandOverview({
  health,
}: {
  health: ReturnType<typeof useApi<SystemHealth>>;
}) {
  const { role } = useGovernor();
  const entries = navigation(role).flatMap((group) => group.items);
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState("");
  const matches = entries.filter((item) =>
    item.label.toLowerCase().includes(filter.toLowerCase().trim()),
  );
  const governor = role === "Governor";
  return (
    <section className="os-overview">
      <div className="os-hero">
        <Orbit />
        <div className="os-kicker">
          PORTAL-OS1 <span>/</span> {role}
        </div>
        <h1>Command center</h1>
        <div className="os-hero-actions">
          <Link to={governor ? "/portal/mission-control" : "/portal/dashboard"}>
            <Icon name="dashboard" size={16} />
            {governor ? "Mission Control" : "Dashboard"}
          </Link>
          <Link to="/hud">
            Spatial HUD <Icon name="external" size={15} />
          </Link>
        </div>
      </div>
      <section>
        <div className="os-row">
          <h2>MAX ecosystem</h2>
          <button
            type="button"
            onClick={() => setAll(!all)}
            aria-expanded={all}
          >
            {all ? "Quick access" : "All workspaces"}{" "}
            <Icon name={all ? "down" : "arrow"} size={15} />
          </button>
        </div>
        {all ? (
          <div className="os-directory">
            <input
              autoFocus
              type="search"
              aria-label="Filter workspaces"
              placeholder="Filter workspaces…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {!matches.length && <p role="status">No matching workspaces</p>}
            {matches.map((item) => (
              <Link key={item.id} to={item.to}>
                <Icon name={item.icon} />
                {item.label}
              </Link>
            ))}
          </div>
        ) : (
          <div className="os-launch">
            {launch.map(([id, label, description, icon]) => {
              const item = entries.find((entry) => entry.id === id);
              return (
                item && (
                  <Link key={id} to={item.to} className={"os-" + id}>
                    <span>
                      <Icon name={icon} size={20} />
                    </span>
                    <Icon name="external" size={15} />
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </Link>
                )
              );
            })}
          </div>
        )}
      </section>
      {governor && <ProjectRows />}
      <section className="os-box">
        <div className="os-row">
          <h2>System status</h2>
          <Link to="/runtime">Runtime →</Link>
        </div>
        <p>
          {import.meta.env.VITE_BEEMAX_WP003 === "true"
            ? "Synthetic preview"
            : "API connection · deployment unverified"}
          {health.data &&
            " · " + new Date(health.data.sampledAt).toLocaleTimeString()}
        </p>
        {health.loading && "Checking services…"}
        {health.error ? (
          <button onClick={health.reload}>Status unavailable · Retry</button>
        ) : (
          <div className="os-services">
            {health.data?.services.map((service) => (
              <span key={service.name}>
                {service.name} <strong>{service.status}</strong>
              </span>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
