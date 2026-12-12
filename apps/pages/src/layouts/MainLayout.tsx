import { useLayoutEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigationType } from "react-router-dom";
import { Sidebar } from "../components/Sidebar";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { BemaxHud } from "../components/bemax/BemaxHud";
import { useGovernor } from "./GovernorLayout";
import { resolveWorkspace } from "../routes/workspaces";
import { PortalRegistry } from "../bemax/routing/registry";

export function MainLayout() {
  const { pathname, search, hash } = useLocation();
  const navigationType = useNavigationType();
  const { role, actorId } = useGovernor();
  const workspace = resolveWorkspace(pathname, search, role);
  const full = workspace?.id === "bemax";
  const [expanded, setExpanded] = useState<boolean>();
  const [desktop, setDesktop] = useState(() => window.matchMedia("(min-width: 1200px)").matches);
  const [opened, setOpened] = useState(full || desktop);
  const previous = useRef<{ pathname: string; hash: string } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const visible = full || (expanded ?? desktop);
  useLayoutEffect(() => {
    const media = window.matchMedia("(min-width: 1200px)");
    const change = () => setDesktop(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => { if (visible) setOpened(true); }, [visible]);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = { pathname, hash };
    if (from?.pathname === pathname && from.hash === hash) return;
    // Preserve direct links to workspace sections and browser history restoration.
    if (hash) {
      let id = hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* Use the original fragment. */ }
      const target = document.getElementById(id);
      if (target) { target.scrollIntoView({ block: "start" }); return; }
    }
    if (from?.pathname !== pathname && navigationType !== "POP") window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);

  function openCompanion() {
    setExpanded(true);
    requestAnimationFrame(() => panel.current?.focus());
  }

  function closeCompanion() {
    setExpanded(false);
    toggle.current?.focus();
  }

  return (
    <div className="app portal-shell">
      <Sidebar />
      <div className="main portal-main">
        <Header group={workspace?.group ?? "Workspace"} title={workspace?.label ?? "Portal-OS1"} companion={
          full ? null : <button ref={toggle} type="button" className="portal-companion-toggle"
            aria-expanded={visible} aria-controls="portal-companion" onClick={visible ? closeCompanion : openCompanion}>
            <Icon name="spark" size={16} />{visible ? "Hide BE-MAX" : "Ask BE-MAX"}
          </button>
        } />
        <div className="portal-content" data-companion={visible ? (full ? "full" : "open") : "closed"}>
          <main id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
          <aside ref={panel} id="portal-companion" className="portal-companion" aria-label="BE-MAX intelligence companion"
            tabIndex={-1} hidden={!visible} onKeyDown={(event) => {
              if (event.key === "Escape" && !full && !event.defaultPrevented) closeCompanion();
            }}>
            {!full && <div className="portal-companion__actions">
              <Link to={PortalRegistry.bemax.path} className="button"><Icon name="external" size={15} />Open intelligence workspace</Link>
              <button type="button" onClick={closeCompanion} aria-label="Collapse BE-MAX">Hide</button>
            </div>}
            {opened && <BemaxHud key={actorId} workspace={workspace?.label} inPortal />}
          </aside>
        </div>
      </div>
    </div>
  );
}
