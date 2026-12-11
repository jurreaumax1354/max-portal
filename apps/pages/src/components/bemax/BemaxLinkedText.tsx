import type { ReactNode } from "react";
import { publicWebUrl } from "../../../../../services/security/public-web-url";
import type { WebSource } from "../../api/bemax";

const linkToken = /\[([^\[\]\r\n]+)\]\(((?:[^\s<>()]|\([^\s<>()]*\))+)\)|\[(web-\d+)\]|\bhttps:\/\/[^\s<>"'`\[\]]+/gi;

function bareUrlText(value: string): string {
  let url = value.replace(/[.,!?;:]+$/, "");
  const opened = url.match(/\(/g)?.length ?? 0;
  let closed = url.match(/\)/g)?.length ?? 0;
  while (closed > opened && url.endsWith(")")) { url = url.slice(0, -1); closed--; }
  return url;
}

/** Render links in plain conversation text without interpreting HTML or arbitrary Markdown. */
export function BemaxLinkedText({ text, sources }: { text: string; sources?: WebSource[] }) {
  const byId = new Map(sources?.map(source => [source.id, source]));
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(linkToken)) {
    const [token, label, destination, sourceId] = match;
    const start = match.index;
    parts.push(text.slice(end, start));
    const source = sourceId ? byId.get(sourceId.toLowerCase()) : undefined;
    const bare = !label && !sourceId ? bareUrlText(token) : undefined;
    const href = publicWebUrl(sourceId ? source?.url : destination ?? bare);
    if (href) {
      const number = sourceId?.slice(4);
      parts.push(<a key={start} href={href} target="_blank" rel="noopener noreferrer"
        aria-label={source ? `Source ${number}: ${source.title}` : undefined}>{source ? `[${number}]` : label ?? bare}</a>);
      if (bare) parts.push(token.slice(bare.length));
    } else {
      parts.push(token);
    }
    end = start + token.length;
  }
  parts.push(text.slice(end));
  return <>{parts}</>;
}
