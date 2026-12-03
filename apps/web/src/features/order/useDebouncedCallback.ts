import { useEffect, useRef, useState } from 'react';

// `run` waits `ms` after the last call, then calls the latest `fn` with the
// last arguments. `run` and `cancel` keep the same identity across renders.
export function useDebouncedCallback<Args extends unknown[]>(
  fn: (...args: Args) => void,
  ms: number,
) {
  const latest = useRef(fn);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [controls] = useState(() => ({
    run(...args: Args) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => latest.current(...args), ms);
    },
    cancel() {
      clearTimeout(timer.current);
    },
  }));

  // The timer lives outside React, so effects keep it in sync: remember the
  // newest `fn`, and stop the timer on unmount.
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => controls.cancel, [controls]);

  return controls;
}
