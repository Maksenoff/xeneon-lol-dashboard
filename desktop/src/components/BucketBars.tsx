import { MIN_SAMPLE, type Bucket } from '@xeneon/core';
import { pct } from '../format';
import { labels } from '../i18n/fr';

/** Barres de winrate par catégorie ; « pas assez de données » sous le seuil d'échantillon. */
export function BucketBars({ items }: { items: Array<{ label: string; bucket: Bucket }> }) {
  return (
    <div className="bars">
      {items.map(({ label, bucket }) => (
        <div key={label} className="bars__row">
          <div className="bars__label">{label}</div>
          {bucket.enough && bucket.winrate !== null ? (
            <>
              <div className="bars__track"><div className={`bars__fill ${bucket.winrate >= 0.5 ? 'bars__fill--win' : 'bars__fill--loss'}`} style={{ width: `${pct(bucket.winrate)}%` }} /></div>
              <div className="bars__value">{pct(bucket.winrate)} % <span className="faint xs">({bucket.games})</span></div>
            </>
          ) : (
            <div className="bars__value bars__value--wide faint xs">
              {bucket.games > 0 ? `${labels.habits.notEnough(MIN_SAMPLE)} · ${labels.habits.games(bucket.games)}` : labels.habits.notEnough(MIN_SAMPLE)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
