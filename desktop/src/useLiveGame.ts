import { useCallback, useEffect, useRef, useState } from 'react';
import { Priority, getAccountByRiotId, getActiveGame, regionOf, type CurrentGameInfo, type Platform, type RiotId } from '@xeneon/core';
import { explainError } from './platform/errors';
import { riotClient } from './platform/services';
import { useSettings } from './store/settings';

export const WATCH_INTERVAL_S = 60;

export type LiveState =
  | { status: 'checking' }
  | { status: 'error'; message: string }
  | { status: 'idle'; checkedAt: number } // pas en partie
  | { status: 'live'; game: CurrentGameInfo; puuid: string };

/**
 * Cherche la partie en cours d'un joueur (Spectator-V5, jamais mise en cache).
 * La surveillance périodique est désactivable, et se met en pause quand la fenêtre est masquée
 * sauf si l'option « continuer en arrière-plan » des Réglages est activée.
 */
export function useLiveGame(platform: Platform, id: RiotId) {
  const [state, setState] = useState<LiveState>({ status: 'checking' });
  const [watching, setWatching] = useState(false);
  const [paused, setPaused] = useState(false);
  const background = useSettings((s) => s.settings.watch_background);
  const puuid = useRef<string | null>(null);
  const inFlight = useRef(false);

  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      if (!puuid.current) {
        const acc = await getAccountByRiotId(riotClient, regionOf(platform), id.gameName, id.tagLine, Priority.UserAction);
        if (!acc) return setState({ status: 'error', message: 'Joueur introuvable.' });
        puuid.current = acc.puuid;
      }
      const game = await getActiveGame(riotClient, platform, puuid.current, Priority.UserAction);
      setState(game ? { status: 'live', game, puuid: puuid.current } : { status: 'idle', checkedAt: Date.now() });
    } catch (err) {
      setState({ status: 'error', message: explainError(err) });
    } finally {
      inFlight.current = false;
    }
  }, [platform, id.gameName, id.tagLine]);

  useEffect(() => {
    puuid.current = null;
    setState({ status: 'checking' });
    setWatching(false);
    void check();
  }, [check]);

  // Surveillance : une requête par minute, seulement tant qu'aucune partie n'est trouvée.
  useEffect(() => {
    if (!watching || state.status === 'live') return;
    const tick = () => {
      if (document.hidden && !background) return setPaused(true);
      setPaused(false);
      void check();
    };
    const timer = setInterval(tick, WATCH_INTERVAL_S * 1000);
    return () => clearInterval(timer);
  }, [watching, state.status, background, check]);

  return { state, check, watching, setWatching, paused };
}
