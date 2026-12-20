import { useEffect, useRef, useState } from 'react';

const DURATION = 500;

// Menggerakkan angka dari nilai lama ke nilai baru.
export function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = still ? 1 : Math.min(1, (now - start) / DURATION);
      const value = t === 1 ? target : Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      current.current = value;
      setShown(value);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}
