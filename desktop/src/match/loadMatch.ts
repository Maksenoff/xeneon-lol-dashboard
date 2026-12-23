import {
  Priority,
  COMPACT_VERSION,
  compactTimeline,
  getMatch,
  getMatchTimeline,
  matchToRows,
  regionOf,
  type CompactTimeline,
  type GameRow,
  type MatchDto,
  type Platform,
  type RiotClient,
} from '@xeneon/core';

/** Accès au stockage local, injecté pour pouvoir tester sans Tauri. */
export interface MatchDeps {
  client: RiotClient;
  getRaw(matchId: string): Promise<string | null>;
  save(platform: string, match: MatchDto, rows: GameRow[]): Promise<void>;
  getCompact(matchId: string): Promise<string | null>;
  saveCompact(matchId: string, json: string): Promise<void>;
}

/** Une partie terminée est immuable : lue en local, sinon téléchargée une seule fois puis stockée. */
export async function loadMatch(deps: MatchDeps, platform: Platform, matchId: string): Promise<MatchDto | null> {
  const raw = await deps.getRaw(matchId);
  if (raw) return JSON.parse(raw) as MatchDto;
  const match = await getMatch(deps.client, regionOf(platform), matchId, Priority.UserAction);
  if (!match) return null;
  await deps.save(platform, match, matchToRows(match));
  return match;
}

/** Timeline compacte : lue en local, sinon téléchargée, réduite puis stockée (le brut n'est jamais conservé). */
export async function loadCompactTimeline(deps: MatchDeps, platform: Platform, match: MatchDto): Promise<CompactTimeline | null> {
  const id = match.metadata.matchId;
  const stored = await deps.getCompact(id);
  const ancienne = stored ? (JSON.parse(stored) as CompactTimeline) : null;
  if (ancienne && ancienne.v >= COMPACT_VERSION) return ancienne;
  // Version plus ancienne (sans la liste des meurtres) : on la reconstruit une fois ; si Riot ne répond pas, on garde l'ancienne.
  const tl = await getMatchTimeline(deps.client, regionOf(platform), id, Priority.UserAction).catch((e) => {
    if (ancienne) return null;
    throw e;
  });
  if (!tl) return ancienne;
  const compact = compactTimeline(match, tl);
  await deps.saveCompact(id, JSON.stringify(compact));
  return compact;
}
