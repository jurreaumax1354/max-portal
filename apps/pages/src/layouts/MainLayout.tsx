import { useLayoutEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { Sidebar } from "../components/Sidebar";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { BemaxHud } from "../components/bemax/BemaxHud";
import { useGovernor } from "./GovernorLayout";
import { PublishWorkspaceProject, resolveWorkspaceContext, type SelectedProject } from "../routes/workspace-context";
import { ImmersiveWorkspace } from "../spatial/ImmersiveWorkspace";
import BemaxConsole from "../pages/BemaxConsole";

// Keep in step with the rail breakpoint in portal-shell.css.
const companionRail = "(min-width: 1120px)";

export function MainLayout() {
  const location = useLocation();
  const { pathname, hash, key } = location;
  const navigationType = useNavigationType();
  const { role, actorId } = useGovernor();
  const [project, setProject] = useState<SelectedProject | null>(null);
  const context = resolveWorkspaceContext(location, role, project);
  const { workspace } = context;
  const directConsole = workspace?.id === "bemax";
  const [intelligenceEntry, setIntelligenceEntry] = useState<string | null>(null);
  const inPlace = intelligenceEntry === key;
  const full = directConsole || inPlace;
  const [panelPreference, setPanelPreference] = useState<boolean>();
  const [desktop, setDesktop] = useState(() => window.matchMedia(companionRail).matches);
  const checkpoint = new URLSearchParams(location.search).has("checkpoint");
  const pinned = inPlace || (directConsole && (desktop || checkpoint));
  const visible = pinned || (panelPreference ?? desktop);
  const [opened, setOpened] = useState(visible);
  const previous = useRef<{ pathname: string; hash: string } | null>(null);
  const returnScroll = useRef(0);
  const panel = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const expand = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const media = window.matchMedia(companionRail);
    const change = () => setDesktop(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => { if (visible) setOpened(true); }, [visible]);
  useLayoutEffect(() => {
    if (intelligenceEntry && intelligenceEntry !== key) setIntelligenceEntry(null);
  }, [intelligenceEntry, key]);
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

  // Focus on the opening commit, before keyboard users can move to a child.
  useLayoutEffect(() => {
    if (panelPreference) panel.current?.focus();
  }, [panelPreference]);

  const focusPrompt = useRef(false);
  function focusCommand() {
    const input = document.querySelector<HTMLInputElement>("#bemax-prompt-input");
    if (input && !input.disabled) input.focus();
    else panel.current?.focus();
  }
  useLayoutEffect(() => {
    if (visible && opened && focusPrompt.current) {
      focusPrompt.current = false;
      focusCommand();
    }
  }, [visible, opened]);

  function openCompanion() {
    setPanelPreference(true);
  }

  function closeCompanion() {
    setPanelPreference(false);
    toggle.current?.focus();
  }

  function openIntelligence() {
    returnScroll.current = window.scrollY;
    setIntelligenceEntry(key);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      if (desktop) main.current?.focus({ preventScroll: true });
      else panel.current?.focus();
    });
  }

  function returnToWorkspace() {
    setIntelligenceEntry(null);
    requestAnimationFrame(() => {
      window.scrollTo(0, returnScroll.current);
      (expand.current ?? toggle.current)?.focus();
    });
  }

  return (
    <div className="app portal-shell">
      <Sidebar activeId={workspace?.id} />
      <div className="main portal-main">
        <Header group={workspace?.group ?? "Workspace"} title={workspace?.label ?? "Portal-OS1"} companion={
          inPlace ? <button type="button" className="portal-companion-toggle" onClick={returnToWorkspace}>Return to {workspace?.label ?? "workspace"}</button>
          : pinned ? null
          : <button ref={toggle} type="button" className="portal-companion-toggle"
            aria-expanded={visible} aria-controls="portal-companion" onClick={visible ? closeCompanion : openCompanion}>
            <Icon name="spark" size={16} />{visible ? "Hide BE-MAX" : "Ask BE-MAX"}
          </button>
        } />
        {full && <ImmersiveWorkspace key={actorId} ask={() => {
          if (visible) focusCommand();
          else {
            focusPrompt.current = true;
            openCompanion();
          }
        }} />}
        <div className="portal-content" data-companion={visible ? (full ? "full" : "open") : "closed"}>
          <main ref={main} id="main-content" tabIndex={-1}>
            <div className="portal-outlet" hidden={inPlace}>
              <PublishWorkspaceProject.Provider value={setProject}><Outlet /></PublishWorkspaceProject.Provider>
            </div>
            {inPlace && <BemaxConsole />}
          </main>
          <aside ref={panel} id="portal-companion" className="portal-companion" aria-label="BE-MAX intelligence companion"
            tabIndex={-1} hidden={!visible} onKeyDown={(event) => {
              if (event.key !== "Escape" || event.defaultPrevented) return;
              if (inPlace) returnToWorkspace();
              else if (!pinned) closeCompanion();
            }}>
            {!full && <div className="portal-companion__actions">
              <button ref={expand} type="button" onClick={openIntelligence}><Icon name="expand" size={16} />Open intelligence workspace</button>
              <button type="button" onClick={closeCompanion} aria-label="Collapse BE-MAX">Hide</button>
            </div>}
            {opened && <BemaxHud key={actorId} portalContext={context} />}
          </aside>
        </div>
      </div>
    </div>
  );
}
