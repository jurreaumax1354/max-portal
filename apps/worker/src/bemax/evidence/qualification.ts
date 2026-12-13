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

// Compare the predicate only for a recognized subject; always quote the original text.
function comparisonValue(row: Finding) {
  if (!row.node) return row.value;
  const separator = statementSeparator.exec(row.value);
  if (!separator || row.value.slice(0, separator.index).trim() !== row.subject.trim()) return row.value;
  return row.value.slice(separator.index + separator[0].length).trim();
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
  let subject = node.label.split(statementSeparator)[0]!;
  if (typeof meta.subject === "string" && meta.subject.trim()) subject = meta.subject;
  else if (canonical && node.label === node.content.slice(0, 80)) {
    const separator = statementSeparator.exec(node.content);
    const year = /\bfor\s+(?:19|20)\d{2}$/iu.exec(node.content);
    if (separator) {
      subject = node.content.slice(0, separator.index).trim();
      if (year) subject = `${subject} ${year[0]}`;
    } else if (subject === node.label) {
      // A stated total can precede a year or project number. Keep those qualifiers
      // in the subject. For other wording, only compare the final numeric token.
      const total = node.content.replace(/(\btotals?\s+)\d+(?:[.,]\d+)*/iu, "$1#");
      subject = total !== node.content ? total : node.content.replace(/\d+(?:[.,]\d+)*(?=[^\d]*$)/u, "#");
    }
  }
  return { evidence, subject, value: node.content.trim(), text: `${node.label} ${node.content}`, node };
}

export function selectFindings(query: string, records: Finding[], limit: number) {
  const words = terms(query);

  const matched = records.filter((r) => {
    const tokens = new Set(terms(r.text));
    return words.length && words.every((w) => tokens.has(w));
  });
  // Expand by subject before truncation: a value-specific question must not hide dissent.
  const subjects = new Set(matched.map((r) => terms(r.subject).join(" ")).filter(Boolean));
  const relevant = records.filter((r) => matched.includes(r) || subjects.has(terms(r.subject).join(" ")));
  const groups = new Map<string, Finding[]>();
  for (const row of relevant) {
    const key = terms(row.subject).join(" ");
    if (!key || !["verified", "unverified"].includes(row.evidence.status)) continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (new Set(group.map(comparisonValue)).size > 1)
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
