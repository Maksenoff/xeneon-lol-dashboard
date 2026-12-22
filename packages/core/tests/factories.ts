import type { GameRow } from '../src/analytics/rows.js';
import type { MatchDto, ParticipantDto } from '../src/riot/types.js';

let n = 0;
export function row(over: Partial<GameRow> = {}): GameRow {
  n++;
  return {
    matchId: `EUW1_${n}`, queueId: 420, gameStart: 1_700_000_000_000 + n * 3_600_000 * 5, gameEnd: 1_700_000_000_000 + n * 3_600_000 * 5 + 1_800_000,
    durationS: 1800, puuid: 'P', teamId: 100, win: true, remake: false, championId: 67, championName: 'Vayne', position: 'BOTTOM',
    kills: 5, deaths: 3, assists: 6, cs: 210, vision: 20, gold: 11000, damage: 22000, killParticipation: 0.6, damageShare: 0.25,
    champLevel: 16, soloKills: 0, epicSteals: 0, pentaKills: 0, quadraKills: 0, items: [3031, 0, 0, 0, 0, 0, 3340], spell1: 4, spell2: 7, keystone: 8005, runeStyle: 8100,
    riotIdName: 'Mak', riotIdTag: 'EUW', ...over,
  };
}

export function participant(over: Partial<ParticipantDto> = {}): ParticipantDto {
  return {
    puuid: 'P', teamId: 100, championId: 67, championName: 'Vayne', teamPosition: 'BOTTOM', win: true, kills: 5, deaths: 3, assists: 6,
    totalMinionsKilled: 190, neutralMinionsKilled: 20, visionScore: 20, goldEarned: 11000, totalDamageDealtToChampions: 20000,
    ...over,
  };
}

export function matchDto(id: string, participants: ParticipantDto[], over: Partial<MatchDto['info']> = {}): MatchDto {
  return {
    metadata: { matchId: id, participants: participants.map((p) => p.puuid) },
    info: { queueId: 420, gameCreation: 1_700_000_000_000, gameStartTimestamp: 1_700_000_000_000, gameEndTimestamp: 1_700_001_800_000, gameDuration: 1800, participants, ...over },
  };
}
