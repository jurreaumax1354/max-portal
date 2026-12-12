import { useEffect, useRef } from "react";
import { useGovernor } from "../layouts/GovernorLayout";
import { Link, useLocation } from "react-router-dom";
import { canShowWorkspace, resolveWorkspace, workspaceGroups } from "../routes/workspaces";
import { Icon } from "./Icon";

export function Sidebar() {
  const { role, setToken } = useGovernor();
  const { pathname, search } = useLocation();
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 761px)");
    const sync = () => { if (disclosure.current) disclosure.current.open = desktop.matches; };
    sync();
    desktop.addEventListener("change", sync);
    return () => desktop.removeEventListener("change", sync);
  }, []);
  const active = resolveWorkspace(pathname, search, role);

  return (
    <aside className="sidebar portal-nav">
      <Link className="brand" to="/" aria-label="Portal OS1 home">
        <span className="portal-mark" aria-hidden="true"><i /><i /><i /></span>
        <span>PORTAL<span className="brand-os">OS1</span></span>
      </Link>
      <details ref={disclosure} className="portal-nav__disclosure">
        <summary>Workspace navigation</summary>
        <nav aria-label="Main navigation">
          {workspaceGroups.map(({ label, tone, items }) => (
            <section key={label} className="portal-nav__group" aria-label={label} data-tone={tone}>
              <h2>{label}</h2>
              {items.filter((item) => canShowWorkspace(item, role)).map(({ id, to, icon, label }) => (
                <Link key={id} to={to} className={active?.id === id ? "active" : undefined} aria-current={active?.id === id ? "page" : undefined} onClick={(event) => {
                  if (!window.matchMedia("(max-width: 760px)").matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  if (disclosure.current) disclosure.current.open = false;
                  requestAnimationFrame(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
                }}>
                  <Icon name={icon} size={16} />{label}
                </Link>
              ))}
            </section>
          ))}
        </nav>
        <div className="portal-nav__account"><span>Staff role: {role}</span><button type="button" onClick={() => setToken("")}>Sign out</button></div>
      </details>
    </aside>
  );
}
