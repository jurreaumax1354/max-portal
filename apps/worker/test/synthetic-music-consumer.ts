// Independent test double for the unavailable MUSIC application. No MAX implementation imports.
type Receipt = { ok: false; error: string } | { ok: true; output: string | null };
export type SyntheticPort = {
  mode: "synthetic-local";
  request(job: string, input: string): Promise<Receipt>;
  result(job: string): Promise<Receipt>;
};

export function syntheticMusic(port: SyntheticPort) {
  const master = {
    reference: "asset-1",
    artist: "fixture-artist",
    recording: "fixture-unreleased-content",
    rights: "fixture-no-distribution",
  };
  return {
    submit: () => port.request("work-1", master.reference),
    check: () => port.result("work-1"),
    catalogue: () => ({ ...master }),
  };
}
