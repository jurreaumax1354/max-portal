import { createPreview } from "./marketplace-preview.mjs";

const portal = process.argv[2] === "portal";
if (process.argv.length > 2 && (!portal || process.argv.length !== 3))
  throw new Error("Usage: node scripts/marketplace-local.mjs [portal]");
const port = portal ? 8787 : 8788;
await createPreview(portal, port);
console.log(`Synthetic ${portal ? "Portal" : "Marketplace"} API ready on 127.0.0.1:${port}`);
