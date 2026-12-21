import { useRoute } from 'wouter';
import { isPlatform, parseRiotId } from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { RankBadge } from '../components/RankBadge';
import { Skeleton } from '../components/Skeleton';
import { StatTile } from '../components/StatTile';
import { t } from '../i18n/fr';
import { explainError } from '../platform/errors';
import { riotClient } from '../platform/services';
import { loadProfileHeader } from '../profile/loadProfile';
import { useAsync } from '../useAsync';

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function Summoner() {
  const [, params] = useRoute('/summoner/:platform/:riotId');
  const platform = params?.platform ?? '';
  const parsed = parseRiotId(safeDecode(params?.riotId ?? ''));

  const [state, reload] = useAsync(async () => {
    if (!isPlatform(platform) || !parsed.ok) return null;
    return loadProfileHeader(riotClient, platform, parsed.value);
  }, [platform, params?.riotId]);

  if (!isPlatform(platform) || !parsed.ok) return <ErrorState message={t.search.errors.missing_tag} />;

  return (
    <div className="container">
      {state.status === 'loading' && (
        <div className="card" aria-busy="true" aria-label={t.profile.loading}>
          <Skeleton height="var(--icon-size-lg)" />
          <div style={{ height: 'var(--space-3)' }} />
          <Skeleton height="var(--space-6)" width="40%" />
        </div>
      )}
      {state.status === 'error' && <ErrorState message={explainError(state.error)} onRetry={reload} />}
      {state.status === 'done' && state.data === null && <EmptyState message={t.profile.notFound} />}
      {state.status === 'done' && state.data && (
        <>
          <div className="card profile-head">
            <div className="profile-head__icon" aria-hidden />
            <div>
              <h1>{state.data.account.gameName ?? parsed.value.gameName}<span className="muted"> #{state.data.account.tagLine ?? parsed.value.tagLine}</span></h1>
              {state.data.summoner && <StatTile label={t.profile.level(state.data.summoner.summonerLevel)} value={platform.toUpperCase()} />}
            </div>
          </div>
          <div className="ranks">
            <RankBadge title={t.profile.soloDuo} entry={state.data.solo} />
            <RankBadge title={t.profile.flex} entry={state.data.flex} />
          </div>
          <p className="muted small">{t.profile.comingSoon}</p>
        </>
      )}
    </div>
  );
}
