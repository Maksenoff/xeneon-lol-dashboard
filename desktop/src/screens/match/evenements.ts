/**
 * Lecture « par évènements » du déroulé : marqueurs de la courbe, moments décisifs et clutch.
 * Tout est déduit des données déjà stockées (écart d'or par minute, meurtres, objectifs) : aucune requête, aucun score nouveau.
 */
import type { CompactTimeline, GameRow, ObjectiveEvent } from '@xeneon/core';
import { formatDuration } from '../../format';
import { nombre, nomJoueur } from './donnees';

export type TypeEvt = 'sang' | 'multi' | 'combat' | 'dragon' | 'nashor' | 'heraut' | 'larves' | 'inhibiteur' | 'tour' | 'ame' | 'bascule';
export type Equipe = 100 | 200;

export interface Marqueur {
  id: string;
  t: number;
  type: TypeEvt;
  /** Sous-type Riot du dragon (FIRE_DRAGON…). */
  detail?: string;
  equipe: Equipe | 0;
  /** Nombre de victimes d'un multi-kill ou de kills d'un combat. */
  n?: number;
  titre: string;
  lignes: string[];
  /** Acteur principal (participantId). */
  joueur?: number;
}

export interface Decisif extends Marqueur {
  /** Or d'écart réellement gagné en 3 minutes (valeur affichée). */
  gain: number;
  /** Sert UNIQUEMENT à classer les moments : gain + bonus d'importance. Ne jamais l'afficher. */
  poids: number;
  /** L'équipe n'a plus jamais perdu l'avantage d'or après l'évènement. */
  garde: boolean;
}

export interface Clutch {
  joueur: number;
  equipe: Equipe;
  t: number;
  titre: string;
  retard: number;
  avant: number;
  apres: number;
  type: 'multi' | 'combat';
  n: number;
  /** Vrai retournement (retard comblé d'au moins 400 or) ou simple fait d'armes. */
  vrai: boolean;
}

export interface CarteExtra { id: string; titre: string; valeur: string; detail: string; icone: 'combat' | 'remontada' | 'vol' | 'sang' | 'domination'; equipe: Equipe | 0 }

export const mmss = (ms: number): string => formatDuration(ms / 1000);
export const nomEquipe = (e: number): string => (e === 200 ? 'rouge' : 'bleue');
const MULTI = ['', '', 'Double', 'Triple', 'Quadra', 'Penta'];

export interface Meurtre { t: number; tueur: number; victime: number }
export const meurtres = (c: CompactTimeline): Meurtre[] => (c.kills ?? []).map(([t, tueur, victime]) => ({ t, tueur, victime }));

/** Séries de meurtres d'un même joueur, chacun à moins de 10 s du précédent (règle des multi-kills du jeu). */
export function multiKills(ms: Meurtre[], minimum = 3): Array<{ t: number; joueur: number; n: number }> {
  const out: Array<{ t: number; joueur: number; n: number }> = [];
  const en: Map<number, { dernier: number; n: number }> = new Map();
  const clore = (joueur: number) => {
    const s = en.get(joueur);
    if (s && s.n >= minimum) out.push({ t: s.dernier, joueur, n: Math.min(5, s.n) });
    en.delete(joueur);
  };
  for (const m of [...ms].sort((a, b) => a.t - b.t)) {
    for (const [j, s] of en) if (m.t - s.dernier > 10_000) clore(j);
    const s = en.get(m.tueur);
    if (s) { s.n += 1; s.dernier = m.t; } else en.set(m.tueur, { dernier: m.t, n: 1 });
  }
  for (const j of [...en.keys()]) clore(j);
  return out.sort((a, b) => a.t - b.t);
}

export interface Combat { t: number; fin: number; bleu: number; rouge: number; gagnant: Equipe | 0; ace: Equipe | null; meilleur: number; meilleurN: number }

/** Combats : au moins 4 meurtres, chacun à moins de 15 s du précédent. */
export function combats(ms: Meurtre[], equipeDe: (pid: number) => number, minimum = 4): Combat[] {
  const tri = [...ms].sort((a, b) => a.t - b.t);
  const groupes: Meurtre[][] = [];
  for (const m of tri) {
    const g = groupes.at(-1);
    if (g && m.t - g.at(-1)!.t <= 15_000) g.push(m);
    else groupes.push([m]);
  }
  return groupes.filter((g) => g.length >= minimum).map((g) => {
    const bleu = g.filter((m) => equipeDe(m.tueur) === 100).length;
    const rouge = g.filter((m) => equipeDe(m.tueur) === 200).length;
    const morts = (e: number) => new Set(g.filter((m) => equipeDe(m.victime) === e).map((m) => m.victime)).size;
    const par = new Map<number, number>();
    for (const m of g) par.set(m.tueur, (par.get(m.tueur) ?? 0) + 1);
    const [meilleur, meilleurN] = [...par.entries()].sort((a, b) => b[1] - a[1])[0]!;
    return { t: g[0]!.t, fin: g.at(-1)!.t, bleu, rouge, gagnant: bleu === rouge ? 0 : bleu > rouge ? 100 : 200, ace: morts(100) >= 5 ? 100 : morts(200) >= 5 ? 200 : null, meilleur, meilleurN };
  });
}

/** Écart d'or (bleu − rouge) à un instant, lu à la minute la plus proche (+ décalage en minutes). */
export function ecartA(c: CompactTimeline, tMs: number, decalageMin = 0): number {
  const i = Math.max(0, Math.min(c.goldDiff.length - 1, Math.round(tMs / 60_000 + decalageMin)));
  return c.goldDiff[i] ?? 0;
}
export const vue = (d: number, equipe: number): number => (equipe === 200 ? -d : d);
export const phraseEcart = (d: number): string => (d === 0 ? 'égalité' : `${d > 0 ? 'Bleue' : 'Rouge'} +${nombre(Math.abs(Math.round(d)))}`);
const signe = (n: number) => `${n >= 0 ? '+' : '−'}${nombre(Math.abs(Math.round(n)))}`;

const DRAGONS: Record<string, string> = {
  FIRE_DRAGON: 'Dragon des flammes', WATER_DRAGON: 'Dragon des océans', EARTH_DRAGON: 'Dragon des montagnes', AIR_DRAGON: 'Dragon des nuages',
  HEXTECH_DRAGON: 'Dragon hextech', CHEMTECH_DRAGON: 'Dragon chimtech', ELDER_DRAGON: 'Dragon ancestral',
};

export interface Analyse { marqueurs: Marqueur[]; decisifs: Decisif[]; clutch: Clutch | null; extras: CarteExtra[] }

/** Kills d'un multi-kill terminé à `t` : du plus ancien au plus récent. */
export function serieDe(ms: Meurtre[], joueur: number, t: number): Meurtre[] {
  const siens = ms.filter((m) => m.tueur === joueur && m.t <= t).sort((a, b) => b.t - a.t);
  const out: Meurtre[] = [];
  for (const m of siens) {
    if (out.length && out.at(-1)!.t - m.t > 10_000) break;
    out.push(m);
  }
  return out.reverse();
}

export function analyser(c: CompactTimeline, rows: readonly GameRow[], nomChamp: (r: GameRow) => string): Analyse {
  const equipeDe = (pid: number): number => rows[pid - 1]?.teamId ?? 0;
  const qui = (pid: number): string => nomJoueur(rows[pid - 1]);
  const champ = (pid: number): string => (rows[pid - 1] ? nomChamp(rows[pid - 1]!) : '?');
  const ms = meurtres(c);
  const gagnant = c.winner;
  const garde = (t: number, equipe: number) => {
    const depuis = Math.min(c.goldDiff.length - 1, Math.round(t / 60_000) + 3);
    return c.goldDiff.slice(depuis).every((d) => vue(d, equipe) > 0);
  };
  const avantApres = (t: number, equipe: number) => ({ avant: vue(ecartA(c, t), equipe), apres: vue(ecartA(c, t, 3), equipe) });
  const marqueurs: Marqueur[] = [];

  const sang = c.keyPoints.find((k) => k.id === 'first_blood');
  if (sang?.killer && sang.victim) {
    marqueurs.push({ id: 'sang', t: sang.t, type: 'sang', equipe: equipeDe(sang.killer) as Equipe, joueur: sang.killer, titre: 'Premier sang', lignes: [`${qui(sang.killer)} (${champ(sang.killer)}) élimine ${qui(sang.victim)} (${champ(sang.victim)}).`] });
  }
  for (const m of multiKills(ms)) {
    const e = equipeDe(m.joueur) as Equipe;
    const { avant, apres } = avantApres(m.t, e);
    marqueurs.push({ id: `multi${m.t}`, t: m.t, type: 'multi', equipe: e, n: m.n, joueur: m.joueur, titre: `${MULTI[m.n]} kill`, lignes: [`${qui(m.joueur)} (${champ(m.joueur)}), équipe ${nomEquipe(e)}.`, `Écart d'or pour son équipe : ${signe(avant)} → ${signe(apres)} trois minutes plus tard.`] });
  }
  const cb = combats(ms, equipeDe);
  for (const f of cb) {
    const e = (f.gagnant || 100) as Equipe;
    const { avant, apres } = avantApres(f.t, e);
    const titre = f.ace ? `ACE de l'équipe ${nomEquipe(f.ace === 100 ? 200 : 100)}` : f.gagnant ? `Combat remporté par l'équipe ${nomEquipe(f.gagnant)}` : 'Combat indécis';
    marqueurs.push({ id: `combat${f.t}`, t: f.t, type: 'combat', equipe: f.gagnant, n: f.bleu + f.rouge, joueur: f.meilleur, titre, lignes: [`${f.bleu} kill${f.bleu > 1 ? 's' : ''} bleus contre ${f.rouge} rouge${f.rouge > 1 ? 's' : ''} en ${Math.max(1, Math.round((f.fin - f.t) / 1000))} s.`, ...(f.meilleurN > 1 ? [`Meilleur du combat : ${qui(f.meilleur)} (${champ(f.meilleur)}), ${f.meilleurN} kills.`] : []), ...(f.gagnant ? [`Écart d'or pour les ${nomEquipe(f.gagnant)}s : ${signe(avant)} → ${signe(apres)}.`] : [])] });
  }
  let nbDragons: Record<number, number> = { 100: 0, 200: 0 };
  let premiereTour = false;
  const objs: ObjectiveEvent[] = [...c.objectives].sort((a, b) => a.t - b.t);
  for (const o of objs) {
    const e = o.teamId as Equipe;
    const ligne = `Pris par l'équipe ${nomEquipe(e)}, écart d'or : ${phraseEcart(ecartA(c, o.t))}.`;
    if (o.kind === 'dragon') {
      nbDragons = { ...nbDragons, [e]: nbDragons[e]! + 1 };
      const ame = nbDragons[e] === 4;
      marqueurs.push({ id: `d${o.t}`, t: o.t, type: ame ? 'ame' : 'dragon', detail: o.detail, equipe: e, titre: ame ? `Âme du dragon (${(DRAGONS[o.detail ?? ''] ?? 'Dragon').toLowerCase()})` : (DRAGONS[o.detail ?? ''] ?? 'Dragon'), lignes: [ligne, `${nbDragons[e]}ᵉ dragon de l'équipe.`] });
    } else if (o.kind === 'baron') marqueurs.push({ id: `n${o.t}`, t: o.t, type: 'nashor', equipe: e, titre: 'Nashor', lignes: [ligne] });
    else if (o.kind === 'herald') marqueurs.push({ id: `h${o.t}`, t: o.t, type: 'heraut', equipe: e, titre: 'Héraut de la Faille', lignes: [ligne] });
    else if (o.kind === 'grubs') marqueurs.push({ id: `l${o.t}`, t: o.t, type: 'larves', equipe: e, titre: 'Larves du Néant', lignes: [ligne] });
    else if (o.kind === 'inhibitor') marqueurs.push({ id: `i${o.t}`, t: o.t, type: 'inhibiteur', equipe: e, titre: 'Inhibiteur détruit', lignes: [ligne] });
    else if (o.kind === 'tower') {
      marqueurs.push({ id: `t${o.t}`, t: o.t, type: 'tour', equipe: e, titre: premiereTour ? 'Tour détruite' : 'Première tour', lignes: [ligne] });
      premiereTour = true;
    }
  }
  const bascule = c.keyPoints.find((k) => k.id === 'turning_point');
  if (bascule?.teamId) {
    marqueurs.push({ id: 'bascule', t: bascule.t, type: 'bascule', equipe: bascule.teamId as Equipe, titre: 'La partie bascule', lignes: [`L'équipe ${nomEquipe(bascule.teamId)} passe devant pour de bon, après un retard maximal de ${nombre(Math.round(bascule.gold ?? c.winnerMaxDeficit))} or.`] });
  }
  marqueurs.sort((a, b) => a.t - b.t);

  // Moments décisifs : les évènements qui ont le plus fait pencher l'écart d'or en faveur de leur équipe.
  const candidats: Decisif[] = marqueurs
    .filter((m) => m.equipe !== 0 && ['multi', 'combat', 'nashor', 'ame', 'bascule'].includes(m.type))
    .map((m) => {
      const e = m.equipe as Equipe;
      const { avant, apres } = avantApres(m.t, e);
      const bonus = m.type === 'nashor' || m.type === 'ame' ? 1500 : m.type === 'bascule' ? 4000 : 0;
      return { ...m, gain: apres - avant, poids: apres - avant + bonus, garde: garde(m.t, e) };
    })
    .filter((m) => m.poids > 0 || m.type === 'bascule');
  const decisifs = [...candidats].sort((a, b) => b.poids - a.poids).slice(0, 5).sort((a, b) => a.t - b.t).map((m): Decisif => {
    const e = m.equipe as Equipe;
    const lignes = [...m.lignes];
    if (m.type === 'multi' && m.joueur) {
      const apres = ms.filter((k) => k.tueur === m.joueur && k.t > m.t && k.t <= m.t + 600_000).length;
      lignes.push(apres > 0 ? `Il enchaîne avec ${apres} kill${apres > 1 ? 's' : ''} dans les 10 minutes qui suivent.` : 'Il ne marquera plus de kill dans les 10 minutes qui suivent.');
    }
    if (m.type === 'combat') {
      const suite = marqueurs.find((x) => x.equipe === e && ['nashor', 'ame', 'inhibiteur', 'dragon', 'heraut'].includes(x.type) && x.t > m.t && x.t - m.t <= 120_000);
      if (suite) lignes.push(`Converti en objectif : ${suite.titre.toLowerCase()} ${Math.round((suite.t - m.t) / 1000)} s plus tard.`);
    }
    lignes.push(gagnant === null ? '' : m.garde ? (e === gagnant ? 'L’équipe ne perdra plus jamais l’avantage d’or et remporte la partie.' : 'L’équipe ne perdra plus l’avantage d’or, mais ne remporte pas la partie.') : e === gagnant ? 'L’équipe gagnera la partie.' : 'L’équipe perdra pourtant la partie.');
    return { ...m, lignes: lignes.filter(Boolean) };
  });

  // Clutch : le meilleur retournement (multi-kill ou meilleur du combat) réussi alors que son équipe était menée.
  const cand: Clutch[] = [];
  for (const m of marqueurs) {
    if (!m.joueur || m.equipe === 0 || (m.type !== 'multi' && m.type !== 'combat')) continue;
    const e = m.equipe as Equipe;
    const { avant, apres } = avantApres(m.t, e);
    const meilleur = m.type === 'combat' ? (combats(ms, equipeDe).find((f) => f.t === m.t)?.meilleurN ?? 0) : (m.n ?? 0);
    if (meilleur < 3) continue;
    cand.push({ joueur: m.joueur, equipe: e, t: m.t, titre: m.type === 'multi' ? m.titre : `${meilleur} kills dans un combat`, retard: Math.max(0, -avant), avant, apres, type: m.type, n: meilleur, vrai: false });
  }
  const parGain = (a: Clutch, b: Clutch) => b.apres - b.avant - (a.apres - a.avant);
  const vrais = cand.filter((x) => x.retard > 0 && x.apres - x.avant >= 400);
  const choisi = vrais.filter((x) => gagnant === null || x.equipe === gagnant).sort(parGain)[0] ?? vrais.sort(parGain)[0];
  const secours = cand.filter((x) => gagnant === null || x.equipe === gagnant).sort(parGain)[0] ?? cand.sort(parGain)[0];
  const clutch: Clutch | null = choisi ? { ...choisi, vrai: true } : secours ? { ...secours, vrai: false } : null;

  const extras: CarteExtra[] = [];
  const meilleurCombat = [...cb].filter((f) => f.gagnant).map((f) => ({ f, gain: avantApres(f.t, f.gagnant as Equipe).apres - avantApres(f.t, f.gagnant as Equipe).avant })).sort((a, b) => b.gain - a.gain)[0];
  if (meilleurCombat) extras.push({ id: 'combat', titre: 'Combat décisif', valeur: `${Math.max(meilleurCombat.f.bleu, meilleurCombat.f.rouge)}–${Math.min(meilleurCombat.f.bleu, meilleurCombat.f.rouge)} à ${mmss(meilleurCombat.f.t)}`, detail: `Pour l'équipe ${nomEquipe(meilleurCombat.f.gagnant)} : ${signe(meilleurCombat.gain)} or d'écart en trois minutes.`, icone: 'combat', equipe: meilleurCombat.f.gagnant });
  if (c.comeback && gagnant) extras.push({ id: 'remontada', titre: 'Remontada', valeur: `${nombre(Math.round(c.winnerMaxDeficit))} or`, detail: `Menée jusqu'à ${nombre(Math.round(c.winnerMaxDeficit))} or, l'équipe ${nomEquipe(gagnant)} renverse la partie.`, icone: 'remontada', equipe: gagnant as Equipe });
  else if (gagnant && c.goldDiff.length > 2) {
    const d = c.goldDiff.map((x) => vue(x, gagnant));
    const premier = d.findIndex((_, i) => d.slice(i).every((x) => x > 0));
    if (premier >= 0) extras.push({ id: 'domination', titre: premier <= 8 ? 'Domination' : 'Avantage durable', valeur: `dès ${premier} min`, detail: `L'équipe ${nomEquipe(gagnant)} est devant au classement d'or dès la ${premier}ᵉ minute, et ne lâche plus.`, icone: 'domination', equipe: gagnant as Equipe });
  }
  const voleur = rows.map((r, i) => ({ r, i })).filter((x) => (x.r.epicSteals ?? 0) > 0).sort((a, b) => (b.r.epicSteals ?? 0) - (a.r.epicSteals ?? 0))[0];
  if (voleur) extras.push({ id: 'vol', titre: 'Objectif volé', valeur: nomJoueur(voleur.r), detail: `${nomChamp(voleur.r)} : ${voleur.r.epicSteals} objectif${(voleur.r.epicSteals ?? 0) > 1 ? 's' : ''} épique${(voleur.r.epicSteals ?? 0) > 1 ? 's' : ''} volé${(voleur.r.epicSteals ?? 0) > 1 ? 's' : ''} (la minute exacte n'est pas fournie par Riot).`, icone: 'vol', equipe: voleur.r.teamId as Equipe });
  else if (sang?.killer) {
    const e = equipeDe(sang.killer);
    extras.push({ id: 'sang', titre: 'Premier sang', valeur: qui(sang.killer), detail: `${champ(sang.killer)} à ${mmss(sang.t)}. L'équipe ${nomEquipe(e)} ${e === gagnant ? 'remportera la partie' : 'perdra la partie'}.`, icone: 'sang', equipe: e as Equipe });
  }
  return { marqueurs, decisifs, clutch, extras };
}
