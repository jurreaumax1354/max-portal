import { verify } from "node:crypto";

// Caller supplies independently approved pins and a fresh challenge from its
// own issuance ledger. Signature validity alone cannot establish independence.
export function verifyReceipt(bytes, signature, policy) {
  const { publicKey, witness, requestSha256, challenge, issuedAt, now, retainUntil } = policy;
  if (publicKey?.type !== "public" || publicKey.asymmetricKeyType !== "ed25519" ||
      !Buffer.isBuffer(bytes) || !Buffer.isBuffer(signature) ||
      !verify(null, bytes, publicKey, signature)) {
    throw new Error("Invalid witness signature");
  }
  const receipt = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (receipt.version !== "max.witness.receipt.v1" || receipt.status !== "accepted" ||
      typeof witness !== "string" || !witness.trim() || receipt.witness !== witness ||
      typeof challenge !== "string" || !challenge.trim() || receipt.challenge !== challenge ||
      typeof requestSha256 !== "string" || !/^[a-f0-9]{64}$/.test(requestSha256) ||
      receipt.requestSha256 !== requestSha256 ||
      typeof receipt.objectId !== "string" || !receipt.objectId.trim()) {
    throw new Error("Unbound custody receipt");
  }
  // All times are epoch milliseconds.
  if (![issuedAt, now, retainUntil, receipt.acceptedAt, receipt.retainUntil].every(Number.isSafeInteger) ||
      !(issuedAt <= receipt.acceptedAt && receipt.acceptedAt <= now &&
        now < retainUntil && retainUntil <= receipt.retainUntil)) {
    throw new Error("Invalid custody interval");
  }
  return receipt;
}
