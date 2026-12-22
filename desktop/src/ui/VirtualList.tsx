import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

/**
 * Liste virtualisée qui défile avec la PAGE (pas de barre de défilement interne).
 * Hauteurs de ligne variables mais connues d'avance (`heightOf`) ; seules les lignes visibles sont rendues.
 */
export function VirtualList<T>({ items, heightOf, gap = 8, overscan = 480, render, getKey }: {
  items: readonly T[];
  heightOf: (item: T, index: number) => number;
  gap?: number;
  /** Marge de rendu en pixels au-dessus et au-dessous de la zone visible. */
  overscan?: number;
  render: (item: T, index: number) => React.ReactNode;
  getKey: (item: T, index: number) => string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 800 });

  // Position verticale de chaque ligne (somme cumulée).
  const layout = useMemo(() => {
    const tops: number[] = [];
    let y = 0;
    items.forEach((it, i) => {
      tops.push(y);
      y += heightOf(it, i) + gap;
    });
    return { tops, total: Math.max(0, y - gap) };
  }, [items, heightOf, gap]);

  useLayoutEffect(() => {
    const el = host.current;
    const scroller = el?.closest<HTMLElement>('.main');
    if (!el || !scroller) return;
    const measure = () => {
      const offset = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      setView({ top: -offset, height: scroller.clientHeight });
    };
    measure();
    scroller.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', measure);
      ro.disconnect();
    };
  }, [layout.total]);

  // Lignes visibles : recherche dichotomique de la première.
  const { start, end } = useMemo(() => {
    const lo = view.top - overscan;
    const hi = view.top + view.height + overscan;
    let a = 0;
    let b = items.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (layout.tops[m]! + heightOf(items[m]!, m) < lo) a = m + 1;
      else b = m;
    }
    let e = a;
    while (e < items.length && layout.tops[e]! <= hi) e++;
    return { start: a, end: e };
  }, [view, items, layout, heightOf, overscan]);

  useEffect(() => {
    // Remonte la liste quand son contenu change radicalement (filtres) : évite une zone vide.
    if (items.length === 0) setView((v) => ({ ...v, top: 0 }));
  }, [items.length]);

  return (
    <div ref={host} className="vlist" style={{ height: layout.total }}>
      {items.slice(start, end).map((item, i) => {
        const idx = start + i;
        return (
          <div key={getKey(item, idx)} className="vlist__row" style={{ transform: `translateY(${layout.tops[idx]}px)`, height: heightOf(item, idx) }}>
            {render(item, idx)}
          </div>
        );
      })}
    </div>
  );
}
