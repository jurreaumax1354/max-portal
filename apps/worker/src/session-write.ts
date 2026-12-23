import type { Env } from "./types.js";
// Bind the optional session ID twice, then the owner. Opaque credentials do not
// represent revocable sessions. JWT-backed writes must still own a live session.
export const liveWriter = `(? IS NULL OR EXISTS (SELECT 1 FROM staff_sessions
  WHERE id=? AND user_id=? AND revoked_at IS NULL
    AND expires_at>(julianday('now')-2440587.5)*86400000))`;
export class SessionEnded extends Error {}

export function allowsUnboundFixture(env: Env) {
  const modes = [env.ENV,env.ENVIRONMENT].filter(Boolean);
  return modes.length > 0 && modes.every(mode => ["test","development"].includes(mode!.toLowerCase()));
}

// Same bindings as liveWriter, with a Governor role check at mutation time.
export const liveGovernor = `(? IS NULL OR EXISTS (SELECT 1 FROM staff_sessions auth WHERE auth.id=? AND auth.user_id=?
  AND auth.role='Governor' AND auth.revoked_at IS NULL AND auth.expires_at>(julianday('now')-2440587.5)*86400000))`;
