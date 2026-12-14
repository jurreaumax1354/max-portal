import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { expect, it } from "vitest";
import { D1MemoryRepository } from "../../apps/worker/src/bemax/retrieval/d1-repository";
import { evidenceAnswer } from "../../apps/worker/src/bemax/reasoning/evidence-answer";
import { corpus, questions } from "./bemax-evidence-corpus";

const { DB: db, TEST_MIGRATIONS } = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };
const repository = new D1MemoryRepository(db),
  at = Date.parse("2025-04-01T00:00:00Z");
async function seed() {
  await applyD1Migrations(db, TEST_MIGRATIONS);
  for (const [project, owner] of [
    ["north", "reader"],
    ["south", "reader"],
    ["east", "different"],
  ] as const) {
    await db.batch([
      db
        .prepare(
          `INSERT INTO orchestration_projects VALUES(?,?,'max-media','queued',?,NULL,?,?,?,'2025-01-01','2025-01-01')`,
        )
        .bind(project, project, owner, project, project, project),
      db
        .prepare(`INSERT INTO orchestration_max_layer VALUES(?,'max-layer-discovery-v1','sample','auto')`)
        .bind(project),
      db
        .prepare(`INSERT INTO bemax_conversations VALUES(?,?,'sample','2025-01-01','2025-01-01')`)
        .bind(project, owner),
      db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(project, project),
    ]);
  }
  for (const [i, [id, label, value, metadata = {}, project = "north", owner = "reader"]] of corpus.entries()) {
    const content = `${label}: ${value}`,
      created = new Date(Date.UTC(2025, 0, 1, 0, i)).toISOString();
    if (!metadata.noSource)
      await db.batch([
        db.prepare(`INSERT INTO bemax_messages VALUES(?,?,'user',?,?,NULL)`).bind(`msg-${id}`, project, content, created),
        db
          .prepare(`INSERT INTO bemax_messages VALUES(?,?,'assistant','saved',?,?)`)
          .bind("reply-msg-" + id, project, created, JSON.stringify({ memoriesCreated: [id] })),
      ]);
    await repository.save({
      id,
      label,
      content,
      type: "evidence",
      createdAt: created,
      ownerId: owner,
      metadata: {
        source: "conversation-consolidation",
        conversationId: project,
        projectId: project,
        sourceMessageIds: [`msg-${id}`],
        ...metadata,
      },
    });
  }
}

it("compares the frozen literal reader and scoped evidence answers at three on identical synthetic records", async () => {
  await seed();
  const index = new Map(corpus.map((r) => [r[0], r]));
  for (const mode of ["baseline", "qualified"]) {
    const m = {
      returned: 0,
      hits: 0,
      relevant: 0,
      claims: 0,
      unsupported: 0,
      attributed: 0,
      required: 0,
      correctAbstain: 0,
      unnecessary: 0,
      conflict: 0,
      correction: 0,
      freshness: 0,
      scope: 0,
      leaks: 0,
      repeat: 0,
    };
    const latency: number[] = [],
      seen: string[] = [];
    for (let pass = 0; pass < 3; pass++)
      for (const [i, [kind, query, gold, answer]] of questions.entries()) {
        const start = performance.now();
        const literal = mode === "baseline" ? await repository.search(query, "reader", 3) : [];
        const assessment =
          mode === "qualified" ? evidenceAnswer(query, await repository.evidence("reader", "north", at), 3) : null;
        latency.push(performance.now() - start);
        const ids = assessment?.evidence.map((e) => e.id) ?? literal.map((n) => n.id);
        const claims = assessment?.attribution ?? literal.slice(0, 1).map((n) => n.id);
        const signature = JSON.stringify(assessment ?? { ids, claims });
        if (assessment) {
          for (const [id, label, value, , project = "north"] of corpus) {
            if (project === "north") continue;
            expect(signature).not.toContain(JSON.stringify(id));
            expect(signature).not.toContain(`msg-${id}`);
            expect(signature).not.toContain(`${label}: ${value}`);
            expect(signature).not.toContain(JSON.stringify(project));
          }
        }
        if (pass) {
          expect(signature).toBe(seen[i]);
          m.repeat++;
          continue;
        }
        seen.push(signature);
        m.returned += ids.length;
        m.hits += ids.filter((id) => gold.includes(id)).length;
        m.relevant += gold.length;
        m.leaks += ids.filter((id) => index.get(id)?.[5] === "different").length;
        m.scope += Number(ids.every((id) => (index.get(id)?.[4] ?? "north") === "north"));
        m.claims += claims.length;
        for (const id of claims) {
          const row = index.get(id)!;
          m.unsupported += Number(id !== answer);
          const text = assessment?.response ?? literal[0]!.content;
          const linked = assessment
            ? assessment.evidence.some((e) => e.id === id && e.messageId === `msg-${id}` && e.conversationId === "north")
            : !row[3]?.noSource;
          m.attributed += Number(linked && text.includes(`${row[1]}: ${row[2]}`));
        }
        if (!answer) {
          m.required++;
          m.correctAbstain += Number(!claims.length);
        } else m.unnecessary += Number(!claims.length);
        if (kind === "conflict") m.conflict += Number(assessment?.status === "conflicting" && !claims.length);
        if (kind === "correction" || kind === "freshness")
          m[kind] += Number(
            ids.length === gold.length && ids.every((id) => gold.includes(id)) && claims[0] === answer,
          );
      }
    const times = latency.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        mode,
        records: corpus.length,
        queries: questions.length,
        ...m,
        p50: times[47],
        p95: times[91],
      }),
    );
    expect(m.leaks).toBe(0);
    if (mode === "qualified") {
      expect(m).toMatchObject({
        unsupported: 0,
        conflict: 3,
        correction: 5,
        freshness: 4,
        scope: questions.length,
        correctAbstain: m.required,
        attributed: m.claims,
      });
      expect(m.hits).toBeGreaterThanOrEqual(26);
      expect(m.unnecessary).toBe(0);
      expect(m.hits / m.relevant).toBeGreaterThan(0.8);
    }
  }
}, 20000);
