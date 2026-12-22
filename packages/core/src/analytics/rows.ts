/**
 * Lignes de statistiques par joueur et par partie : c'est le format commun du stockage local
 * (table `match_participants`) et de toutes les analyses.
 */
import type { MatchDto, ParticipantDto } from '../riot/types.js';
import { validPosition } from '../domain/positions.js';

export interface GameRow {
  matchId: string;
  queueId: number;
  gameStart: number; // ms epoch
  gameEnd: number; // ms epoch
  durationS: number;
  puuid: string;
  teamId: number;
  win: boolean;
  /** Partie annulée (remake) : exclue de toutes les statistiques. */
  remake: boolean;
  championId: number;
  championName: string;
  position: string | null;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  vision: number;
  gold: number;
  damage: number;
  /** 0..1, absent sur certains modes. */
  killParticipation: number | null;
  /** Part des dégâts de l'équipe, 0..1. */
  damageShare: number | null;
  champLevel: number | null;
  soloKills: number | null;
  epicSteals: number | null;
  pentaKills: number;
  quadraKills: number;
  /** Objets (jusqu'à 7 emplacements, 0 = vide). */
  items: number[];
  spell1: number | null;
  spell2: number | null;
  /** Rune principale (ex. Électrocution) et branche secondaire, pour l'aperçu sans rouvrir la partie. */
  keystone: number | null;
  runeStyle: number | null;
  riotIdName: string | null;
  riotIdTag: string | null;
}

function toRow(match: MatchDto, p: ParticipantDto, teamDamage: Map<number, number>): GameRow {
  const info = match.info;
  const gameEnd = info.gameEndTimestamp ?? info.gameStartTimestamp + info.gameDuration * 1000;
  const total = teamDamage.get(p.teamId) ?? 0;
  const damage = p.totalDamageDealtToChampions;
  const share = p.challenges?.teamDamagePercentage ?? (total > 0 ? damage / total : null);
  return {
    matchId: match.metadata.matchId,
    queueId: info.queueId,
    gameStart: info.gameStartTimestamp,
    gameEnd,
    durationS: info.gameDuration,
    puuid: p.puuid,
    teamId: p.teamId,
    win: p.win,
    remake: p.gameEndedInEarlySurrender === true || info.gameDuration < 210,
    championId: p.championId,
    championName: p.championName,
    position: validPosition(p.teamPosition) ?? validPosition(p.individualPosition),
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    cs: p.totalMinionsKilled + p.neutralMinionsKilled,
    vision: p.visionScore,
    gold: p.goldEarned,
    damage,
    killParticipation: p.challenges?.killParticipation ?? null,
    damageShare: share,
    champLevel: p.champLevel ?? null,
    soloKills: p.challenges?.soloKills ?? null,
    epicSteals: p.challenges?.epicMonsterSteals ?? null,
    pentaKills: p.pentaKills ?? 0,
    quadraKills: p.quadraKills ?? 0,
    items: [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6].map((i) => i ?? 0),
    spell1: p.summoner1Id ?? null,
    spell2: p.summoner2Id ?? null,
    keystone: p.perks?.styles?.[0]?.selections?.[0]?.perk ?? null,
    runeStyle: p.perks?.styles?.[1]?.style ?? null,
    riotIdName: p.riotIdGameName ?? null,
    riotIdTag: p.riotIdTagline ?? null,
  };
}

/** Les 10 lignes d'une partie. */
export function matchToRows(match: MatchDto): GameRow[] {
  const teamDamage = new Map<number, number>();
  for (const p of match.info.participants) {
    teamDamage.set(p.teamId, (teamDamage.get(p.teamId) ?? 0) + p.totalDamageDealtToChampions);
  }
  return match.info.participants.map((p) => toRow(match, p, teamDamage));
}

export const minutes = (row: Pick<GameRow, 'durationS'>): number => Math.max(row.durationS, 1) / 60;
/** (K + A) / max(1, D) : un joueur sans mort n'a pas un KDA infini. */
export const kdaRatio = (row: Pick<GameRow, 'kills' | 'deaths' | 'assists'>): number => (row.kills + row.assists) / Math.max(1, row.deaths);
export const csPerMin = (row: GameRow): number => row.cs / minutes(row);
export const visionPerMin = (row: GameRow): number => row.vision / minutes(row);
export const damagePerMin = (row: GameRow): number => row.damage / minutes(row);
