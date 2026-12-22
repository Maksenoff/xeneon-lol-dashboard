import { useCallback, useEffect, useRef, useState } from 'react';
import { regionOf, syncHistory, type GameRow, type Platform, type SyncProgress } from '@xeneon/core';
import { explainError } from './platform/errors';
import { loadPlayerRows, matchStore } from './platform/db';
import { riotClient } from './platform/services';

export interface GameRowsState {
  rows: GameRow[] | null;
  progress: SyncProgress | null;
  syncing: boolean;
  error: string | null;
  /** Relit les parties locales (après une synchronisation faite ailleurs, ex. saison classée). */
  reload: () => void;
}

/**
 * Parties locales du joueur, affichées d'abord depuis le stockage (instantané à la 2e visite),
 * puis complétées en tâche de fond jusqu'à 100 parties sans bloquer l'interface.
 */
export function useGameRows(platform: Platform, puuid: string | null): GameRowsState {
  const [state, setState] = useState<Omit<GameRowsState, 'reload'>>({ rows: null, progress: null, syncing: false, error: null });
  const reloadRef = useRef<() => void>(() => undefined);
  const reloadNow = useCallback(() => reloadRef.current(), []);

  useEffect(() => {
    if (!puuid) return;
    const signal = { aborted: false };
    let lastReload = 0;
    setState({ rows: null, progress: null, syncing: true, error: null });

    const reload = async () => {
      const rows = await loadPlayerRows(puuid);
      if (!signal.aborted) setState((s) => ({ ...s, rows }));
    };
    reloadRef.current = () => void reload();

    void (async () => {
      try {
        await reload();
        const final = await syncHistory({
          client: riotClient,
          store: matchStore,
          platform,
          region: regionOf(platform),
          puuid,
          signal,
          onProgress: (progress) => {
            if (signal.aborted) return;
            setState((s) => ({ ...s, progress }));
            // Recharge après le 1er lot, puis toutes les 10 parties.
            if (progress.done - lastReload >= 10 || (progress.done > 0 && lastReload === 0 && progress.done >= Math.min(20, progress.total))) {
              lastReload = progress.done;
              void reload();
            }
          },
        });
        if (signal.aborted) return;
        await reload();
        setState((s) => ({ ...s, progress: final, syncing: false }));
      } catch (err) {
        if (!signal.aborted) setState((s) => ({ ...s, syncing: false, error: explainError(err) }));
      }
    })();

    return () => {
      signal.aborted = true;
    };
  }, [platform, puuid]);

  return { ...state, reload: reloadNow };
}
