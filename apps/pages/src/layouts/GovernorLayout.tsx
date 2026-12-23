import { Orbit } from "../components/Orbit";
import { Mark } from "../components/Mark";
import "../styles/command.css";
import { createContext, useContext, useEffect, useState } from "react";
import { api, revokeStaffSession, setStaffSession, setStaffToken, type ApiError } from "../api/client";
import type { StaffRole as Role } from "../security/RolePolicy";
const GovernorContext = createContext({
  token: "",
  actorId: "",
  role: "Read Only" as Role,
  setToken: (_value: string) => {},
});
export function GovernorLayout({ children }: { children: React.ReactNode }) {
  const disablePortalLogin =
    import.meta.env.VITE_DISABLE_PORTAL_LOGIN === "true" || import.meta.env.DEV;
  const [session, setSession] = useState<{
    token: string;
    id: string;
    role: Role;
  } | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [initialising, setInitialising] = useState(disablePortalLogin);

  useEffect(() => {
    if (disablePortalLogin) {
      setSession({ token: "dev-bypass", id: "dev-bypass", role: "Governor" });
      setStaffToken("dev-bypass");
      setInitialising(false);
    }
  }, [disablePortalLogin]);

  function clearSession() {
    setStaffToken("");
    setSession(null);
  }
  async function signOut() {
    setBusy(true); setError("");
    try { await revokeStaffSession(); clearSession(); }
    catch (cause) { setError(cause instanceof Error ? `Unable to sign out: ${cause.message}` : "Unable to sign out."); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const refreshed = (event: Event) => {
      const token = (event as CustomEvent<{ token: string }>).detail?.token;
      if (token) setSession((current) => current ? { ...current, token } : current);
    };
    window.addEventListener("portal-session-expired", clearSession);
    window.addEventListener("portal-session-refreshed", refreshed);
    return () => { window.removeEventListener("portal-session-expired", clearSession); window.removeEventListener("portal-session-refreshed", refreshed); };
  }, []);
  async function signIn(token: string) {
    setBusy(true);
    setError("");
    try {
      let sessionToken = token;
      try {
        const issued = await api<{ accessToken: string; refreshToken: string; sessionId: string; expiresIn: number }>("/api/auth/login", { method: "POST", body: JSON.stringify({ credential: token }) });
        if (typeof issued.accessToken !== "string" || typeof issued.refreshToken !== "string" || typeof issued.sessionId !== "string" || typeof issued.expiresIn !== "number" || issued.expiresIn <= 0) throw new Error("Invalid staff session response");
        setStaffSession(issued.accessToken, issued.refreshToken, issued.sessionId, issued.expiresIn);
        sessionToken = issued.accessToken;
      } catch (cause) {
        if ((cause as ApiError).code !== "AUTH_NOT_CONFIGURED") throw cause;
        setStaffToken(token);
      }
      const identity = await api<{ id: string; role: Role }>("/api/session");
      setSession({ ...identity, token: sessionToken });
      setDraft("");
    } catch (e) {
      clearSession();
      setError(e instanceof Error ? e.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }
  if (initialising) return <p role="status">Opening workspace…</p>;
  if (!session)
    return (
      <main className="portal-login">
        <section className="panel">
          <div className="os-login-art"><Orbit /></div>
          <div className="eyebrow"><Mark /> MAX ECOSYSTEM</div>
          <h1>Portal-OS1</h1>
          <p>Sign in with your staff access credential to open the command centre.</p>
          <form onSubmit={(e) => { e.preventDefault(); void signIn(draft.trim()); }}>
            <label htmlFor="staff-credential">Access credential</label>
            <input id="staff-credential" type="password" autoComplete="off" required value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          {error && <p className="notice error" role="alert">{error}</p>}
          <p className="muted">Authorised staff only. Access expires when this tab is reloaded.</p>
        </section>
      </main>
    );
  return (
    <GovernorContext.Provider value={{ token: session.token, actorId: session.id, role: session.role, setToken: (token) => { if (token) void signIn(token); else void signOut(); } }}>
      {error && <p className="notice error" role="alert">{error}</p>}
      {children}
    </GovernorContext.Provider>
  );
}
export const useGovernor = () => useContext(GovernorContext);
