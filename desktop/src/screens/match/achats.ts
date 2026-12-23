/** Lecture des achats d'un joueur : objets de départ, gros objets, composants par passage en boutique. */
import type { ItemInfo, PlayerBuild } from '@xeneon/core';

export interface Achat { t: number; itemId: number }
export interface Passage { t: number; ids: number[] }
export interface Achats { depart: Achat[]; gros: Achat[]; composants: Passage[] }

const DEPART_MS = 60_000;
const BOTTES = 1001;

/**
 * Gros objet : fabriqué à partir de composants, et soit il ne sert plus à rien fabriquer, soit il coûte 2 000 or ou plus,
 * soit ce sont des bottes améliorées (dont l'amélioration de fin de partie en ferait sinon un simple composant).
 */
export function estGros(info: ItemInfo | undefined): boolean {
  if (!info) return false;
  const total = info.gold?.total ?? 0;
  if (!info.from?.length) return total >= 2000;
  return total >= 2000 || !info.into?.length || info.from.includes(BOTTES);
}
/** Composant : sert à fabriquer autre chose. Potions, balises et reliques ne sont ni l'un ni l'autre. */
export const estComposant = (info: ItemInfo | undefined): boolean => !!info?.into?.length && !estGros(info);

export function trierAchats(build: PlayerBuild | undefined, info: (id: number) => ItemInfo | undefined): Achats {
  const out: Achats = { depart: [], gros: [], composants: [] };
  for (const a of [...(build?.items ?? [])].sort((x, y) => x.t - y.t)) {
    const i = info(a.itemId);
    if (a.t <= DEPART_MS) { out.depart.push(a); continue; }
    if (estGros(i)) { if (!out.gros.some((g) => g.itemId === a.itemId)) out.gros.push(a); continue; }
    if (!estComposant(i)) continue;
    const dernier = out.composants.at(-1);
    if (dernier && a.t - dernier.t < 60_000) dernier.ids.push(a.itemId);
    else out.composants.push({ t: a.t, ids: [a.itemId] });
  }
  return out;
}

/** Qui a fini son 1er, 2e, 3e… gros objet en premier. `ecart` > 0 : le joueur bleu était en avance. */
export function comparer(bleu: readonly Achat[], rouge: readonly Achat[]): Array<{ bleu: Achat; rouge: Achat; ecart: number }> {
  return Array.from({ length: Math.min(bleu.length, rouge.length) }, (_, i) => ({ bleu: bleu[i]!, rouge: rouge[i]!, ecart: rouge[i]!.t - bleu[i]!.t }));
}

/** Ordre de priorité des compétences de base et niveau où chacune atteint son maximum (null si jamais). */
export function priorites(skills: readonly number[]): Array<{ slot: number; max: number | null }> {
  return [1, 2, 3]
    .map((slot) => {
      const niveaux = skills.flatMap((s, i) => (s === slot ? [i + 1] : []));
      return { slot, n: niveaux.length, max: niveaux[4] ?? null, premier: niveaux[0] ?? 99 };
    })
    .sort((a, b) => (a.max ?? 99) - (b.max ?? 99) || b.n - a.n || a.premier - b.premier)
    .map(({ slot, max }) => ({ slot, max }));
}

/**
 * Écarte des éléments posés sur un axe pour qu'aucun n'en recouvre un autre, en les déplaçant le moins possible.
 * `xs` est croissant ; `demande[i]` est la place demandée par l'élément i.
 */
export function ecarter(xs: readonly number[], demande: readonly number[], min: number, max: number): number[] {
  // Pas assez de place pour tout le monde : on serre également plutôt que de sortir du cadre.
  const total = demande.reduce((s, l) => s + l, 0);
  const largeurs = total > max - min ? demande.map((l) => (l * (max - min)) / total) : demande;
  type Bloc = { debut: number; fin: number; larg: number; somme: number; n: number };
  const blocs: Bloc[] = [];
  xs.forEach((x, i) => {
    const l = largeurs[i]!;
    let b: Bloc = { debut: i, fin: i, larg: l, somme: x - l / 2, n: 1 };
    const pos = (q: Bloc) => Math.max(min, Math.min(max - q.larg, q.somme / q.n));
    while (blocs.length && pos(blocs.at(-1)!) + blocs.at(-1)!.larg > pos(b)) {
      const a = blocs.pop()!;
      b = { debut: a.debut, fin: b.fin, larg: a.larg + b.larg, somme: a.somme + b.somme - b.n * a.larg, n: a.n + b.n };
    }
    blocs.push(b);
  });
  const out: number[] = [];
  for (const b of blocs) {
    let g = Math.max(min, Math.min(max - b.larg, b.somme / b.n));
    for (let i = b.debut; i <= b.fin; i++) { out[i] = g + largeurs[i]! / 2; g += largeurs[i]!; }
  }
  return out;
}
