import { generateKeyPairSync, sign } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { verifyReceipt } from "./receipt.mjs";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const pins = { witness: "fixture", challenge: "local", requestSha256: "a".repeat(64) };
const policy = { ...pins, publicKey, issuedAt: 10, now: 20, retainUntil: 30 };
const payload = { ...pins, version: "max.witness.receipt.v1", status: "accepted",
  objectId: "test", acceptedAt: 12, retainUntil: 35 };
const bytes = Buffer.from(JSON.stringify(payload));
const signature = sign(null, bytes, privateKey);

test("synthetic pinned key accepts only original signed bytes", () => {
  assert.deepEqual(verifyReceipt(bytes, signature, policy), payload);
  assert.throws(() => verifyReceipt(Buffer.concat([bytes, Buffer.from(" ")]), signature, policy), /signature/);
  assert.throws(() => verifyReceipt(bytes, signature, {
    ...policy, publicKey: generateKeyPairSync("ed25519").publicKey,
  }), /signature/);
});

test("even valid signatures must satisfy request binding and time policy", () => {
  for (const override of [{ witness: "other" }, { challenge: "old" }, { status: "pending" },
    { requestSha256: "b".repeat(64) }, { objectId: null }, { acceptedAt: 9 },
    { acceptedAt: 21 }, { retainUntil: 29 }]) {
    const altered = Buffer.from(JSON.stringify({ ...payload, ...override }));
    assert.throws(() => verifyReceipt(altered, sign(null, altered, privateKey), policy), /custody/);
  }
});
