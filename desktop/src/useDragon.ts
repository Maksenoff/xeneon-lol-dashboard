import { useEffect, useState } from 'react';
import type { DataDragon } from '@xeneon/core';
import { getDragon } from './platform/services';
import { useSettings } from './store/settings';

/** Data Dragon chargé (champions, objets, sorts, runes). `ready` passe à true une fois les JSON disponibles. */
export function useDragon(): { dragon: DataDragon; ready: boolean } {
  const locale = useSettings((s) => s.settings.locale);
  const dragon = getDragon(locale);
  const [ready, setReady] = useState(dragon.currentVersion !== null);
  useEffect(() => {
    let live = true;
    void dragon.ensureLoaded().then(() => live && setReady(dragon.currentVersion !== null));
    return () => {
      live = false;
    };
  }, [dragon]);
  return { dragon, ready };
}
