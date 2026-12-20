import { useEffect, useState } from "react";
import { rehearsalSource } from "../../../../../services/sports-data/studio/rehearsal";
import type { Source } from "../../../../../services/sports-data/studio/workspace";
import ResearchDesk from "./ResearchDesk";

export default function OfflineDesk() {
  const [source, setSource] = useState<Source>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    rehearsalSource().then(
      (value) => {
        if (current) setSource(value);
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, []);
  if (failed)
    return (
      <p role="alert">
        ABSTAIN · Fixture verification failed. Reload to retry.
      </p>
    );
  if (!source) return <p role="status">Checking synthetic evidence…</p>;
  return <ResearchDesk ephemeral sources={[source]} entries={[]} />;
}
