import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import Revenue from "../../apps/pages/src/pages/Revenue";

vi.mock("../../apps/pages/src/hooks/useApi", () => ({
  useApi: () => ({
    data: {
      currencies: [
        { currency: "CAD", paidMinor: 1200, refundedMinor: 0, paidOrders: 1 },
      ],
      reportedMonthlyUsd: 500,
      sampledAt: "2026-01-01T00:00:00Z",
    },
    reload: vi.fn(),
  }),
}));
it("renders reporting, unsupported financial states, authority, and inspectable synthetic evidence separately", () => {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("No network permitted"));
  try {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Revenue />
      </MemoryRouter>,
    );
    expect(html).toContain("<h2>Marketplace order-status totals</h2>");
    expect(html).toContain("<h2>Reported monthly portfolio figure</h2>");
    expect(html).toContain("<dt>Settlement evidence</dt><dd>Not verified.");
    expect(html).toContain("<dt>Recognized revenue</dt><dd>Not verified.");
    expect(html).toContain("<dt>Available cash</dt><dd>Not available.");
    expect(html).toContain("Reported amounts grant no permission to spend.");
    expect(html).toContain("Exception count:");
    expect(html).toContain("Order reconciliation · synthetic evidence");
    expect(html).toContain("Exceptions: 3");
    expect(html).toContain("settlement · INCOMPLETE");
    expect(html).toContain("line-21");
    expect(html).toContain("<dt>Expected</dt>");
    expect(html).toContain("rehearsal-order");
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
  }
});
