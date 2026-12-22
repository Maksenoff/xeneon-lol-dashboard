import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Élément affiché avant le libellé (icône de champion, drapeau…). */
  icon?: React.ReactNode;
  hint?: string;
}

/**
 * Menu déroulant en verre : liste animée, flèches/Entrée/Échap/Début/Fin, saisie pour sauter à une option.
 * Remplace le <select> natif (non stylable).
 */
export function Select<T extends string>({ value, options, onChange, label, className = '', minWidth, align = 'left' }: {
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (v: T) => void;
  label: string;
  className?: string;
  minWidth?: number;
  align?: 'left' | 'right';
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const typed = useRef({ text: '', at: 0 });
  const selected = useMemo(() => options.findIndex((o) => o.value === value), [options, value]);
  const current = options[selected];

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const maxH = 320;
    const up = r.bottom + maxH > window.innerHeight - 8 && r.top > maxH / 2;
    const width = Math.max(r.width, minWidth ?? 0);
    const left = align === 'right' ? Math.max(8, r.right - width) : Math.min(r.left, window.innerWidth - width - 8);
    setPos({ left, top: up ? r.top - 6 : r.bottom + 6, width, up });
    setActive(Math.max(0, selected));
  }, [open, minWidth, align, selected]);

  // Fermeture au clic extérieur, au défilement de la page, à la perte de focus de la fenêtre.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    const scroll = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', away);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('blur', () => close(false));
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open, close]);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open, pos]);

  function onKey(e: React.KeyboardEvent) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    const n = options.length;
    if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => (a + 1) % n));
    else if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => (a - 1 + n) % n));
    else if (e.key === 'Home') (e.preventDefault(), setActive(0));
    else if (e.key === 'End') (e.preventDefault(), setActive(n - 1));
    else if (e.key === 'Escape') (e.preventDefault(), close());
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const o = options[active];
      if (o) onChange(o.value);
      close();
    } else if (e.key.length === 1) {
      const now = performance.now();
      typed.current = { text: now - typed.current.at > 700 ? e.key.toLowerCase() : typed.current.text + e.key.toLowerCase(), at: now };
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    }
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`sel ${open ? 'sel--open' : ''} ${className}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
      >
        {current?.icon}
        <span className="sel__label truncate">{current?.label ?? '—'}</span>
        <Icon name="chevron" size={14} className="sel__chev" />
      </button>
      {open && pos && createPortal(
        <div
          ref={menu}
          id={id}
          role="listbox"
          aria-label={label}
          className={`sel__menu${pos.up ? ' sel__menu--up' : ''}`}
          style={{ left: pos.left, top: pos.up ? undefined : pos.top, bottom: pos.up ? window.innerHeight - pos.top : undefined, minWidth: pos.width }}
        >
          {options.map((o, i) => (
            <div
              key={o.value}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              className={`sel__opt${i === active ? ' sel__opt--active' : ''}${o.value === value ? ' sel__opt--selected' : ''}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => {
                onChange(o.value);
                close();
              }}
            >
              {o.icon}
              <span className="grow truncate">{o.label}</span>
              {o.hint && <span className="faint xs">{o.hint}</span>}
              {o.value === value && <Icon name="check" size={14} />}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
