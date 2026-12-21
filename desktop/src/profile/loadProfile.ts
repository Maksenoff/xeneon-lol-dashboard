import {
  Priority,
  getAccountByRiotId,
  getLeagueEntries,
  getSummonerByPuuid,
  regionOf,
  type AccountDto,
  type LeagueEntryDto,
  type Platform,
  type RiotClient,
  type RiotId,
  type SummonerDto,
} from '@xeneon/core';

export interface ProfileHeader {
  account: AccountDto & { puuid: string };
  summoner: SummonerDto | null;
  solo: LeagueEntryDto | null;
  flex: LeagueEntryDto | null;
}

/** Durée de cache d'un rang consulté (5 min), cf. docs/ARCHITECTURE.md §4. */
export const RANK_TTL_MS = 5 * 60_000;

/** En-tête d'un profil : compte → (niveau, icône) + rangs, les deux derniers en parallèle. Renvoie null si le joueur n'existe pas. */
export async function loadProfileHeader(client: RiotClient, platform: Platform, id: RiotId): Promise<ProfileHeader | null> {
  const account = await getAccountByRiotId(client, regionOf(platform), id.gameName, id.tagLine, Priority.UserAction);
  if (!account) return null;
  const [summoner, entries] = await Promise.all([
    getSummonerByPuuid(client, platform, account.puuid, Priority.UserAction),
    getLeagueEntries(client, platform, account.puuid, Priority.UserAction, RANK_TTL_MS),
  ]);
  return {
    account,
    summoner,
    solo: entries.find((e) => e.queueType === 'RANKED_SOLO_5x5') ?? null,
    flex: entries.find((e) => e.queueType === 'RANKED_FLEX_SR') ?? null,
  };
}
