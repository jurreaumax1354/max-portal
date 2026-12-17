import { activeDistricts, defaultPose, type DistrictId, type WorldPose } from "./districts";

const key = "max-world-visit-v1";
type WorldVisit = { pose: WorldPose; last: DistrictId | null; show3D: boolean };
const vector = (value: unknown): value is WorldPose["position"] =>
  Array.isArray(value) && value.length === 3 && value.every(n => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 100);

export function readVisit(): WorldVisit {
  const fallback = { pose: defaultPose, last: null, show3D: false };
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!stored) return fallback;
    const position: unknown = stored.pose?.position;
    const target: unknown = stored.pose?.target;
    const pose = vector(position) && vector(target) && Math.hypot(...target) <= 10
      ? { position, target } : defaultPose;
    const offset = Math.hypot(...pose.position.map((component, i) => component - pose.target[i]!));
    return {
      pose: offset >= 7 && offset <= 37 ? pose : defaultPose,
      last: activeDistricts.find(item => item.id === stored.last)?.id ?? null,
      show3D: stored.show3D === true,
    };
  } catch { return fallback; }
}

export function saveVisit(visit: WorldVisit) {
  try { sessionStorage.setItem(key, JSON.stringify(visit)); }
  catch { /* Continue with the in-memory visit when storage is unavailable. */ }
}
