// Run handler tests with fixtures only; loading the Worker pool would provision D1.
export default { test: { include: ["tests/unit/chess-permission-local.test.ts"] } };
