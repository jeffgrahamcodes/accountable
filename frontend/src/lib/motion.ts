/* The system's reduce-motion setting. With it on, everything changes at once. */

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(QUERY);
      media.addEventListener?.('change', listener);
      return () => media.removeEventListener?.('change', listener);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
