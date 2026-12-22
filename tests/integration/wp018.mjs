// Run directly with Node from repository root. No Wrangler config or hosted bindings.
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const market = "http://localhost:4181",
  portal = "http://127.0.0.1:4182";
const staff = "synthetic-wp018-governor",
  customer = "a".repeat(64),
  other = "b".repeat(64);
let outbound = 0;
async function worker(name, entry, origin, bindings) {
  const { outputFiles } = await build({
    entryPoints: ["apps/worker/src/" + entry + ".ts"],
    bundle: true,
    write: false,
    format: "esm",
    external: ["cloudflare:*"],
    target: "es2022",
  });
  return {
    name,
    serviceBindings:
      name === "market" && process.argv[2] !== "serve"
        ? {
            PAYMENTS: () => {
              outbound++;
              return new Response(null, { status: 403 });
            },
          }
        : {},
    modules: true,
    script: outputFiles[0].text,
    compatibilityDate: "2026-04-01",
    d1Databases: { DB: "local-wp018" },
    outboundService: () => {
      outbound++;
      return new Response(null, { status: 403 });
    },
    bindings: { ENVIRONMENT: "staging", ALLOWED_ORIGINS: origin, ...bindings },
  };
}
const mf = new Miniflare(
  convertV4MiniflareOptions({
    cf: false,
    workers: [
      await worker("market", "marketplace-worker", market, {
        MARKETPLACE_ORIGIN:
          process.argv[2] === "serve" ? market : "https://market.test",
      }),
      await worker("portal", "index", portal, {
        GOVERNOR_API_TOKEN: staff,
        STAFF_CREDENTIALS: JSON.stringify([
          {
            id: "operator",
            role: "Operator",
            tokenSha256: hash("test-operator"),
          },
        ]),
      }),
    ],
  }),
);
try {
  const db = await mf.getD1Database("DB", "market");
  const migrations = await readD1Migrations("./apps/worker/d1/migrations");
  for (const m of migrations)
    await db.batch(m.queries.map((q) => db.prepare(q)));
  console.log(
    "Fresh shared disposable D1",
    migrations.length,
    migrations.at(-1).name,
  );
  for (const [table, columns] of Object.entries({
    listing_revisions:
      "listing_id revision source submission_id title summary category price_minor currency attribution source_digest media_id media_digest derivative publisher published_at",
    listing_events: "listing_id revision actor event at",
    public_media: "media_id media_digest derivative",
    opportunities:
      "id customer_id listing_id revision request_key submission team created_at",
    opportunity_activity: "opportunity_id version stage team actor note at",
  })) {
    const names = (
      await db.prepare("PRAGMA table_info(marketplace_" + table + ")").all()
    ).results.map((x) => x.name);
    assert.equal(names.join(" "), columns);
    console.log(table, columns);
  }
  for (const [id, key] of [
    ["sample", customer],
    ["other", other],
  ]) {
    await db
      .prepare(
        "INSERT INTO customer_accounts(id,identity_subject,name) VALUES(?,?,?)",
      )
      .bind(id, id, id)
      .run();
    await db
      .prepare(
        "INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES(?,?,?)",
      )
      .bind(hash(key), id, Date.now() + 3600000)
      .run();
  }
  const storefront = await mf.getWorker("market"),
    office = await mf.getWorker("portal");
  if (process.argv[2] === "serve") {
    // Serve the built apps on separate loopback hosts. Only a synthetic customer is seeded.
    for (const [origin, worker, dir] of [
      [market, storefront, "marketplace"],
      [portal, office, "pages"],
    ]) {
      const target = new URL(origin);
      createServer(async (req, res) => {
        try {
          if (req.headers.host !== target.host) {
            res.writeHead(403).end();
            return;
          }
          const path = new URL(req.url, origin).pathname;
          if (path.startsWith("/api/")) {
            const data = [];
            for await (const part of req) data.push(part);
            const headers = new Headers(req.headers);
            for (const name of [
              "host",
              "connection",
              "content-length",
              "accept-encoding",
              "transfer-encoding",
            ])
              headers.delete(name);
            const response = await worker.fetch(origin + req.url, {
              method: req.method,
              headers,
              body: data.length ? Buffer.concat(data) : undefined,
            });
            console.log(dir, req.method, path, response.status);
            res
              .writeHead(response.status, Object.fromEntries(response.headers))
              .end(Buffer.from(await response.arrayBuffer()));
            return;
          }
          const file = /^\/assets\/[\w.-]+$/.test(path) ? path : "/index.html";
          const content = await readFile("apps/" + dir + "/dist" + file);
          if (origin === market && file === "/index.html")
            res.setHeader(
              "Set-Cookie",
              "max_session=" + customer + "; HttpOnly; SameSite=Strict; Path=/",
            );
          res.setHeader(
            "Content-Type",
            file.endsWith(".js")
              ? "text/javascript"
              : file.endsWith(".css")
                ? "text/css"
                : file.endsWith(".html")
                  ? "text/html"
                  : "application/octet-stream",
          );
          res.setHeader(
            "Content-Security-Policy",
            "connect-src 'self'; img-src 'self' blob: data:; font-src 'self' data:",
          );
          res.end(content);
        } catch {
          res.writeHead(500).end();
        }
      }).listen(Number(target.port), "127.0.0.1");
    }
    await new Promise((resolve) => process.once("SIGTERM", resolve));
    process.exit(0);
  }
  const root = "/api/marketplace/",
    list = root + "listings",
    queue = root + "opportunities",
    interest = root + "interests",
    owner = root + "owner-submissions";
  async function call(
    isStaff,
    path,
    body,
    status = 200,
    auth = isStaff ? staff : customer,
  ) {
    const origin = isStaff ? portal : market;
    const response = await (isStaff ? office : storefront).fetch(
      origin + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
          ...(typeof auth === "object"
            ? auth
            : isStaff
              ? { Authorization: "Bearer " + auth }
              : { Cookie: "max_session=" + auth }),
        },
        body: JSON.stringify(body),
      },
    );
    const image = response.headers.get("content-type")?.includes("image/png");
    const content = image
      ? Buffer.from(await response.arrayBuffer())
      : await response.text();
    assert.equal(
      response.status,
      status,
      path + " " + String(content).slice(0, 200),
    );
    console.log(
      isStaff ? "Portal" : "Marketplace",
      body ? "POST" : "GET",
      path,
      status,
    );
    return image ? content : JSON.parse(content);
  }
  const p = (...args) => call(true, ...args),
    c = (...args) => call(false, ...args);
  await p(queue, undefined, 401, { Cookie: "max_session=" + customer });
  await p(queue, undefined, 403, "test-operator");
  await c(interest, undefined, 401, { Authorization: "Bearer " + staff });
  await c(queue, undefined, 404);
  // Synthetic 4x4 RGB swatch with a private text chunk; never a creative asset.
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADHRFWHRwcml2YXRlAHRlc3T5pCZDAAAAEUlEQVR4nGPQmj4VjhiI4wAAJWIVYZmlMKcAAAAASUVORK5CYII=";
  async function upload(title, revision, path) {
    const { item } = await p(
      owner,
      {
        title,
        summary: "Local verification only",
        category: "art",
        priceMinor: 2500,
        fileName: "test.png",
        rightsConfirmed: true,
        contentBase64: png,
      },
      201,
    );
    const file = await p(owner + "/" + item.id + "/file");
    assert.equal(
      hash(Buffer.from(file.contentBase64, "base64")),
      item.contentSha256,
    );
    const input = {
      submissionId: item.id,
      source: "owner",
      sourceDigest: item.contentSha256,
      revision,
      publish: true,
      attribution: "Synthetic QA",
    };
    await p(path, input, 409);
    await p(owner + "/" + item.id + "/approve", {
      note: "Private review note",
    });
    await p(path, { ...input, sourceDigest: "0".repeat(64) }, 409);
    assert(!(await c("/api/art")).items.some((x) => x.title === title));
    await p(path, input, 403, "test-operator");
    const published = await p(path, input, 201);
    await p(path, input, 409);
    return published;
  }
  const first = await upload("Local swatch", 1, list);
  const product = "/api/products/" + first.id,
    image = root + "media/" + first.mediaId;
  const item = await c(product);
  assert(!JSON.stringify(item).includes("Private review"));
  assert(
    !("submissionId" in item || "contentBase64" in item || "publisher" in item),
  );
  await c(owner + "/" + first.id + "/file", undefined, 404);
  assert.equal(item.priceMinor, 2500);
  assert.equal(item.revision, 1);
  assert.equal((await c("/api/art?q=swatch&limit=1")).items[0].id, first.id);
  const bytes = await c(image);
  assert(!bytes.includes("private"));
  assert.equal(bytes.readUInt32BE(16), 2);
  const pub = (await p(list)).items[0];
  assert.equal(hash(bytes), pub.mediaDigest);
  console.log("Verified source and derivative", pub.digest, pub.mediaDigest);
  await c("/api/offers/review", { releaseId: first.id }, 404);
  const input = {
    listingId: first.id,
    revision: 1,
    kind: "purchase interest",
    message: "Please confirm availability",
    key: crypto.randomUUID(),
    consent: true,
  };
  await c(interest, { ...input, consent: false }, 400);
  await c(interest, { ...input, price: 1 }, 400);
  await db
    .prepare(
      "CREATE TRIGGER simulate_failure BEFORE INSERT ON marketplace_opportunity_activity BEGIN SELECT RAISE(ABORT,'test'); END",
    )
    .run();
  await c(interest, input, 503);
  assert.equal((await p(queue)).items.length, 0);
  await db.prepare("DROP TRIGGER simulate_failure").run();
  const receipt = await c(interest, input, 201);
  assert.deepEqual(Object.keys(receipt), ["id"]);
  assert.deepEqual(await c(interest, input), receipt);
  await c(interest, { ...input, message: "changed" }, 409);
  assert.equal((await c(interest, undefined, 200, other)).items.length, 0);
  const withdraw = interest + "/" + receipt.id + "/withdraw";
  await c(withdraw, {}, 404, other);
  const next = await upload(
    "Revised swatch",
    2,
    list + "/" + first.id + "/revisions",
  );
  await c(image, undefined, 404);
  await c(interest, { ...input, key: crypto.randomUUID() }, 409);
  assert.equal((await c(product)).revision, 2);
  assert.deepEqual(await c(interest, input), receipt);
  // Synthetic enquiries stay with the revision the customer saw.
  const report = await readFile("scripts/marketplace-evidence.sql", "utf8");
  const { results } = await db.prepare(report).all();
  const observations = results
    .filter(row => row.kind === "enquiry" && row.reference === first.id)
    .map(row => JSON.parse(row.observations))
    .sort((a, b) => a.revision - b.revision);
  assert.deepEqual(
    observations.map(row => [row.revision, row.current, row.enquiriesReceived]),
    [[1, 0, 1], [2, 1, 0]],
  );
  const received = (await p(queue + "?team=MAX-ART")).items;
  assert.equal(received.length, 1);
  assert.deepEqual(received[0].submission, input);
  assert.equal(received[0].listing.title, item.title);
  const activity = queue + "/" + receipt.id + "/activity";
  const assess = {
    version: 1,
    stage: "assessed",
    team: "MAX-ART",
    note: "Internal assessment",
  };
  const race = await Promise.all(
    [1, 2].map(() =>
      office.fetch(portal + activity, {
        method: "POST",
        headers: {
          Origin: portal,
          Authorization: "Bearer " + staff,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(assess),
      }),
    ),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  console.log("Concurrent assessment: one success, one conflict");
  await p(activity, assess, 409);
  await p(activity, {
    ...assess,
    version: 2,
    stage: "routed",
    team: "MAX-COMMERCE",
  });
  assert.equal((await p(queue + "?team=MAX-COMMERCE")).items[0].id, receipt.id);
  await p(activity, {
    ...assess,
    version: 3,
    stage: "follow-up",
    team: "MAX-COMMERCE",
  });
  assert(!JSON.stringify(await c(interest)).includes("Internal"));
  await c(withdraw, {});
  await c(withdraw, {});
  await p(
    activity,
    { ...assess, version: 4, stage: "closed", team: "MAX-COMMERCE" },
    409,
  );
  const history = (await p(queue)).items[0].history;
  assert.deepEqual(
    history.map((x) => x.stage),
    ["received", "assessed", "routed", "follow-up", "withdrawn"],
  );
  console.log(history);
  const second = await c(
    interest,
    { ...input, key: crypto.randomUUID(), revision: 2, kind: "enquiry" },
    201,
  );
  for (const [i, stage] of [
    "assessed",
    "routed",
    "follow-up",
    "closed",
  ].entries())
    await p(queue + "/" + second.id + "/activity", {
      ...assess,
      version: i + 1,
      stage,
      team: i ? "MAX-COMMERCE" : "MAX-ART",
    });
  await c(interest + "/" + second.id + "/withdraw", {}, 409);
  await p(
    list + "/" + first.id + "/transitions",
    { revision: 1, state: "withdrawn" },
    409,
  );
  await p(list + "/" + first.id + "/transitions", {
    revision: 2,
    state: "withdrawn",
  });
  await c(product, undefined, 404);
  await c(root + "media/" + next.mediaId, undefined, 404);
  assert.equal((await c("/api/art")).items.length, 0);
  assert.equal((await p(queue)).items.length, 2);
  assert.equal(
    await db
      .prepare("SELECT count(*) FROM marketplace_orders")
      .first("count(*)"),
    0,
  );
  console.log("Two opportunities, zero orders");

  // Source removal must revoke the current derivative even without a listing transition.
  const removal = await upload("Withdrawal check", 1, list);
  const latest = (await p(list)).items.find((x) => x.id === removal.id);
  await p(owner + "/" + latest.submissionId + "/withdraw", {});
  await c(root + "media/" + removal.mediaId, undefined, 404);
  await c("/api/products/" + removal.id, undefined, 404);
  assert.equal(
    (await db.prepare("PRAGMA foreign_key_check").all()).results.length,
    0,
  );
  console.log("Source withdrawal, foreign keys OK");

  // Separate synthetic order control: stale terms and listing IDs cannot be accepted.
  const releaseId = crypto.randomUUID();
  await db.batch([
    db
      .prepare("INSERT INTO products(id,name,stage) VALUES(?,'QA','Published')")
      .bind(releaseId),
    db.prepare(
      "INSERT INTO marketplace_creators(id,slug,name) VALUES('qa','qa','QA')",
    ),
    db
      .prepare(
        "INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES(?,?,'control','QA','Synthetic','media','qa',1200,'USD','fixture','test','test')",
      )
      .bind(releaseId, releaseId),
    db
      .prepare(
        "INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES(?,?,'eligible',0,?)",
      )
      .bind(releaseId, releaseId, Date.now() + 600000),
  ]);
  const originalFields =
    "id slug title summary type priceMinor currency publishedAt creatorName creatorSlug"
      .split(" ")
      .sort();
  assert.deepEqual(
    Object.keys((await c("/api/products")).items[0]).sort(),
    originalFields,
  );
  assert.deepEqual(
    Object.keys(await c("/api/products/control")).sort(),
    [...originalFields, "reviews"].sort(),
  );
  const review = "/api/offers/review",
    orders = "/api/orders";
  const { reviewRef } = await c(review, { releaseId }, 201);
  await c(orders, { releaseId: first.id, reviewRef }, 409);
  await db
    .prepare("UPDATE marketplace_releases SET price_minor=1300 WHERE id=?")
    .bind(releaseId)
    .run();
  await c(orders, { releaseId, reviewRef }, 409);
  const renewed = await c(review, { releaseId }, 201);
  const accept = { releaseId, reviewRef: renewed.reviewRef };
  await c(orders, { ...accept, priceMinor: 1200 }, 400);
  const pending = await c(orders, accept, 201);
  assert.equal(pending.status, "pending");
  assert.equal((await c(orders, accept)).id, pending.id);
  const saved = await c(orders);
  assert.equal(saved[0].priceMinor, 1300);
  assert.deepEqual(await c(orders, undefined, 200, other), []);
  await db
    .prepare(
      "UPDATE marketplace_offers SET qualification='preview_only',revision=revision+1",
    )
    .run();
  await c(review, { releaseId }, 404);
  await db
    .prepare(
      "UPDATE marketplace_offers SET qualification='eligible',revision=revision+1",
    )
    .run();
  await db
    .prepare("UPDATE marketplace_releases SET withdrawn_at=CURRENT_TIMESTAMP")
    .run();
  await c(review, { releaseId }, 404);
  assert.deepEqual(await c(orders), saved);
  console.log("Pending recovery unchanged; no outbound calls", outbound);
  assert.equal(outbound, 0);
} finally {
  await mf.dispose();
}
