import type { MemoryNode } from "../memory-graph/types.js";

export type Status =
  "verified" | "unverified" | "candidate" | "historical" | "conflicting" | "insufficient" | "unavailable";
export interface Evidence {
  id: string;
  source: "memory" | "project" | "max-sim";
  kind: "observation" | "inference" | "hypothesis" | "record";
  status: Status;
  reason: string;
  recordedAt: string;
  observedAt?: string;
  expiresAt?: string;
  messageId?: string;
  conversationId?: string;
  supersededBy?: string[];
  reportedConfidence?: "low";
  reviewId?: string;
  assignmentId?: string;
  workflowId?: string;
  stepId?: string;
  icvId?: string;
  projectId?: string;
  sources?: { id: string; sha256: string }[];
}
export interface Finding {
  evidence: Evidence;
  subject: string;
  value: string;
  comparison?: string;
  text: string;
  node?: MemoryNode;
}

// Small, inspectable terminology normalization. No embeddings or remote lookups.
export function terms(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKC")
      .replace(/\b(?:spending limit|cost ceiling|spending cap)\b/g, "budget")
      .replace(/\b(?:due date|delivery date)\b/g, "deadline")
      .replace(/\b(?:point of contact|responsible person)\b/g, "owner")
      .replace(/\b(?:launch day|release date)\b/g, "launch date")
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter(
        (t) =>
          ![
            "a",
            "the",
            "is",
            "was",
            "what",
            "which",
            "when",
            "who",
            "of",
            "for",
            "our",
            "my",
            "show",
            "me",
          ].includes(t),
      ) ?? []
  );
}

export function timestamp(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))
    return NaN;
  const date = new Date(value.slice(0, 10));
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value.slice(0, 10)
    ? Date.parse(value)
    : NaN;
}

const statementSeparator = /:|\s+(?:is|was|equals|costs)\s+/i;

// Parse only complete owner statements. Keep the original quotation for attribution.
function statementParts(content: string) {
  const text = content.trim().replace(/\s+/gu, " ").replace(/[.!?]$/u, "").trimEnd();
  const separator = statementSeparator.exec(text) ?? /\s+totals?\s+(?=[+-]?\d)/iu.exec(text);
  if (!separator) return;
  const label = text.slice(0, separator.index).trim();
  const predicate = text.slice(separator.index + separator[0].length).trim();
  if (!label || !predicate) return;
  // Keep the entire trailing qualifier chain, including numeric project identifiers.
  const qualifier = /^[+-]?\d/u.test(predicate)
    ? / (?:for|in|during) .+$/iu.exec(predicate)
    : / for (?:19|20)\d{2}$/iu.exec(predicate);
  const value = predicate.slice(0, qualifier?.index).trim();
  // Compare decimal strings exactly, without rounding large values or rewriting IDs.
  const comparison = value.replace(
    /^([+-]?)(\d+)(?:\.(\d+))?(?=\s|$)/u,
    (_, sign: string, whole: string, fraction = "") => {
      const digits = whole.replace(/^0+(?=\d)/u, "");
      const decimals = fraction.replace(/0+$/u, "");
      return (sign === "-" && (digits !== "0" || decimals) ? "-" : "") + digits + (decimals ? `.${decimals}` : "");
    },
  );
  return { subject: label + (qualifier?.[0] ?? ""), comparison };
}

export function memoryFinding(node: MemoryNode, canonical: boolean, replacements: string[], now: number): Finding {
  const meta = node.metadata ?? {};
  const created = timestamp(node.createdAt),
    observed = meta.observedAt === undefined ? created : timestamp(meta.observedAt);
  const expiry = meta.expiresAt === undefined ? Infinity : timestamp(meta.expiresAt);
  const kind =
    meta.kind === "hypothesis"
      ? "hypothesis"
      : meta.kind === "inference"
        ? "inference"
        : canonical
          ? "observation"
          : "record";
  const evidence: Evidence = {
    id: node.id,
    source: "memory",
    kind,
    recordedAt: node.createdAt,
    status: "unverified",
    reason: "Stored record without independently linked source",
  };
  if (canonical) {
    evidence.messageId = (meta.sourceMessageIds as string[])[0];
    evidence.conversationId = String(meta.conversationId);
  }
  if (typeof meta.observedAt === "string") evidence.observedAt = meta.observedAt;
  if (typeof meta.expiresAt === "string") evidence.expiresAt = meta.expiresAt;
  const project = meta.projectId ?? meta.project;
  if (typeof project === "string") evidence.projectId = project;
  if (replacements.length) {
    evidence.status = "historical";
    evidence.reason = "Replaced by a correction";
    evidence.supersededBy = replacements;
  } else if (!(observed <= created && created <= now && expiry > observed) || !node.content.trim()) {
    evidence.status = "unavailable";
    evidence.reason = "Invalid observation, recording time, expiry or content";
  } else if (expiry <= now || meta.status === "superseded" || meta.status === "expired") {
    evidence.status = "historical";
    evidence.reason = "Expired or retired";
  } else if (
    kind === "hypothesis" ||
    kind === "inference" ||
    meta.status === "candidate" ||
    ["risk", "opportunity"].includes(node.type)
  ) {
    evidence.status = "candidate";
    evidence.reason = "Assessment only; no confirmation";
  } else if (canonical && node.type === "evidence" && !meta.status) {
    evidence.status = "verified";
    evidence.reason = "Verified quotation of the owner message, not independent verification of its contents";
  }
  const explicit = typeof meta.subject === "string" && meta.subject.trim() ? meta.subject : undefined;
  const parts = canonical && node.label === node.content.slice(0, 80) ? statementParts(node.content) : undefined;
  const subject = explicit ?? parts?.subject ?? node.label.split(statementSeparator)[0]!;
  const comparison = parts?.subject === subject ? parts.comparison : undefined;
  return { evidence, subject, comparison, value: node.content.trim(), text: `${node.label} ${node.content}`, node };
}

export function selectFindings(query: string, records: Finding[], limit: number) {
  // A spending question asks for a budget subject, never a mention in a value.
  // Keep aliases local to this intent and include both forms in dissent checks.
  const spend = /^how much (?:can|may) (?:we|i) spend on (.+?)\??$/iu.exec(query.trim());
  const tokensFor = (text: string) => spend
    ? terms(text).map((word) => word.replace(/^(repair|service|upgrade)s$/, "$1"))
    : terms(text);
  const words = tokensFor(spend ? spend[1]! : query);
  if (spend && words.length) words.push("budget");

  const matched = records.filter((r) => {
    const tokens = new Set(tokensFor(spend ? r.subject : r.text));
    return words.length && words.every((w) => tokens.has(w));
  });
  // Expand by subject before truncation: a value-specific question must not hide dissent.
  const subjects = new Set(matched.map((r) => tokensFor(r.subject).join(" ")).filter(Boolean));
  const relevant = records.filter((r) => matched.includes(r) || subjects.has(tokensFor(r.subject).join(" ")));
  const groups = new Map<string, Finding[]>();
  for (const row of relevant) {
    const key = tokensFor(row.subject).join(" ");
    if (!key || !["verified", "unverified"].includes(row.evidence.status)) continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (new Set(group.map((row) => row.comparison ?? row.value)).size > 1)
      for (const row of group) {
        row.evidence.status = "conflicting";
        row.evidence.reason = "Current records disagree on the same subject";
      }
  }
  const active = relevant.filter((r) => !["historical", "unavailable"].includes(r.evidence.status));
  const selected = active.slice(0, limit);
  const excluded = relevant
    .filter((r) => !selected.includes(r))
    .map((r) => ({ ...r.evidence, ...(active.includes(r) ? { reason: "Outside the selection limit" } : {}) }));
  return {
    selected,
    excluded,
    conflict: active.some((r) => r.evidence.status === "conflicting"),
    truncated: active.length > limit,
  };
}
