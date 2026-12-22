import { cloneElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type Placement = 'top' | 'bottom';
const MARGIN = 8;
const GAP = 10;

/** Quand une infobulle vient de se fermer, la suivante s'ouvre sans délai (survol fluide d'une rangée d'objets). */
let lastClosedAt = 0;

function Bubble({ anchor, placement, children, id }: { anchor: DOMRect; placement: Placement; children: React.ReactNode; id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Place au-dessus ; bascule en dessous s'il n'y a pas la place.
    let place: Placement = placement;
    if (place === 'top' && anchor.top - h - GAP < MARGIN) place = 'bottom';
    else if (place === 'bottom' && anchor.bottom + h + GAP > vh - MARGIN) place = 'top';
    const top = place === 'top' ? anchor.top - h - GAP : anchor.bottom + GAP;
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - w / 2, MARGIN), vw - w - MARGIN);
    el.style.setProperty('--tx', `${Math.round(left)}px`);
    el.style.setProperty('--ty', `${Math.round(Math.min(Math.max(top, MARGIN), vh - h - MARGIN))}px`);
    el.style.setProperty('--origin', `${Math.round(anchor.left + anchor.width / 2 - left)}px ${place === 'top' ? '100%' : '0%'}`);
    const raf = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(raf);
  }, [anchor, placement]);

  return createPortal(
    <div ref={ref} id={id} role="tooltip" className="tt" data-open={open}>
      {children}
    </div>,
    document.body,
  );
}

/**
 * Infobulle riche (survol et focus clavier). Le contenu est calculé seulement à l'ouverture.
 * `content` null/undefined → aucune infobulle.
 */
export function Tooltip({ content, children, delay = 220, placement = 'top', focusable = true }: {
  content: (() => React.ReactNode) | React.ReactNode;
  children: React.ReactNode;
  delay?: number;
  placement?: Placement;
  focusable?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);

  const show = useCallback(
    (immediate: boolean) => {
      if (content == null) return;
      clearTimeout(timer.current);
      const wait = immediate || performance.now() - lastClosedAt < 350 ? 0 : delay;
      timer.current = setTimeout(() => ref.current && setAnchor(ref.current.getBoundingClientRect()), wait);
    },
    [content, delay],
  );
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setAnchor((a) => {
      if (a) lastClosedAt = performance.now();
      return null;
    });
  }, []);

  useEffect(() => hide, [hide]);
  // Une infobulle ne doit pas rester collée si la page défile.
  useEffect(() => {
    if (!anchor) return;
    const close = () => hide();
    window.addEventListener('scroll', close, true);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('blur', close);
    };
  }, [anchor, hide]);

  if (content == null) return <>{children}</>;
  const body = typeof content === 'function' ? content() : content;
  return (
    <span
      ref={ref}
      className="tt-trigger"
      tabIndex={focusable ? 0 : undefined}
      aria-describedby={anchor ? id : undefined}
      onPointerEnter={() => show(false)}
      onPointerLeave={hide}
      onFocus={() => show(true)}
      onBlur={hide}
      onKeyDown={(e) => e.key === 'Escape' && hide()}
    >
      {isValidElement(children) ? cloneElement(children) : children}
      {anchor && <Bubble anchor={anchor} placement={placement} id={id}>{body}</Bubble>}
    </span>
  );
}
