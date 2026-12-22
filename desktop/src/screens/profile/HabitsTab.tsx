import { useMemo } from 'react';
import { durationBuckets, heatmap, MIN_SAMPLE, poolDiversity, recentForm, roleDistribution, sessionHabits, SESSION_GAME_BUCKETS, LOSS_BUCKETS, type GameRow } from '@xeneon/core';
import { BucketBars } from '../../components/BucketBars';
import { EmptyState } from '../../components/EmptyState';
import { Heatmap } from '../../components/Heatmap';
import { StatTile } from '../../components/StatTile';
import { oneDecimal, pct } from '../../format';
import { labels } from '../../i18n/fr';


export function HabitsTab({ rows }: { rows: GameRow[] }) {
  const data = useMemo(
    () => ({
      grid: heatmap(rows),
      sessions: sessionHabits(rows),
      roles: roleDistribution(rows),
      pool: poolDiversity(rows),
      duration: durationBuckets(rows),
      form: recentForm(rows),
    }),
    [rows],
  );
  if (rows.filter((r) => !r.remake).length === 0) return <EmptyState icon="chart" message={labels.overview.noHistory} />;
  const h = labels.habits;
  const { sessions, pool, form } = data;

  return (
    <>
      <section className="glass card">
        <h2>{h.heatmap}</h2>
        <p className="muted small">{h.heatmapHint}</p>
        <Heatmap grid={data.grid} />
      </section>

      <div className="grid-2">
        <section className="glass card">
          <h2>{h.byGameNumber}</h2>
          <BucketBars items={sessions.byGameNumber.map((bucket, i) => ({ label: h.gameN(i + 1, i === SESSION_GAME_BUCKETS - 1), bucket }))} />
        </section>
        <section className="glass card">
          <h2>{h.afterLosses}</h2>
          <BucketBars items={sessions.afterLosses.map((bucket, i) => ({ label: h.lossesN(i, i === LOSS_BUCKETS - 1), bucket }))} />
        </section>
      </div>

      <div className="grid-2">
        <section className="glass card">
          <h2>{h.duration}</h2>
          <BucketBars items={data.duration.map((b) => ({ label: b.label, bucket: b }))} />
          <p className="muted small">{'< 25 min · 25–35 min · ≥ 35 min'}</p>
        </section>
        <section className="glass card">
          <h2>{h.form}</h2>
          {form.delta === null || form.recent.winrate === null ? (
            <p className="muted">{h.notEnough(MIN_SAMPLE * 2)}</p>
          ) : (
            <>
              <p>{h.formRecent(pct(form.recent.winrate), form.recent.games)}</p>
              <p className="muted">{h.formDelta(Math.round(form.delta * 100))}</p>
            </>
          )}
        </section>
      </div>

      <div className="grid-2">
        <section className="glass card">
          <h2>{labels.habits.roles}</h2>
          {data.roles.length === 0 ? <p className="muted">{h.notEnough(1)}</p> : (
            <div className="bars">
              {data.roles.map((r) => (
                <div key={r.role} className="bars__row">
                  <div className="bars__label">{labels.roles[r.role] ?? r.role}</div>
                  <div className="bars__track"><div className="bars__fill" style={{ width: `${pct(r.share)}%` }} /></div>
                  <div className="bars__value">{pct(r.share)} % <span className="muted small">({r.games})</span></div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="glass card">
          <h2>{h.pool}</h2>
          {pool.enough ? (
            <div className="tiles">
              <StatTile icon="users" label="Champions" value={pool.distinctChampions} hint={h.distinct(pool.distinctChampions)} />
              <StatTile icon="trophy" label="Top 3" value={pct(pool.top3Share)} suffix=" %" hint={h.top3(pct(pool.top3Share))} />
              <StatTile icon="sparkle" label="Effectif" value={pool.effectiveChampions} decimals={1} hint={h.effective(oneDecimal(pool.effectiveChampions))} />
            </div>
          ) : <p className="muted">{h.notEnough(MIN_SAMPLE)}</p>}
        </section>
      </div>
    </>
  );
}
