/**
 * Sessions de jeu : suite de parties dont l'écart entre la fin de l'une et le début de la suivante
 * ne dépasse pas `SESSION_GAP_MS`. Les remakes sont ignorés.
 */
import type { GameRow } from './rows.js';

export const SESSION_GAP_MS = 60 * 60_000;

export interface GameSession {
  start: number;
  end: number;
  /** Parties dans l'ordre chronologique. */
  games: GameRow[];
}

export function groupSessions(rows: readonly GameRow[], gapMs = SESSION_GAP_MS): GameSession[] {
  const games = rows.filter((r) => !r.remake).sort((a, b) => a.gameStart - b.gameStart);
  const sessions: GameSession[] = [];
  for (const g of games) {
    const last = sessions[sessions.length - 1];
    if (last && g.gameStart - last.end <= gapMs) {
      last.games.push(g);
      last.end = Math.max(last.end, g.gameEnd);
    } else {
      sessions.push({ start: g.gameStart, end: g.gameEnd, games: [g] });
    }
  }
  return sessions;
}
