import { useState } from "react";
import { BemaxLogoCanvas } from "../components/BemaxLogoCanvas";
import { TelemetryStatsPanel } from "../components/TelemetryStatsPanel";
import Dashboard from "./Dashboard";

export default function PortalDashboard() {
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  return (
    <>
      <Dashboard />
      <details className="panel telemetry-panel portal-diagnostics" aria-labelledby="telemetry-title" onToggle={(event) => setDiagnosticsOpen(event.currentTarget.open)}>
        <summary id="telemetry-title">Substrate diagnostics</summary>
        <header className="telemetry-heading">
          <div>
            <div className="eyebrow">PORTAL-OS1 / STAFF TELEMETRY</div>
            <h2>Substrate Signal Matrix</h2>
            <p>Sovereign Edge Microkernel &amp; Invariant Substrate Status</p>
          </div>
          <span className="telemetry-invariant">INVARIANT: I a gainst I</span>
        </header>
        <div className="telemetry-grid">
          {diagnosticsOpen && <BemaxLogoCanvas width="100%" height="360px" />}
        </div>
        {diagnosticsOpen && <TelemetryStatsPanel />}
      </details>
    </>
  );
}
