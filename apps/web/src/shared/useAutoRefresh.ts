import { useEffect, useRef } from "react";

export function useAutoRefresh(
  refresh: () => Promise<unknown>,
  enabled = true,
  intervalMs = 30_000,
) {
  const latest = useRef({ refresh, enabled });
  latest.current = { refresh, enabled };
  const running = useRef(false);

  useEffect(() => {
    let lastStarted = 0;
    async function run() {
      if (!latest.current.enabled || running.current || document.hidden ||
          !navigator.onLine || Date.now() - lastStarted < 3_000) return;
      lastStarted = Date.now();
      running.current = true;
      try {
        await latest.current.refresh();
      } catch {
        // Keep the last successful data until the next refresh.
      } finally {
        running.current = false;
      }
    }

    const timer = window.setInterval(() => void run(), intervalMs);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [intervalMs]);
}
