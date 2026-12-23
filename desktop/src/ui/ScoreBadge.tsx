import { SCORE_FORMULA, SCORE_TIERS, scoreTier } from '@xeneon/core';
import { Tooltip } from './Tooltip';

export const TIER_TEXT = Object.fromEntries(SCORE_TIERS.map((t) => [t.id, t.label]));

/** Badge de score à paliers de couleur ; l'infobulle donne la légende complète et la formule. */
export function ScoreBadge({ score, small = false, hint = SCORE_FORMULA }: { score: number; small?: boolean; hint?: string }) {
  const tier = scoreTier(score);
  return (
    <Tooltip
      focusable={false}
      content={() => (
        <>
          <div className="tt__title">{Math.round(score)} · {TIER_TEXT[tier]}</div>
          <div className="tt__rows" style={{ margin: '8px 0' }}>
            {SCORE_TIERS.map((t, i) => (
              <div key={t.id} className="tt__row" style={{ opacity: t.id === tier ? 1 : 0.6 }}>
                <span className="legend"><span className={`legend__dot legend__dot--${t.id}`} />{t.label}</span>
                <span className="tt__k">{i === 0 ? `${t.min}+` : `${t.min}–${SCORE_TIERS[i - 1]!.min - 1}`}</span>
              </div>
            ))}
          </div>
          <div className="tt__sub">{hint}</div>
        </>
      )}
    >
      <span className={`score score--${tier}${small ? ' score--sm' : ''}`}>{Math.round(score)}</span>
    </Tooltip>
  );
}

/**
 * Score en grand sous forme « 81 / Excellent ». La partie entière est affichée (89,6 donne 89) pour ne jamais
 * montrer « 90 » sans l'effet doré ; le détail exact est dans l'infobulle.
 */
export function ScoreBloc({ score, hint = SCORE_FORMULA, vide = 'Non compté' }: { score: number | null | undefined; hint?: string; vide?: string }) {
  if (score === null || score === undefined) {
    return (
      <div className="score-bloc score-bloc--vide"><strong>–</strong><span>{vide}</span></div>
    );
  }
  const tier = scoreTier(score);
  return (
    <Tooltip
      focusable={false}
      content={() => (
        <>
          <div className="tt__title">{score.toFixed(1).replace('.', ',')} · {TIER_TEXT[tier]}</div>
          <div className="tt__rows" style={{ margin: '8px 0' }}>
            {SCORE_TIERS.map((t, i) => (
              <div key={t.id} className="tt__row" style={{ opacity: t.id === tier ? 1 : 0.6 }}>
                <span className="legend"><span className={`legend__dot legend__dot--${t.id}`} />{t.label}</span>
                <span className="tt__k">{i === 0 ? `${t.min}+` : `${t.min}–${SCORE_TIERS[i - 1]!.min - 1}`}</span>
              </div>
            ))}
          </div>
          <div className="tt__sub">{hint}</div>
        </>
      )}
    >
      <div className={`score-bloc score-bloc--${tier}`}>
        <strong className={tier === 'legend' ? 'or__score' : undefined}>{Math.floor(score)}</strong>
        <span>{TIER_TEXT[tier]}</span>
      </div>
    </Tooltip>
  );
}
