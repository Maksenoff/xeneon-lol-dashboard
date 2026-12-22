import { useEffect, useRef, useState } from 'react';

const prefersReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Nombre qui « roule » vers sa valeur (easeOutCubic, 700 ms). Aucune animation si le système la désactive. */
export function AnimatedNumber({ value, decimals = 0, suffix = '', duration = 700 }: { value: number; decimals?: number; suffix?: string; duration?: number }) {
  const [shown, setShown] = useState(prefersReduced() ? value : 0);
  const from = useRef(prefersReduced() ? value : 0);

  useEffect(() => {
    if (prefersReduced()) return setShown(value);
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = origin + (value - origin) * eased;
      from.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{shown.toFixed(decimals).replace('.', ',')}{suffix}</>;
}
