'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isConfigured } from './supabase/client';

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isConfigured());
  const fnRef = useRef(fn); fnRef.current = fn;
  const run = useCallback(async () => {
    if (!isConfigured()) { setLoading(false); return; }
    setLoading(true); setError(null);
    try { setData(await fnRef.current()); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); }
    finally { setLoading(false); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, deps);
  return { data, error, loading, reload: run, setData };
}
