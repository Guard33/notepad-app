import { useEffect, useState } from "react";
import { onSlowChange } from "../api/client";

// Shown under the header while any API request has taken more than a few
// seconds, which almost always means the free-tier server is waking up.
export default function ServerWaking() {
  const [slow, setSlow] = useState(false);
  useEffect(() => onSlowChange(setSlow), []);
  if (!slow) return null;
  return (
    <div className="border-t border-border bg-surface-2" role="status">
      <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-sm text-muted">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent" aria-hidden="true" />
        Waking up the server. It sleeps when nobody has visited for a while, so this first load can take up to a minute.
      </p>
    </div>
  );
}
