import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import {
  findDiscoveredCapability,
  MAX_ECOSYSTEM_CONTRACT,
  negotiateEcosystemVersion,
  type EcosystemDiscoveryResponse,
  type EcosystemVersionSupport,
} from "../index.js";

const directory = new URL("../../contracts/ecosystem/v1/", import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, directory), "utf8"));
const schema = read("schema.json");
const fixtures: Array<{ name: string; schema: string; valid: boolean; value: unknown }> = read("fixtures.json");
const validator = new Ajv2020().addSchema(schema);

describe("ecosystem v1 wire contracts", () => {
  it.each(fixtures)("$name ($schema)", ({ schema: name, value, valid }) => {
    const check = validator.getSchema(`${schema.$id}#/$defs/${name}`);
    if (!check) throw new Error(`Unknown schema: ${name}`);
    expect(check(value), JSON.stringify(check.errors)).toBe(valid);
    const decoded = JSON.parse(JSON.stringify(value));
    expect(decoded).toEqual(value);
    expect(check(decoded)).toBe(valid);
  });

  it("exports bindings generated from the wire schema", () => {
    const generator = new URL("../../scripts/generate-ecosystem-types.mjs", import.meta.url);
    execFileSync(process.execPath, [fileURLToPath(generator), "--check"]);
  });
});

const v1 = MAX_ECOSYSTEM_CONTRACT.version;
const offer = (...versions: EcosystemVersionSupport["versions"]): EcosystemVersionSupport => ({
  contractId: MAX_ECOSYSTEM_CONTRACT.id,
  versions,
});

describe("ecosystem interoperability", () => {
  it("selects the highest exact shared version and preserves provider deprecation", () => {
    const shared = { ...v1, minor: 2, patch: 1 };
    const deprecation = { since: 10, sunset: 100 };
    const requested = offer({ version: shared }, { version: v1 }, { version: { ...shared, patch: 2 } });
    const supported = offer({ version: v1 }, { version: shared, deprecation }, { version: { ...v1, major: 2 } });
    expect(negotiateEcosystemVersion(requested, supported)).toEqual({
      status: "compatible", contractId: MAX_ECOSYSTEM_CONTRACT.id, selected: { version: shared, deprecation },
    });
  });

  it("fails closed for different contracts, no common version, and ambiguous offers", () => {
    const request = offer({ version: v1 });
    expect(negotiateEcosystemVersion(request, { ...request, contractId: "other" }))
      .toMatchObject({ status: "unsupported", reason: "different-contract" });
    for (const version of [{ ...v1, major: 2 }, { ...v1, minor: 1 }, { ...v1, patch: 1 }]) {
      expect(negotiateEcosystemVersion(request, offer({ version })))
        .toMatchObject({ status: "unsupported", reason: "no-common-version" });
    }
    expect(negotiateEcosystemVersion(request, offer({ version: v1 }, { version: v1, deprecation: { since: 1 } })))
      .toMatchObject({ status: "unsupported", reason: "invalid-offer" });
  });

  it("finds metadata only and gives no fallback for unknown or ambiguous capabilities", () => {
    const page = fixtures.find(({ name }) => name === "discovery response")!.value as EcosystemDiscoveryResponse;
    const capability = page.entries[0]!.capabilities![0]!;
    expect(page.effect).toBe("metadata-only");
    expect(findDiscoveredCapability(page, capability)?.requiredScopes).toEqual(capability.requiredScopes);
    expect(findDiscoveredCapability(page, { ...capability, id: "unknown" })).toBeUndefined();
    expect(findDiscoveredCapability(page, { ...capability, version: { ...v1, major: 2 } })).toBeUndefined();
    expect(findDiscoveredCapability({ ...page, entries: [...page.entries, ...page.entries] }, capability)).toBeUndefined();
  });
});
