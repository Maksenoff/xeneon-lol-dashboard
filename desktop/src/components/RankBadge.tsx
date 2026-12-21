import { rankLabel, type LeagueEntryDto } from '@xeneon/core';
import { t } from '../i18n/fr';
import { WinrateBar } from './WinrateBar';

const TIER_VAR: Record<string, string> = {
  IRON: 'iron', BRONZE: 'bronze', SILVER: 'silver', GOLD: 'gold', PLATINUM: 'platinum', EMERALD: 'emerald',
  DIAMOND: 'diamond', MASTER: 'master', GRANDMASTER: 'grandmaster', CHALLENGER: 'challenger',
};

/** Rang d'une file. L'emblème officiel (téléchargé à la demande) viendra remplacer la pastille en phase 3. */
export function RankBadge({ title, entry }: { title: string; entry: LeagueEntryDto | null }) {
  const tier = entry ? (TIER_VAR[entry.tier.toUpperCase()] ?? 'unranked') : 'unranked';
  const games = entry ? entry.wins + entry.losses : 0;
  return (
    <div className="card">
      <div className="muted small">{title}</div>
      <div className="rank-badge" style={{ '--tier-color': `var(--color-tier-${tier})` } as React.CSSProperties}>
        <div className="rank-badge__mark" aria-hidden>{entry ? entry.tier[0] : '–'}</div>
        <div>
          <div className="rank-badge__title">{entry ? rankLabel(entry.tier, entry.rank) : t.profile.unranked}</div>
          {entry && (
            <div className="muted small">
              {t.profile.lp(entry.leaguePoints)} · {t.profile.winLoss(entry.wins, entry.losses)}
            </div>
          )}
        </div>
      </div>
      {entry && games > 0 && <WinrateBar wins={entry.wins} losses={entry.losses} />}
    </div>
  );
}
