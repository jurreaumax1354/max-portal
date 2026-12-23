import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { AsyncState } from "../../components/AsyncState";
import { useApi } from "../../hooks/useApi";
import type { RegistrySnapshot } from "./types";
import { CommandBar } from "./components/CommandBar";
import { MiiPanel } from "./components/MiiPanel";
import { EcosystemOverview } from "./components/EcosystemOverview";
import { ModuleStatusPanel } from "./components/ModuleStatusPanel";
import { ICVStatusPanel } from "./components/ICVStatusPanel";
import { ProjectPanel } from "./components/ProjectPanel";
import { WorkflowPanel } from "./components/WorkflowPanel";
import { HistoricalWorkflowPanel } from "./components/HistoricalWorkflowPanel";
import { DeclaredTopologyPanel } from "./components/DeclaredTopologyPanel";
import { GovernancePanel } from "./components/GovernancePanel";
import { ActivityFeed } from "./components/ActivityFeed";
import { SystemMetricsPanel } from "./components/SystemMetricsPanel";
import "./mission-control.css";
const load = (signal: AbortSignal) => api<RegistrySnapshot>("/api/registries", { signal });
export default function MissionControlPage() {
  const registries = useApi(load, 30000);
  return <section className="page-shell"><div className="page-heading"><div><div className="eyebrow">PORTAL-OS1</div><h1>Mission Control</h1></div></div>
    <EcosystemOverview />
    <section className="panel mission-workspaces" aria-labelledby="mission-workspaces-title">
      <div><h2 id="mission-workspaces-title">Ecosystem workspaces</h2><p>Open your tools and domain workspaces.</p></div>
      <nav className="mission-workspace-links" aria-label="Ecosystem workspaces">
        <Link to="/portal/bemax">BEEMAX <span aria-hidden="true">↗</span></Link>
        <Link to="/portal/domains/max-sports">MAX-SPORTS <span aria-hidden="true">↗</span></Link>
        <Link to="/portal/domains/max-games">MAX-GAMES <span aria-hidden="true">↗</span></Link>
        <Link to="/portal/max-sim">MAX-SIM <span aria-hidden="true">↗</span></Link>
        <Link to="/portal/marketplace">Marketplace <span aria-hidden="true">↗</span></Link>
        <Link to="/portal/ecosystem">MAX Universe <span aria-hidden="true">↗</span></Link>
        <Link to="/governance">Governance <span aria-hidden="true">↗</span></Link>
      </nav>
    </section>
    <AsyncState {...registries} retry={registries.reload} />
    <MiiPanel />
    <div className="mission-grid mission-command-grid">
      <DeclaredTopologyPanel topology={registries.data?.topology} />
      <CommandBar />
      {registries.data ? <ICVStatusPanel icvs={registries.data.icvs} id="icvs" /> : <section className="panel" id="icvs"><h2>ICV status</h2><p>Registry unavailable or loading.</p></section>}
    </div>
    {registries.data && <ModuleStatusPanel modules={registries.data.modules} />}
    <ProjectPanel />
    <WorkflowPanel workflows={registries.data?.workflows} /><HistoricalWorkflowPanel /><ActivityFeed />
    <div className="mission-grid"><GovernancePanel /><SystemMetricsPanel /><section className="panel"><h2>Security &amp; audit</h2><p>Review recorded access failures.</p><Link to="/governor/security">Open security center</Link></section></div>
  </section>;
}
