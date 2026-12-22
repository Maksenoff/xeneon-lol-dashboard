import { useLayoutEffect, useRef } from 'react';
import { Icon, type IconName } from './Icon';

export interface TabDef<T extends string> {
  id: T;
  label: string;
  icon?: IconName;
}

/** Onglets en verre : l'indicateur glisse jusqu'à l'onglet actif. Navigation clavier (flèches). */
export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: TabDef<T>[]; active: T; onChange: (id: T) => void }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const place = () => {
      const tab = el.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!tab) return;
      el.style.setProperty('--x', `${tab.offsetLeft}px`);
      el.style.setProperty('--w', `${tab.offsetWidth}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active, tabs.length]);

  function onKey(e: React.KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === active);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length]!;
    onChange(t.id);
    root.current?.querySelector<HTMLElement>(`[data-tab="${t.id}"]`)?.focus();
  }

  return (
    <div ref={root} className="tabs glass" role="tablist" onKeyDown={onKey}>
      <span className="tabs__indicator" aria-hidden />
      {tabs.map((tab) => (
        <button key={tab.id} data-tab={tab.id} role="tab" tabIndex={tab.id === active ? 0 : -1} aria-selected={tab.id === active} className="tabs__tab" onClick={() => onChange(tab.id)}>
          {tab.icon && <Icon name={tab.icon} size={15} />}
          {tab.label}
        </button>
      ))}
    </div>
  );
}
