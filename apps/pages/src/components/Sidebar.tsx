import { useLayoutEffect, useRef } from "react";
import { useGovernor } from "../layouts/GovernorLayout";
import { Link } from "react-router-dom";
import { navigation } from "../routes/launchers";
import { Mark } from "./Mark";
import { Icon } from "./Icon";

export function Sidebar({ activeId }: { activeId?: string }) {
  const { role, setToken } = useGovernor();
  const disclosure = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    const desktop = window.matchMedia("(min-width: 960px)");
    const sync = () => { if (disclosure.current) disclosure.current.open = desktop.matches; };
    sync();
    desktop.addEventListener("change", sync);
    return () => desktop.removeEventListener("change", sync);
  }, []);

  return (
    <aside className="sidebar portal-nav" aria-label="MAX workspaces">
      <Link className="brand" to="/" aria-label="Portal OS1 home">
        <Mark /><span>MAX <span className="brand-os">OS1</span></span>
      </Link>
      <details ref={disclosure} className="portal-nav__disclosure">
        <summary>Workspace navigation</summary>
        <nav aria-label="Main navigation">
          {navigation(role).map(({ label, items }) => (
            <div key={label} className="portal-nav__group">
              <h2>{label}</h2>
              {items.map(({ id, to, icon, label }) => (
                <Link key={id} to={to} className={activeId === id ? "active" : undefined} aria-current={activeId === id ? "page" : undefined} onClick={(event) => {
                  if (!window.matchMedia("(width < 960px)").matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  if (disclosure.current) disclosure.current.open = false;
                  requestAnimationFrame(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
                }}>
                  <Icon name={id === "bemax" ? "dashboard" : id === "dashboard" ? "analytics" : icon} size={17} />{id === "bemax" ? "Command center" : label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="portal-nav__account"><span>Staff role: {role}</span><button type="button" onClick={() => setToken("")}>Sign out</button></div>
      </details>
    </aside>
  );
}
