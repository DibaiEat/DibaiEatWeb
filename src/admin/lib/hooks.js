import { useCallback, useState } from "react";
import { toast } from "@/native/toast";
import { errorMessage } from "../components/ui.jsx";

/**
 * Runs an async action with a busy state. A toast says how it ended, so no button fails silently;
 * `done` is the good news, null for an action that shows its own.
 *   const save = useAction(async (v) => api.post(...), { onDone: refresh });
 */
export function useAction(fn, { onDone, done = "Done!" } = {}) {
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (...args) => {
      setBusy(true);
      try {
        const result = await fn(...args);
        await onDone?.(result);
        if (done) toast.success(done);
        return result;
      } catch (e) {
        toast.error(errorMessage(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [fn, onDone, done],
  );

  return { run, busy };
}
