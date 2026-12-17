// Synthetic allocation only. Amounts are integer minor units.
export type Share = { beneficiary: string; units: number };
export function allocate(
  net: number,
  mode: "fixed" | "basis-points",
  shares: readonly Share[],
) {
  if (
    !Number.isSafeInteger(net) ||
    net <= 0 ||
    !["fixed", "basis-points"].includes(mode) ||
    !Array.isArray(shares) ||
    !shares.length ||
    shares.length > 100
  )
    throw Error("Invalid allocation");
  const ids = new Set<string>();
  let weight = 0n;
  const rows = shares.map(({ beneficiary, units }) => {
    if (
      typeof beneficiary !== "string" ||
      !/^[a-z0-9-]{1,64}$/.test(beneficiary) ||
      ids.has(beneficiary) ||
      !Number.isSafeInteger(units) ||
      units <= 0
    )
      throw Error("Invalid or duplicate beneficiary");
    ids.add(beneficiary);
    weight += BigInt(units);
    const product = BigInt(net) * BigInt(units);
    return {
      beneficiary,
      units,
      minor: mode === "fixed" ? units : Number(product / 10000n),
      remainder: product % 10000n,
    };
  });
  if (weight !== BigInt(mode === "fixed" ? net : 10000))
    throw Error("Allocation does not reconcile");
  if (mode === "basis-points") {
    const residual = net - rows.reduce((sum, r) => sum + r.minor, 0);
    rows.sort((a, b) =>
      a.remainder === b.remainder
        ? a.beneficiary < b.beneficiary
          ? -1
          : 1
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
    for (let i = 0; i < residual; i++) rows[i].minor++;
  }
  return rows.map(({ beneficiary, units, minor }) => ({
    beneficiary,
    units,
    minor,
  }));
}
