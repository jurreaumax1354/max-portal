// Local Vite preview fixtures; these are never returned by the production Worker.
const items = [
  { id: "sample-sports-field-notes", slug: "sample-sports-field-notes", title: "Sample: Field Notes", summary: "Explore an imagined season of stories and highlights.", type: "sport", priceMinor: 0, currency: "USD", creatorName: "Sample Sports Studio", creatorSlug: "sample-sports-studio", previewOnly: true },
  { id: "sample-sports-playbook", slug: "sample-sports-playbook", title: "Sample: The Playbook", summary: "A sample collection of ideas for fans and players.", type: "sport", priceMinor: 0, currency: "USD", creatorName: "Sample Sports Studio", creatorSlug: "sample-sports-studio", previewOnly: true },
];

export function previewSports(path: string): unknown | undefined {
  const url = new URL(path, "http://localhost");
  if (url.pathname === "/api/sports") {
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    const cursor = Number(url.searchParams.get("cursor") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 24);
    if (!Number.isInteger(cursor) || cursor < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100 || query.length > 100) return undefined;
    const found = items.filter(item => `${item.title} ${item.summary}`.toLowerCase().includes(query));
    return { items: found.slice(cursor, cursor + limit), nextCursor: cursor + limit < found.length ? cursor + limit : null };
  }
  const item = items.find(entry => url.pathname === `/api/products/${entry.slug}`);
  if (item) return { ...item, reviews: [{ name: "Sample reviewer", rating: 5, body: "Sample review for the local preview." }] };
  if (url.pathname === "/api/creators/sample-sports-studio") return { name: "Sample Sports Studio", slug: "sample-sports-studio", bio: "A sample creator profile for the local preview.", items };
  return undefined;
}
