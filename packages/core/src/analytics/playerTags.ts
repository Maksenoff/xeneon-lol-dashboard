/**
 * Tags de performance d'un joueur, calculés sur ses parties récentes et comparés à des repères par rôle.
 *
 * Niveaux : `elite` (très au-dessus, affiché « brillant »), `good` (au-dessus de la moyenne),
 * `bad` (en dessous), `awful` (très en dessous, affiché en noir). Entre les deux : aucun tag.
 * Les repères ci-dessous sont des ordres de grandeur courants du jeu (pas des statistiques officielles) ;
 * ils servent à situer un joueur, jamais à le juger : chaque tag affiche le chiffre qui le justifie.
 */
import { kdaRatio, minutes, type GameRow } from './rows.js';

export type TagLevel = 'elite' | 'good' | 'bad' | 'awful';

export interface PlayerTag {
  id: string;
  label: string;
  level: TagLevel;
  /** Le chiffre précis, ex. « 8,1 CS/min (repère du rôle : 6,9) ». */
  hint: string;
  /** Ce que le tag veut dire. */
  explain: string;
}

/** Repères par rôle (clé `ALL` pour les parties sans rôle). */
export const BENCHMARKS = {
  csPerMin: { TOP: 6.4, JUNGLE: 5.0, MIDDLE: 6.9, BOTTOM: 7.2, UTILITY: 1.3, ALL: 6.0 },
  visionPerMin: { TOP: 0.8, JUNGLE: 1.15, MIDDLE: 0.9, BOTTOM: 0.85, UTILITY: 2.3, ALL: 1.0 },
  killParticipation: { TOP: 0.5, JUNGLE: 0.62, MIDDLE: 0.58, BOTTOM: 0.6, UTILITY: 0.66, ALL: 0.58 },
  damageShare: { TOP: 0.22, JUNGLE: 0.16, MIDDLE: 0.25, BOTTOM: 0.28, UTILITY: 0.08, ALL: 0.2 },
  deaths: { ALL: 5.5 },
  kda: { ALL: 2.8 },
} as const;

/** Rapport valeur/repère à partir duquel un tag apparaît. */
const THRESHOLDS = { elite: 1.3, good: 1.1, bad: 0.88, awful: 0.7 } as const;
export const MIN_TAG_GAMES = 8;
export const TAG_WINDOW = 20;

function levelOf(ratio: number): TagLevel | null {
  if (ratio >= THRESHOLDS.elite) return 'elite';
  if (ratio >= THRESHOLDS.good) return 'good';
  if (ratio <= THRESHOLDS.awful) return 'awful';
  if (ratio <= THRESHOLDS.bad) return 'bad';
  return null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fr = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
const bench = (table: Record<string, number>, role: string | null) => table[role && role in table ? role : 'ALL']!;

interface Metric {
  id: string;
  /** Valeur de la partie, null si absente. */
  value: (r: GameRow) => number | null;
  table: Record<string, number>;
  /** true si une valeur BASSE est meilleure (morts). */
  lowerIsBetter?: boolean;
  labels: Record<TagLevel, string>;
  explain: string;
  unit: (v: number, ref: number) => string;
}

const METRICS: Metric[] = [
  {
    id: 'farm', value: (r) => (r.cs / minutes(r)), table: BENCHMARKS.csPerMin,
    labels: { elite: 'Farming d’élite', good: 'Bon farming', bad: 'Farming faible', awful: 'Farming très faible' },
    explain: 'Sbires et monstres tués par minute, comparés au repère du rôle.',
    unit: (v, ref) => `${fr(v)} CS/min (repère du rôle : ${fr(ref)})`,
  },
  {
    id: 'vision', value: (r) => r.vision / minutes(r), table: BENCHMARKS.visionPerMin,
    labels: { elite: 'Maître de la vision', good: 'Bonne vision', bad: 'Peu de vision', awful: 'Quasi aveugle' },
    explain: 'Score de vision par minute, comparé au repère du rôle.',
    unit: (v, ref) => `${fr(v, 2)} vision/min (repère : ${fr(ref, 2)})`,
  },
  {
    id: 'kp', value: (r) => r.killParticipation, table: BENCHMARKS.killParticipation,
    labels: { elite: 'Toujours dans l’action', good: 'Très présent', bad: 'Peu présent', awful: 'Souvent absent' },
    explain: 'Part des kills de l’équipe auxquels le joueur participe.',
    unit: (v, ref) => `${Math.round(v * 100)} % de participation (repère : ${Math.round(ref * 100)} %)`,
  },
  {
    id: 'damage', value: (r) => r.damageShare, table: BENCHMARKS.damageShare,
    labels: { elite: 'Dégâts monstrueux', good: 'Gros dégâts', bad: 'Dégâts faibles', awful: 'Dégâts très faibles' },
    explain: 'Part des dégâts de l’équipe infligés aux champions.',
    unit: (v, ref) => `${Math.round(v * 100)} % des dégâts de l’équipe (repère : ${Math.round(ref * 100)} %)`,
  },
  {
    id: 'survival', value: (r) => r.deaths, table: BENCHMARKS.deaths, lowerIsBetter: true,
    labels: { elite: 'Intouchable', good: 'Survivant', bad: 'Meurt souvent', awful: 'Meurt énormément' },
    explain: 'Nombre de morts par partie (moins = mieux).',
    unit: (v, ref) => `${fr(v)} morts par partie (repère : ${fr(ref)})`,
  },
  {
    id: 'kda', value: (r) => Math.min(kdaRatio(r), 12), table: BENCHMARKS.kda,
    labels: { elite: 'KDA exceptionnel', good: 'Bon KDA', bad: 'KDA bas', awful: 'KDA très bas' },
    explain: '(Kills + assists) / morts, plafonné à 12 par partie.',
    unit: (v, ref) => `KDA moyen ${fr(v)} (repère : ${fr(ref)})`,
  },
];

export function computePlayerTags(rows: readonly GameRow[], opts: { window?: number } = {}): PlayerTag[] {
  const games = rows.filter((r) => !r.remake).sort((a, b) => b.gameStart - a.gameStart).slice(0, opts.window ?? TAG_WINDOW);
  if (games.length < MIN_TAG_GAMES) return [];
  const tags: PlayerTag[] = [];

  for (const m of METRICS) {
    const ratios: number[] = [];
    const values: number[] = [];
    const refs: number[] = [];
    for (const g of games) {
      const v = m.value(g);
      if (v === null) continue;
      const ref = bench(m.table, g.position);
      values.push(v);
      refs.push(ref);
      ratios.push(m.lowerIsBetter ? ref / Math.max(v, 0.5) : v / ref);
    }
    if (ratios.length < MIN_TAG_GAMES) continue;
    const level = levelOf(mean(ratios)!);
    if (level) tags.push({ id: m.id, label: m.labels[level], level, hint: m.unit(mean(values)!, mean(refs)!), explain: m.explain });
  }

  // Résultats : winrate et série en cours.
  const wins = games.filter((g) => g.win).length;
  const wr = wins / games.length;
  const wrLevel: TagLevel | null = wr >= 0.7 ? 'elite' : wr >= 0.56 ? 'good' : wr <= 0.32 ? 'awful' : wr <= 0.44 ? 'bad' : null;
  if (wrLevel) {
    const label = { elite: 'Série de feu', good: 'En forme', bad: 'En difficulté', awful: 'Au fond du trou' }[wrLevel];
    tags.push({ id: 'form', label, level: wrLevel, hint: `${Math.round(wr * 100)} % de victoires sur ${games.length} parties`, explain: 'Winrate sur les parties récentes.' });
  }
  let streak = 0;
  for (const g of games) {
    if (g.win === games[0]!.win) streak++;
    else break;
  }
  if (streak >= 3) {
    const w = games[0]!.win;
    const level: TagLevel = w ? (streak >= 6 ? 'elite' : 'good') : streak >= 6 ? 'awful' : 'bad';
    tags.push({ id: 'streak', label: `${streak} ${w ? 'V' : 'D'} d’affilée`, level, hint: `${streak} ${w ? 'victoires' : 'défaites'} consécutives`, explain: 'Série en cours.' });
  }

  // Faits marquants.
  const solo = mean(games.map((g) => g.soloKills).filter((x): x is number => x !== null));
  if (solo !== null && solo >= 1.2) tags.push({ id: 'duelist', label: 'Duelliste', level: solo >= 2.5 ? 'elite' : 'good', hint: `${fr(solo)} solo kills par partie`, explain: 'Kills obtenus seul, sans aide.' });
  const steals = games.reduce((s, g) => s + (g.epicSteals ?? 0), 0);
  if (steals >= 2) tags.push({ id: 'steals', label: 'Voleur d’objectifs', level: steals >= 4 ? 'elite' : 'good', hint: `${steals} objectifs épiques volés`, explain: 'Dragons, Nashors ou Hérauts volés à l’adversaire.' });
  const pentas = games.reduce((s, g) => s + g.pentaKills, 0);
  const quadras = games.reduce((s, g) => s + g.quadraKills, 0);
  if (pentas > 0) tags.push({ id: 'penta', label: pentas > 1 ? `${pentas} pentakills` : 'Pentakill', level: 'elite', hint: `${pentas} pentakill(s) sur ${games.length} parties`, explain: 'Cinq adversaires éliminés d’affilée.' });
  else if (quadras >= 2) tags.push({ id: 'quadra', label: `${quadras} quadrakills`, level: 'good', hint: `${quadras} quadrakills sur ${games.length} parties`, explain: 'Quatre adversaires éliminés d’affilée.' });

  const rank: Record<TagLevel, number> = { elite: 0, awful: 1, good: 2, bad: 3 };
  return tags.sort((a, b) => rank[a.level] - rank[b.level]);
}
