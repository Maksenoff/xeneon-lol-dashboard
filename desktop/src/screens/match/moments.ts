/**
 * Moments décisifs du déroulé : clutch, tournant et avances confirmées.
 * Tout est déduit des données déjà stockées : aucune requête, aucun score nouveau.
 */
import type { CompactTimeline, GameRow } from '@xeneon/core';
import { combats, ecartA, meurtres, serieDe, vue, type Clutch, type Equipe, type Marqueur, type Meurtre } from './evenements';
import { nomJoueur } from './donnees';

/** On regarde ce qui change dans les 3 minutes qui suivent (l'écart d'or est relevé à la minute). */
const SUITE_MS = 180_000;
/** Un objectif pris moins de 2 minutes après un combat gagné en est la conséquence : une seule carte. */
const ENCHAINE_MS = 120_000;

export interface Moment {
  id: string;
  sorte: 'tournant' | 'avance';
  t: number;
  equipe: Equipe;
  titre: string;
  phrase: string;
  /** Champion illustré (participantId), sinon `objectif`. */
  heros?: number;
  objectif?: Marqueur;
  elimines: Meurtre[];
  /** Dragons de l'équipe, pour une âme. */
  dragons?: Marqueur[];
  /** Ce que l'équipe a pris ensuite. */
  suite: Marqueur[];
  /** Écart d'or (bleu − rouge) au moment, puis 3 minutes plus tard. */
  avant: number;
  apres: number;
  /** Retard comblé (tournant seulement). */
  retard?: number;
}

export interface FaitClutch extends Clutch {
  elimines: Meurtre[];
  dureeS: number;
  suite: Marqueur[];
  /** Écart d'or du joueur face à son vis-à-vis. Absent si la timeline date d'avant la version 3. */
  duel: { adversaire: number; avant: number; apres: number } | null;
}

export const couleur = (e: number): string => (e === 200 ? 'Rouge' : 'Bleu');
const OBJECTIFS = ['nashor', 'ame', 'dragon', 'heraut', 'larves', 'inhibiteur', 'tour'];

export function suiteDe(marqueurs: readonly Marqueur[], equipe: number, t: number): Marqueur[] {
  return marqueurs.filter((m) => m.equipe === equipe && OBJECTIFS.includes(m.type) && m.t > t && m.t - t <= SUITE_MS);
}

/** Écart d'or face au vis-à-vis de lane, du point de vue du joueur. */
export function ecartDuel(c: CompactTimeline, joueur: number, t: number): FaitClutch['duel'] {
  const l = c.laneGold?.find((x) => x.blue === joueur || x.red === joueur);
  if (!l || l.diff.length === 0) return null;
  const bleu = l.blue === joueur;
  const lire = (min: number) => (bleu ? 1 : -1) * l.diff[Math.max(0, Math.min(l.diff.length - 1, Math.round(min)))]!;
  return { adversaire: bleu ? l.red : l.blue, avant: lire(t / 60_000), apres: lire(t / 60_000 + 3) };
}

export function completerClutch(c: CompactTimeline, clutch: Clutch, marqueurs: readonly Marqueur[], equipeDe: (pid: number) => number): FaitClutch {
  const ms = meurtres(c);
  const combat = combats(ms, equipeDe).find((f) => f.t === clutch.t);
  const elimines = clutch.type === 'multi' || !combat ? serieDe(ms, clutch.joueur, clutch.t) : ms.filter((m) => m.tueur === clutch.joueur && m.t >= combat.t && m.t <= combat.fin);
  const debut = elimines[0]?.t ?? clutch.t;
  const fin = elimines.at(-1)?.t ?? clutch.t;
  return { ...clutch, elimines, dureeS: Math.max(1, Math.round((fin - debut) / 1000)), suite: suiteDe(marqueurs, clutch.equipe, fin), duel: ecartDuel(c, clutch.joueur, clutch.t) };
}

const liste = (noms: string[]): string => (noms.length < 2 ? (noms[0] ?? '') : `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`);

/** Le tournant, puis les moments où l'équipe gagnante, déjà devant, a encore creusé l'écart. Trois au plus, dans l'ordre. */
export function moments(c: CompactTimeline, rows: readonly GameRow[], marqueurs: readonly Marqueur[], clutch: Clutch | null, maximum = 3): Moment[] {
  const equipeDe = (pid: number): number => rows[pid - 1]?.teamId ?? 0;
  const ms = meurtres(c);
  const cb = combats(ms, equipeDe);
  const base = (t: number) => ({ avant: ecartA(c, t), apres: ecartA(c, t, 3) });
  const candidats: Array<Moment & { poids: number }> = [];

  const bascule = c.keyPoints.find((k) => k.id === 'turning_point');
  if (bascule?.teamId === 100 || bascule?.teamId === 200) {
    const equipe = bascule.teamId;
    const juste = ms.filter((m) => equipeDe(m.tueur) === equipe && m.t <= bascule.t && bascule.t - m.t <= 60_000);
    const tueurs = [...new Set(juste.map((m) => m.tueur))];
    const suite = suiteDe(marqueurs, equipe, bascule.t);
    const debut = juste.length ? `${liste(tueurs.map((p) => nomJoueur(rows[p - 1])))} ${tueurs.length > 1 ? 'font' : 'fait'} ${juste.length} kill${juste.length > 1 ? 's' : ''} juste avant. ` : '';
    candidats.push({ id: 'tournant', sorte: 'tournant', t: bascule.t, equipe, titre: `${couleur(equipe)} passe devant`, phrase: `${debut}${couleur(equipe)} ne sera plus jamais derrière.`, heros: tueurs[0], objectif: tueurs[0] ? undefined : suite[0], elimines: juste, suite, ...base(bascule.t), retard: Math.round(bascule.gold ?? c.winnerMaxDeficit), poids: Infinity });
  }

  const avance = (t: number, equipe: number) => {
    const { avant, apres } = base(t);
    return { avant: vue(avant, equipe), gain: vue(apres, equipe) - vue(avant, equipe) };
  };
  const retenir = (equipe: number) => c.winner === null || equipe === c.winner;
  const pris = new Set<string>();
  for (const f of cb) {
    if (!f.gagnant || !retenir(f.gagnant)) continue;
    const e = f.gagnant;
    const { avant, gain } = avance(f.t, e);
    if (avant <= 0 || gain <= 0) continue;
    const gros = marqueurs.find((m) => m.equipe === e && (m.type === 'nashor' || m.type === 'ame') && m.t > f.t && m.t - f.t <= ENCHAINE_MS);
    if (gros) pris.add(gros.id);
    const elimines = ms.filter((m) => m.t >= f.t && m.t <= f.fin);
    const score = `${Math.max(f.bleu, f.rouge)}–${Math.min(f.bleu, f.rouge)}`;
    const nomObjet = gros?.type === 'nashor' ? 'Nashor' : 'âme du dragon';
    candidats.push({
      id: `combat${f.t}`, sorte: 'avance', t: f.t, equipe: e,
      titre: f.ace ? `ACE${gros ? `, puis ${nomObjet}` : ''}` : `Combat gagné ${score}${gros ? `, puis ${nomObjet}` : ''}`,
      phrase: gros ? `${gros.type === 'nashor' ? 'Nashor pris' : 'Âme prise'} ${Math.round((gros.t - f.t) / 1000)} secondes après le début du combat.` : `${nomJoueur(rows[f.meilleur - 1])} est le meilleur du combat avec ${f.meilleurN} kill${f.meilleurN > 1 ? 's' : ''}.`,
      heros: gros ? undefined : f.meilleur, objectif: gros, elimines, suite: suiteDe(marqueurs, e, f.fin), ...base(f.t), poids: gain + (gros ? 1500 : 0),
    });
  }
  for (const m of marqueurs) {
    if ((m.type !== 'nashor' && m.type !== 'ame') || m.equipe === 0 || pris.has(m.id) || !retenir(m.equipe)) continue;
    const { avant, gain } = avance(m.t, m.equipe);
    if (avant <= 0 || gain <= 0) continue;
    const ame = m.type === 'ame';
    candidats.push({
      id: m.id, sorte: 'avance', t: m.t, equipe: m.equipe, titre: ame ? 'Âme du dragon' : 'Nashor',
      phrase: ame ? `4e dragon de ${couleur(m.equipe)}. Le bonus reste jusqu’à la fin.` : `${couleur(m.equipe)} prend le Nashor alors qu’il est déjà devant.`,
      objectif: m, elimines: [], dragons: ame ? marqueurs.filter((x) => x.equipe === m.equipe && (x.type === 'dragon' || x.type === 'ame') && x.t <= m.t).slice(-4) : undefined,
      suite: suiteDe(marqueurs, m.equipe, m.t), ...base(m.t), poids: gain + 1500,
    });
  }

  const choisis: Moment[] = [];
  for (const { poids: _poids, ...m } of candidats.sort((a, b) => b.poids - a.poids)) {
    if (choisis.length >= maximum) break;
    // Un même instant ne remplit pas deux cartes, et le clutch a déjà la sienne.
    const doublon = [...choisis.map((x) => x.t), ...(clutch ? [clutch.t] : [])].some((t) => Math.abs(t - m.t) < 60_000);
    if (m.sorte === 'tournant' || !doublon) choisis.push(m);
  }
  return choisis.sort((a, b) => a.t - b.t);
}
