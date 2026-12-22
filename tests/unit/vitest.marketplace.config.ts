// These suites require Node SQLite or the checkout filesystem, unavailable in workerd.
export default {
  test: { include: [
    "tests/unit/commerce-exceptions.spec.ts",
    "tests/unit/market-advancement.spec.ts",
    "tests/unit/notification-outbox.spec.ts",
    "tests/unit/sports/report-delivery.test.ts",
    "tests/unit/marketplace-operations.spec.ts",
  ] },
};
