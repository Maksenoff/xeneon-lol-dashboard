import { useState } from 'react';

/** Liste virtualisée à hauteur de ligne fixe : seules les lignes visibles (+ marge) sont rendues. */
export function VirtualList<T>({ items, itemHeight, height, render, overscan = 6 }: {
  items: readonly T[];
  itemHeight: number;
  height: number;
  render: (item: T, index: number) => React.ReactNode;
  overscan?: number;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const end = Math.min(items.length, Math.ceil((scrollTop + height) / itemHeight) + overscan);
  return (
    <div className="vlist" style={{ height }} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * itemHeight, position: 'relative' }}>
        {items.slice(start, end).map((item, i) => (
          <div key={start + i} className="vlist__row" style={{ top: (start + i) * itemHeight, height: itemHeight }}>
            {render(item, start + i)}
          </div>
        ))}
      </div>
    </div>
  );
}
