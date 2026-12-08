import { useEffect, useState } from "react";
import { usePortolan } from "../context/PortolanContext";

/** Fetch JSON with the provider's fetch. `undefined` url means "nothing to load". */
export function useJson<T>(url: string | undefined): { data: T | null; error: Error | null; loading: boolean } {
  const { fetch } = usePortolan();
  const [state, setState] = useState<{ url?: string; data: T | null; error: Error | null }>({ data: null, error: null });

  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load ${url}: HTTP ${r.status}`);
        return r.json() as Promise<T>;
      })
      .then((data) => live && setState({ url, data, error: null }))
      .catch((error: unknown) => live && setState({ url, data: null, error: error instanceof Error ? error : new Error(String(error)) }));
    return () => {
      live = false;
    };
  }, [url, fetch]);

  if (!url) return { data: null, error: null, loading: false };
  if (state.url !== url) return { data: null, error: null, loading: true };
  return { data: state.data, error: state.error, loading: false };
}
