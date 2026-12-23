// Mount only as a private BRAINTREE_SANDBOX binding. The host supplies the
// approved Braintree server SDK, never a live Gateway or a client-selected URL.
export function sandboxBridge(sdk, config) {
  const { merchantId, publicKey, privateKey, merchantAccountId } = config;
  if (
    !sdk.Environment.Sandbox ||
    ![merchantId, publicKey, privateKey, merchantAccountId].every(
      (v) => typeof v === "string" && v,
    )
  )
    throw Error("Sandbox configuration incomplete");
  const gateway = new sdk.BraintreeGateway({
    environment: sdk.Environment.Sandbox,
    merchantId,
    publicKey,
    privateKey,
  });
  const transaction = (t) => {
    if (!t || t.merchantAccountId !== merchantAccountId || !t.id) throw Error();
    const {
      id,
      amount,
      orderId,
      type,
      status,
      currencyIsoCode,
      refundIds,
      refundedTransactionId,
    } = t;
    return {
      id,
      amount,
      orderId,
      type,
      status,
      currencyIsoCode,
      refundIds,
      refundedTransactionId,
      merchantAccountId,
    };
  };
  const read = async (id) => {
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,192}$/.test(id))
      throw Error();
    const result = transaction(await gateway.transaction.find(id));
    if (result.id !== id) throw Error();
    return result;
  };
  const reply = (value) =>
    Response.json(
      { environment: "sandbox", value },
      { headers: { "Cache-Control": "no-store" } },
    );
  return {
    async fetch(request) {
      const op = request.url.match(
        /^https:\/\/braintree\.internal\/sandbox\/(clientToken|sale|find|submitForSettlement|void|refund|parse)$/,
      )?.[1];
      if (
        !op ||
        request.method !== "POST" ||
        request.headers.has("Cookie") ||
        request.headers.has("Authorization")
      )
        return new Response(null, { status: 403 });
      try {
        const input = await request.json();
        if (op === "parse") {
          const { transaction: t } = await gateway.webhookNotification.parse(
            input.signature,
            input.payload,
          );
          return reply({ transaction: { id: transaction(t).id } });
        }
        if (op === "clientToken") {
          if (input !== merchantAccountId) throw Error();
          return reply(
            (await gateway.clientToken.generate({ merchantAccountId }))
              .clientToken,
          );
        }
        if (op === "find") return reply(await read(input));
        let result;
        if (op === "sale") {
          const { amount, orderId, paymentMethodNonce } = input;
          if (
            input.merchantAccountId !== merchantAccountId ||
            !/^\d{1,6}\.\d{2}$/.test(amount) ||
            Number(amount) <= 0 ||
            typeof orderId !== "string" ||
            !/^[a-f0-9-]{36}$/.test(orderId) ||
            typeof paymentMethodNonce !== "string" ||
            !paymentMethodNonce
          )
            throw Error();
          result = await gateway.transaction.sale({
            amount,
            orderId,
            merchantAccountId,
            paymentMethodNonce,
            options: { submitForSettlement: false },
          });
        } else {
          const original = await read(input);
          if (
            original.type !== "sale" ||
            original.currencyIsoCode !== "USD" ||
            original.status !== (op === "refund" ? "settled" : "authorized") ||
            original.refundIds?.length
          )
            throw Error();
          result = await gateway.transaction[op](input);
        }
        return reply({ transaction: transaction(result.transaction) });
      } catch {
        return new Response(null, { status: 502 });
      }
    },
  };
}
