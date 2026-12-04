/* A number that counts to its new value when it changes. Timed with
   requestAnimationFrame's timestamps and performance.now(), never Date.now(),
   which the end-to-end tests freeze. With reduce-motion on, it changes at once.

   The count starts in a layout effect with its first step already taken, so the
   figure moves in the same frame as the change that caused it, such as a card
   dropped on the board, rather than a few frames later. */

import { useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../lib/motion';

const DURATION = 400;
const FRAME = 1000 / 60;

function eased(progress: number) {
  return 1 - (1 - progress) ** 3;
}

export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useLayoutEffect(() => {
    const from = shownRef.current;
    const show = (n: number) => {
      shownRef.current = n;
      setShown(n);
    };
    if (reduced || from === value) {
      show(value);
      return;
    }
    const start = performance.now() - FRAME;
    const at = (time: number) => Math.min(1, Math.max(0, time - start) / DURATION);
    show(Math.round(from + (value - from) * eased(at(performance.now()))));
    let frame = 0;
    const step = (time: number) => {
      const progress = at(time);
      show(Math.round(from + (value - from) * eased(progress)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  return <>{format(shown)}</>;
}
