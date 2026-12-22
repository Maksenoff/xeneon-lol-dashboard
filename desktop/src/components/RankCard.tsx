import { rankLabel, rankProgress, tierLabel, type LeagueEntryDto } from '@xeneon/core';
import { t } from '../i18n/fr';
import { pct } from '../format';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { Icon } from '../ui/Icon';
import { RankEmblem, tierColor } from '../ui/RankEmblem';
import { Tooltip } from '../ui/Tooltip';

/** Carte de rang d'une file : emblème officiel, LP animés, progression vers le rang suivant, séries. */
export function RankCard({ title, entry, index = 0 }: { title: string; entry: LeagueEntryDto | null; index?: number }) {
  const games = entry ? entry.wins + entry.losses : 0;
  const wr = games ? entry!.wins / games : 0;
  const progress = entry ? rankProgress(entry.tier, entry.rank, entry.leaguePoints) : null;
  return (
    <div className="glass rank-card reveal" style={{ '--i': index, '--tier': tierColor(entry?.tier) } as React.CSSProperties}>
      <div className="rank-card__aura" aria-hidden />
      <RankEmblem tier={entry?.tier} size={104} glow />
      <div className="rank-card__body">
        <div className="rank-card__top">
          <div className="rank-card__queue">{title}</div>
          {entry && (
            <div className="row" style={{ gap: 6 }}>
              {entry.hotStreak && <Tooltip content="3 victoires classées de suite ou plus"><span className="chip chip--gold"><Icon name="flame" size={12} />En série</span></Tooltip>}
              {entry.freshBlood && <Tooltip content={`Vient d’arriver en ${tierLabel(entry.tier)}`}><span className="chip chip--accent"><Icon name="sparkle" size={12} />Nouveau</span></Tooltip>}
              {entry.veteran && <Tooltip content="Beaucoup de parties classées cette saison"><span className="chip"><Icon name="shield" size={12} />Vétéran</span></Tooltip>}
            </div>
          )}
        </div>
        {entry ? (
          <>
            <div className="rank-card__title">{rankLabel(entry.tier, entry.rank)}</div>
            <div className="rank-card__lp"><AnimatedNumber value={entry.leaguePoints} /> <span>LP</span></div>
            {progress && !progress.apex && (
              <Tooltip content={`${progress.lpToNext} LP avant ${progress.next}`} focusable={false}>
                <div className="meter" role="progressbar" aria-valuenow={progress.pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="meter__fill meter__fill--tier" style={{ width: `${progress.pct}%` }} />
                </div>
              </Tooltip>
            )}
            {progress && !progress.apex && <div className="rank-card__next xs faint">{progress.lpToNext} LP → {progress.next}</div>}
            <div className="rank-card__stats">
              <span>{t.profile.winLoss(entry.wins, entry.losses)}</span>
              <span className={wr >= 0.5 ? 'win-text' : 'loss-text'}>{pct(wr)} %</span>
              <span className="faint">{games} parties</span>
            </div>
          </>
        ) : (
          <>
            <div className="rank-card__title muted">{t.profile.unranked}</div>
            <div className="xs faint">Aucune partie classée cette saison dans cette file.</div>
          </>
        )}
      </div>
    </div>
  );
}
