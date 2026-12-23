/**
 * Timeline Match-V5 → version COMPACTE (quelques Ko au lieu de plusieurs Mo) : écarts d'or et de CS par minute,
 * duels de lane à 10/15 min, objectifs, ordre d'achat des objets, ordre des compétences, points clés.
 * On ne stocke jamais le JSON brut de Riot.
 *
 * Convention : tous les écarts sont du point de vue de l'équipe BLEUE (100) : positif = l'équipe bleue mène.
 */
import { POSITION_ORDER } from '../domain/positions.js';
import type { MatchDto, MatchTimelineDto, MatchTimelineEvent } from '../riot/types.js';

/**
 * 2 : ajout de la liste des meurtres (`kills`) pour reconstituer combats, multi-kills et séries.
 * 3 : ajout de l'écart d'or par minute de chaque duel de lane (`laneGold`).
 */
export const COMPACT_VERSION = 3;
/** Retard d'or (équipe gagnante) à partir duquel une victoire est qualifiée de « remontada ». */
export const COMEBACK_DEFICIT_GOLD = 3000;

export type ObjectiveKind = 'dragon' | 'herald' | 'baron' | 'grubs' | 'tower' | 'inhibitor';

export interface ObjectiveEvent {
  /** Millisecondes depuis le début de la partie. */
  t: number;
  kind: ObjectiveKind;
  /** Équipe qui a pris l'objectif. */
  teamId: number;
  /** Sous-type Riot (ex. FIRE_DRAGON), si connu. */
  detail?: string;
}

export interface LaneDuel {
  position: string;
  blue: number; // participantId
  red: number;
  goldDiff10: number | null;
  csDiff10: number | null;
  goldDiff15: number | null;
  csDiff15: number | null;
}

/** Écart d'or d'un duel de lane, minute par minute (index = minute), du point de vue du joueur bleu. */
export interface LaneGold {
  blue: number; // participantId
  red: number;
  diff: number[];
}

export interface PlayerBuild {
  /** Achats dans l'ordre, annulations retirées. */
  items: Array<{ t: number; itemId: number }>;
  /** Emplacements de compétence montés (1=Q, 2=W, 3=E, 4=R), un par niveau. */
  skills: number[];
}

export type KeyPointId = 'first_blood' | 'max_lead' | 'turning_point' | 'baron' | 'soul' | 'first_inhibitor';

export interface KeyPoint {
  id: KeyPointId;
  t: number;
  teamId?: number;
  /** Joueurs concernés (participantId). */
  killer?: number;
  victim?: number;
  /** Écart d'or pour `max_lead`, retard comblé pour `turning_point`. */
  gold?: number;
}

/** Règle de calcul de chaque point clé, affichée dans l'interface. */
export const KEY_POINT_RULES: Record<KeyPointId, string> = {
  first_blood: 'Premier meurtre de champion de la partie.',
  max_lead: "Minute où l'écart d'or total entre les deux équipes est le plus grand.",
  turning_point:
    "Première minute à partir de laquelle l'équipe gagnante est restée devant au classement d'or jusqu'à la fin, après avoir été menée. Absent si elle a mené toute la partie.",
  baron: 'Chaque Nashor pris (objectif qui ouvre souvent la fin de partie).',
  soul: 'Le 4e dragon d’une équipe (âme du dragon).',
  first_inhibitor: 'Premier inhibiteur détruit.',
};

export interface CompactTimeline {
  v: number;
  durationMs: number;
  /** Écart d'or par minute (index = minute, 0 inclus). */
  goldDiff: number[];
  /** Écart de CS (sbires + monstres) par minute. */
  csDiff: number[];
  duels: LaneDuel[];
  /** Écart d'or des duels de lane par minute. Absent des versions 1 et 2. */
  laneGold?: LaneGold[];
  objectives: ObjectiveEvent[];
  builds: Record<string, PlayerBuild>;
  keyPoints: KeyPoint[];
  /** Meurtres de champions [instant en ms, participantId du tueur, participantId de la victime], dans l'ordre. Absent des anciennes versions. */
  kills?: Array<[number, number, number]>;
  /** Vainqueur de la partie (100 ou 200), null si inconnu. */
  winner: number | null;
  /** Retard d'or maximal subi par l'équipe gagnante (≥ 0). */
  winnerMaxDeficit: number;
  comeback: boolean;
}

const MONSTER_KIND: Record<string, ObjectiveKind> = { DRAGON: 'dragon', RIFTHERALD: 'herald', BARON_NASHOR: 'baron', HORDE: 'grubs' };

type Frame = MatchTimelineDto['info']['frames'][number];

function teamTotals(frame: Frame, teamOf: Map<number, number>): { gold: Record<number, number>; cs: Record<number, number> } {
  const gold: Record<number, number> = { 100: 0, 200: 0 };
  const cs: Record<number, number> = { 100: 0, 200: 0 };
  for (const [pid, pf] of Object.entries(frame.participantFrames)) {
    const team = teamOf.get(Number(pid));
    if (team === undefined) continue;
    gold[team]! += pf.totalGold;
    cs[team]! += pf.minionsKilled + pf.jungleMinionsKilled;
  }
  return { gold, cs };
}

function frameAt(frames: Frame[], intervalMs: number, minute: number): Frame | undefined {
  return frames[Math.round((minute * 60_000) / intervalMs)];
}

export function compactTimeline(match: MatchDto, tl: MatchTimelineDto): CompactTimeline {
  const frames = tl.info.frames;
  const interval = tl.info.frameInterval || 60_000;

  // participantId (timeline) → équipe et rôle, via le puuid.
  const byPuuid = new Map(match.info.participants.map((p) => [p.puuid, p]));
  const teamOf = new Map<number, number>();
  const posOf = new Map<number, string>();
  for (const tp of tl.info.participants) {
    const p = byPuuid.get(tp.puuid);
    if (!p) continue;
    teamOf.set(tp.participantId, p.teamId);
    const pos = p.teamPosition || p.individualPosition;
    if (pos) posOf.set(tp.participantId, pos);
  }

  // Écarts par minute (une frame par minute avec l'intervalle standard de Riot).
  const goldDiff: number[] = [];
  const csDiff: number[] = [];
  const goldParMinute: Array<Record<number, number>> = [];
  const stepMs = interval;
  for (const f of frames) {
    if (stepMs !== 60_000 && f.timestamp % 60_000 !== 0) continue; // on ne garde que les minutes pleines
    const { gold, cs } = teamTotals(f, teamOf);
    goldDiff.push(gold[100]! - gold[200]!);
    csDiff.push(cs[100]! - cs[200]!);
    goldParMinute.push(Object.fromEntries(Object.entries(f.participantFrames).map(([pid, pf]) => [Number(pid), pf.totalGold])));
  }

  // Duels de lane : même rôle des deux côtés.
  const duels: LaneDuel[] = [];
  for (const pos of POSITION_ORDER) {
    const blue = [...posOf].find(([pid, p]) => p === pos && teamOf.get(pid) === 100)?.[0];
    const red = [...posOf].find(([pid, p]) => p === pos && teamOf.get(pid) === 200)?.[0];
    if (blue === undefined || red === undefined) continue;
    const diff = (minute: number) => {
      const f = frameAt(frames, interval, minute);
      const a = f?.participantFrames[String(blue)];
      const b = f?.participantFrames[String(red)];
      if (!a || !b) return { gold: null, cs: null };
      return { gold: a.totalGold - b.totalGold, cs: a.minionsKilled + a.jungleMinionsKilled - (b.minionsKilled + b.jungleMinionsKilled) };
    };
    const d10 = diff(10);
    const d15 = diff(15);
    duels.push({ position: pos, blue, red, goldDiff10: d10.gold, csDiff10: d10.cs, goldDiff15: d15.gold, csDiff15: d15.cs });
  }

  const laneGold: LaneGold[] = duels.map(({ blue, red }) => ({ blue, red, diff: goldParMinute.map((g) => (g[blue] ?? 0) - (g[red] ?? 0)) }));

  // Évènements.
  const events: MatchTimelineEvent[] = frames.flatMap((f) => f.events);
  const objectives: ObjectiveEvent[] = [];
  const builds: Record<string, PlayerBuild> = {};
  const build = (pid: number) => (builds[String(pid)] ??= { items: [], skills: [] });
  let firstBlood: KeyPoint | null = null;
  let firstInhibitor: KeyPoint | null = null;
  const dragons: Record<number, number> = { 100: 0, 200: 0 };
  const keyPoints: KeyPoint[] = [];
  const kills: Array<[number, number, number]> = [];

  for (const e of events) {
    switch (e.type) {
      case 'CHAMPION_KILL':
        if (e.killerId && e.victimId) kills.push([e.timestamp, e.killerId, e.victimId]);
        if (!firstBlood) firstBlood = { id: 'first_blood', t: e.timestamp, killer: e.killerId || undefined, victim: e.victimId, teamId: e.killerId ? teamOf.get(e.killerId) : undefined };
        break;
      case 'ELITE_MONSTER_KILL': {
        const kind = e.monsterType ? MONSTER_KIND[e.monsterType] : undefined;
        const team = e.killerTeamId ?? (e.killerId ? teamOf.get(e.killerId) : undefined);
        if (!kind || (team !== 100 && team !== 200)) break;
        objectives.push({ t: e.timestamp, kind, teamId: team, detail: e.monsterSubType });
        if (kind === 'baron') keyPoints.push({ id: 'baron', t: e.timestamp, teamId: team });
        if (kind === 'dragon' && ++dragons[team]! === 4) keyPoints.push({ id: 'soul', t: e.timestamp, teamId: team });
        break;
      }
      case 'BUILDING_KILL': {
        // `teamId` = équipe propriétaire du bâtiment détruit ; l'objectif revient à l'autre.
        const kind: ObjectiveKind | null = e.buildingType === 'TOWER_BUILDING' ? 'tower' : e.buildingType === 'INHIBITOR_BUILDING' ? 'inhibitor' : null;
        if (!kind || (e.teamId !== 100 && e.teamId !== 200)) break;
        const taker = e.teamId === 100 ? 200 : 100;
        objectives.push({ t: e.timestamp, kind, teamId: taker, detail: e.laneType });
        if (kind === 'inhibitor' && !firstInhibitor) firstInhibitor = { id: 'first_inhibitor', t: e.timestamp, teamId: taker };
        break;
      }
      case 'ITEM_PURCHASED':
        if (e.participantId && e.itemId) build(e.participantId).items.push({ t: e.timestamp, itemId: e.itemId });
        break;
      case 'ITEM_UNDO': {
        if (!e.participantId || !e.beforeId) break;
        const items = build(e.participantId).items;
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i]!.itemId === e.beforeId) {
            items.splice(i, 1);
            break;
          }
        }
        break;
      }
      case 'SKILL_LEVEL_UP':
        if (e.participantId && e.skillSlot && e.levelUpType !== 'EVOLVE') build(e.participantId).skills.push(e.skillSlot);
        break;
    }
  }

  // Vainqueur et basculement, à partir de l'écart d'or par minute.
  const winnerTeam = match.info.participants.find((p) => p.win)?.teamId ?? null;
  const winner = winnerTeam === 100 || winnerTeam === 200 ? winnerTeam : null;
  const sign = winner === 200 ? -1 : 1;
  const fromWinner = goldDiff.map((d) => d * sign);
  const winnerMaxDeficit = Math.max(0, ...fromWinner.map((d) => -d));

  if (firstBlood) keyPoints.push(firstBlood);
  if (firstInhibitor) keyPoints.push(firstInhibitor);

  if (goldDiff.length > 0) {
    let best = 0;
    goldDiff.forEach((d, i) => {
      if (Math.abs(d) > Math.abs(goldDiff[best]!)) best = i;
    });
    keyPoints.push({ id: 'max_lead', t: best * 60_000, teamId: goldDiff[best]! >= 0 ? 100 : 200, gold: Math.abs(goldDiff[best]!) });
  }

  if (winner && goldDiff.length > 1) {
    let lastBehind = -1;
    fromWinner.forEach((d, i) => {
      if (d < 0) lastBehind = i;
    });
    if (lastBehind >= 0 && lastBehind < fromWinner.length - 1) {
      keyPoints.push({ id: 'turning_point', t: (lastBehind + 1) * 60_000, teamId: winner, gold: winnerMaxDeficit });
    }
  }

  keyPoints.sort((a, b) => a.t - b.t);
  return {
    v: COMPACT_VERSION,
    durationMs: match.info.gameDuration * 1000,
    goldDiff,
    csDiff,
    duels,
    laneGold,
    objectives,
    builds,
    keyPoints,
    kills,
    winner,
    winnerMaxDeficit,
    comeback: winner !== null && winnerMaxDeficit >= COMEBACK_DEFICIT_GOLD,
  };
}
