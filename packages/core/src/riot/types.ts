/**
 * Sous-ensembles des DTO Riot réellement utilisés.
 * Champs vérifiés sur de vraies réponses EUW (patch 16.20, octobre 2026).
 */

export interface ParticipantDto {
  puuid: string;
  teamId: number;
  championId: number;
  championName: string;
  teamPosition?: string;
  individualPosition?: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  visionScore: number;
  goldEarned: number;
  totalDamageDealtToChampions: number;
  champLevel?: number;
  gameEndedInEarlySurrender?: boolean;
  riotIdGameName?: string;
  riotIdTagline?: string;
  item0?: number;
  item1?: number;
  item2?: number;
  item3?: number;
  item4?: number;
  item5?: number;
  item6?: number;
  summoner1Id?: number;
  summoner2Id?: number;
  pentaKills?: number;
  quadraKills?: number;
  totalDamageTaken?: number;
  perks?: { styles: Array<{ style: number; selections: Array<{ perk: number }> }> };
  challenges?: { killParticipation?: number; soloKills?: number; epicMonsterSteals?: number; teamDamagePercentage?: number };
}

export interface MatchDto {
  metadata: { matchId: string; participants: string[] };
  info: {
    queueId: number;
    gameCreation: number;
    gameStartTimestamp: number;
    gameEndTimestamp?: number; // absent sur les très vieilles parties
    gameDuration: number; // secondes (depuis le patch 11.20)
    gameVersion?: string;
    endOfGameResult?: string;
    participants: ParticipantDto[];
    teams?: TeamDto[];
  };
}

/** Équipe d'une partie : bannissements et objectifs pris (Match-V5). */
export interface TeamDto {
  teamId: number;
  win?: boolean;
  bans?: Array<{ championId: number; pickTurn: number }>;
  objectives?: Partial<Record<'baron' | 'champion' | 'dragon' | 'horde' | 'inhibitor' | 'riftHerald' | 'tower', { first: boolean; kills: number }>>;
}

/** League-V4 entries/by-puuid. */
export interface LeagueEntryDto {
  queueType: string; // RANKED_SOLO_5x5 | RANKED_FLEX_SR | RANKED_PREMADE_5x5…
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  hotStreak?: boolean;
  veteran?: boolean;
  freshBlood?: boolean;
}

/**
 * Sous-ensemble de la timeline Match-V5 réellement exploité (écarts d'or/CS, objectifs, achats,
 * compétences). Format décrit par la documentation officielle ; à vérifier sur une vraie réponse en phase 4.
 */
export interface MatchTimelineEvent {
  type: string;
  timestamp: number; // ms depuis le début de la partie
  participantId?: number;
  killerId?: number;
  victimId?: number;
  teamId?: number;
  itemId?: number;
  skillSlot?: number;
  monsterType?: string;
  monsterSubType?: string;
  buildingType?: string;
  laneType?: string;
  killerTeamId?: number;
  assistingParticipantIds?: number[];
  shutdownBounty?: number;
  wardType?: string;
  levelUpType?: string;
  beforeId?: number;
  afterId?: number;
}

export interface MatchTimelineFrame {
  timestamp: number;
  participantFrames: Record<string, { totalGold: number; minionsKilled: number; jungleMinionsKilled: number; level: number; xp?: number }>;
  events: MatchTimelineEvent[];
}

export interface MatchTimelineDto {
  metadata: { matchId: string; participants: string[] };
  info: {
    frameInterval: number;
    frames: MatchTimelineFrame[];
    participants: Array<{ participantId: number; puuid: string }>;
  };
}
