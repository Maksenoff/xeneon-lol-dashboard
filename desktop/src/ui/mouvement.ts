import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Animations communes de la refonte. Tout passe par ici, et rien ne bouge si Windows demande
 * moins d'animations (`prefers-reduced-motion`).
 */
export const calme = (): boolean => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DOUX = 'cubic-bezier(.2,.8,.2,1)';

/** Joue une animation courte sur un élément. Renvoie null si les animations sont coupées. */
export function joue(el: Element | null | undefined, images: Keyframe[], options: KeyframeAnimationOptions = {}): Animation | null {
  if (!el || calme()) return null;
  return el.animate(images, { easing: DOUX, duration: 460, fill: 'backwards', ...options });
}

/**
 * Arrivée en cascade des éléments `[data-a]` du conteneur, rejouée quand `cle` change.
 * `sens` : 1 vient de la droite, -1 de la gauche, 0 du bas (première arrivée).
 */
export function useCascade(zone: RefObject<HTMLElement | null>, cle: unknown, sens = 0): void {
  useLayoutEffect(() => {
    const x = sens * 26;
    const y = sens ? 6 : 14;
    [...(zone.current?.querySelectorAll('[data-a]') ?? [])].slice(0, 16).forEach((el, i) =>
      joue(el, [{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: 'none' }], { delay: i * 38 }),
    );
    // Le sens accompagne la clé : il ne doit pas relancer la cascade à lui seul.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zone, cle]);
}

/**
 * Tri d'une liste : chaque ligne `[data-k="identifiant"]` glisse de son ancienne place à la nouvelle.
 * `ordre` : une chaîne qui change avec l'ordre (ex. les identifiants joints).
 */
export function useGlisse(zone: RefObject<HTMLElement | null>, ordre: string): void {
  const avant = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const places = new Map<string, number>();
    zone.current?.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => {
      const k = el.dataset.k!;
      const y = el.offsetTop;
      const ancien = avant.current.get(k);
      places.set(k, y);
      if (ancien !== undefined && ancien !== y) joue(el, [{ transform: `translateY(${ancien - y}px)` }, { transform: 'none' }], { duration: 520 });
    });
    avant.current = places;
  }, [zone, ordre]);
}

/** Moyenne mobile centrée (fenêtre réduite aux bords) : efface les à-coups d'une partie à l'autre. */
export function moyenneMobile(v: readonly number[], rayon: number): number[] {
  return v.map((_, i) => {
    const r = Math.min(rayon, i, v.length - 1 - i);
    let s = 0;
    for (let k = i - r; k <= i + r; k++) s += v[k]!;
    return s / (2 * r + 1);
  });
}

/**
 * Courbe lissée qui passe exactement par chaque valeur, sans jamais dépasser entre deux
 * (interpolation cubique monotone). `f(2.5)` = hauteur à mi-chemin entre les valeurs 2 et 3.
 */
export function courbe(v: readonly number[]): (x: number) => number {
  const n = v.length - 1;
  if (n < 1) return () => v[0] ?? 0;
  const d = Array.from({ length: n }, (_, i) => v[i + 1]! - v[i]!);
  const m = v.map((_, i) => {
    if (i === 0) return d[0]!;
    if (i === n) return d[n - 1]!;
    const a = d[i - 1]!;
    const b = d[i]!;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    const i = Math.max(0, Math.min(n - 1, Math.floor(x)));
    const t = x - i;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v[i]! + (t3 - 2 * t2 + t) * m[i]! + (3 * t2 - 2 * t3) * v[i + 1]! + (t3 - t2) * m[i + 1]!;
  };
}
