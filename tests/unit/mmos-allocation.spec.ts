import { expect, it } from "vitest";
import { checkAllocation } from "../../icvs/mmos/allocation";
const payout = {
  id: "p",
  currency: "USD",
  minor: 900,
  makerPerson: "a",
  reviewerPerson: "b",
};
const first = {
  orderId: "1",
  settlementId: "s1",
  payoutId: "p",
  currency: "USD",
  minor: 500,
};
const second = { ...first, orderId: "2", settlementId: "s2", minor: 400 };
it("balances multiple synthetic settlements without attesting custody or bank settlement", () => {
  expect(checkAllocation(payout, [first, second])).toEqual({
    allocated: 900,
    bankConfirmed: false,
    personAttestation: "unverified",
  });
  expect(() =>
    checkAllocation({ ...payout, reviewerPerson: "a " }, [first, second]),
  ).toThrow();
  for (const update of [
    { orderId: "1" },
    { settlementId: "s1" },
    { minor: 401 },
    { currency: "EUR" },
    { payoutId: "other" },
  ])
    expect(() =>
      checkAllocation(payout, [first, { ...second, ...update }]),
    ).toThrow();
});
