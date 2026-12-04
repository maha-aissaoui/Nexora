import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbort } from '../api/client.js';

// Fetches a resource, keeps the last good data when a refresh fails (so the UI can
// say "connection lost, showing data from ...") and optionally polls.
export function useResource(fetcher, deps, { pollMs = 0 } = {}) {
  const fetcherRef = useRef(fetcher);
  useEffect(() => { fetcherRef.current = fetcher; });
  const controllerRef = useRef(null);
  const [state, setState] = useState({ data: null, error: null, loading: true, refreshing: false, updatedAt: null });

  const reload = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((s) => (s.data === null ? { ...s, loading: true } : { ...s, refreshing: true }));
    try {
      const data = await fetcherRef.current({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setState({ data, error: null, loading: false, refreshing: false, updatedAt: new Date() });
    } catch (error) {
      if (controller.signal.aborted || isAbort(error)) return;
      setState((s) => ({ ...s, error, loading: false, refreshing: false }));
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = pollMs
      ? setInterval(() => { if (!document.hidden) reload(); }, pollMs)
      : null;
    return () => {
      if (timer) clearInterval(timer);
      controllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, pollMs, ...deps]);

  return { ...state, reload };
}
