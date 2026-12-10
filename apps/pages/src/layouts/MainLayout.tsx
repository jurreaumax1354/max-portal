import { useLayoutEffect, useRef } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { Sidebar } from "../components/Sidebar";
import { Header } from "../components/Header";
export function MainLayout() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const previous = useRef<{ pathname: string; hash: string } | null>(null);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = { pathname, hash };
    if (from?.pathname === pathname && from.hash === hash) return;
    // Resolve anchors after the outlet renders; leave unanchored history
    // navigation and changes to filters on the same page alone.
    if (hash) {
      let id = hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* Use the original fragment. */ }
      const target = document.getElementById(id);
      if (target) { target.scrollIntoView({ block: "start" }); return; }
    }
    if (from?.pathname !== pathname && navigationType !== "POP") window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);
  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <Header />
        <main id="main-content">
          <Outlet />
        </main>
        <footer className="footer">
          <span>
            Portal-OS1 <span className="muted">/ Governor workspace</span>
          </span>
          <span>Cloudflare edge infrastructure</span>
        </footer>
      </div>
    </div>
  );
}
