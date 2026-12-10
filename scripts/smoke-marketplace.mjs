const [base, expectedSlug] = process.argv.slice(2);
if (!base || (expectedSlug !== undefined && !/^[a-z0-9-]+$/.test(expectedSlug))) {
  console.error("Usage: node scripts/smoke-marketplace.mjs <origin> [expected-release-slug]");
  process.exit(1);
}

const catalog = (body) => body && Array.isArray(body.items) &&
  (body.nextCursor === null || (Number.isInteger(body.nextCursor) && body.nextCursor > 0));
const checks = [
  { path: "/", contentType: "text/html" },
  ...["products", "games", "apps", "art", "media", "sports", "institute"].map((category) => ({
    path: `/api/${category}?limit=1`, contentType: "application/json", validate: catalog,
  })),
];
if (expectedSlug) {
  checks.push({
    path: `/api/products/${expectedSlug}`,
    contentType: "application/json",
    validate: (body) => body?.slug === expectedSlug && Array.isArray(body.reviews),
  });
}

for (const { path, contentType, validate } of checks) {
  try {
    const response = await fetch(new URL(path, base), {
      headers: { Accept: contentType },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    if (response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== contentType) {
      throw new Error(`expected ${contentType}`);
    }
    if (validate && !validate(await response.json())) throw new Error("unexpected JSON shape");
    console.log(`${path}: OK`);
  } catch (error) {
    console.error(`${path}: ${error.message}`);
    process.exitCode = 1;
  }
}
