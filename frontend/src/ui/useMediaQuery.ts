import { useEffect, useState } from 'react';

export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}

/** ≥ 640 px: sheets become centred modals. */
export const useIsWide = () => useMediaQuery('(min-width: 640px)');
/** ≥ 1024 px: the sidebar is pinned. */
export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
