import { MIN_CELL_SAMPLE, type Bucket } from '@xeneon/core';
import { pct } from '../format';
import { labels } from '../i18n/fr';
import { Tooltip } from '../ui/Tooltip';

export function Heatmap({ grid }: { grid: Bucket[][] }) {
  const max = Math.max(1, ...grid.flat().map((c) => c.games));
  return (
    <div className="heatmap" role="img" aria-label={labels.habits.heatmap}>
      <div className="heatmap__line">
        <div />
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} className="heatmap__hour">{h % 3 === 0 ? h : ''}</div>
        ))}
      </div>
      {grid.map((line, d) => (
        <div key={d} className="heatmap__line">
          <div className="heatmap__day">{labels.habits.days[d]}</div>
          {line.map((c, h) => (
            <Tooltip
              key={h}
              focusable={false}
              delay={60}
              content={c.games === 0 ? null : (
                <>
                  <div className="tt__title">{labels.habits.days[d]} · {h} h</div>
                  <div className="tt__sub">{labels.habits.games(c.games)}{c.games >= MIN_CELL_SAMPLE && c.winrate !== null ? ` · ${pct(c.winrate)} % de victoires` : ''}</div>
                </>
              )}
            >
              <div className={`heatmap__cell${c.games ? ' heatmap__cell--on' : ''}`} style={{ '--heat': c.games / max } as React.CSSProperties} />
            </Tooltip>
          ))}
        </div>
      ))}
    </div>
  );
}
