import { useMemo } from 'react';
import {
  DAY_LABELS, LOSS_BUCKETS, MIN_SAMPLE, MIN_SLOT_SAMPLE, SESSION_GAME_BUCKETS, TIME_BANDS, bandHeatmap, bestWorstSlots, durationBuckets, hourHistogram,
  poolDiversity, recentForm, roleDistribution, sessionHabits, weekdayBuckets, type Bucket, type GameRow, type Slot,
} from '@xeneon/core';
import { BucketBars } from '../../components/BucketBars';
import { EmptyState } from '../../components/EmptyState';
import { StatTile } from '../../components/StatTile';
import { oneDecimal, pct } from '../../format';
import { labels } from '../../i18n/fr';
import { Icon, type IconName } from '../../ui/Icon';
import { RoleIcon } from '../../ui/RoleIcon';
import { Tooltip } from '../../ui/Tooltip';

function Insight({ icon, tone, title, value, hint }: { icon: IconName; tone: 'win' | 'loss' | 'info'; title: string; value: string; hint: string }) {
  return (
    <div className={`insight insight--${tone}`}>
      <span className="insight__icon"><Icon name={icon} size={18} /></span>
      <div>
        <div className="insight__title">{title}</div>
        <div className="insight__value">{value}</div>
        <div className="xs muted">{hint}</div>
      </div>
    </div>
  );
}

const slotText = (s: Slot) => `${DAY_LABELS[s.day]} ${TIME_BANDS[s.band]!.label.toLowerCase()}`;

function BandGrid({ grid }: { grid: Bucket[][] }) {
  const max = Math.max(1, ...grid.flat().map((c) => c.games));
  return (
    <div className="bands" role="table" aria-label="Winrate par jour et par tranche horaire">
      <div className="bands-head">
        <div />
        {TIME_BANDS.map((b) => <div key={b.id} className="bands__col"><strong>{b.label}</strong><span>{b.hours}</span></div>)}
      </div>
      {grid.map((line, d) => (
        <div key={d} className="bands__line" role="row">
          <div className="bands__day">{DAY_LABELS[d]}</div>
          {line.map((c, b) => (
            <Tooltip key={b} focusable={false} delay={80} content={c.games === 0 ? null : `${DAY_LABELS[d]} ${TIME_BANDS[b]!.label.toLowerCase()} (${TIME_BANDS[b]!.hours}) : ${c.games} parties${c.winrate !== null ? `, ${pct(c.winrate)} % de victoires` : ''}`}>
              <div className={`bands__cell${c.enough ? ' bands__cell--on' : ''}${c.games === 0 ? ' bands__cell--empty' : ''}`} style={{ '--wr': c.winrate ?? 0.5, '--vol': c.games / max } as React.CSSProperties}>
                {c.enough && c.winrate !== null ? <><b>{pct(c.winrate)} %</b><span>{c.games} p.</span></> : <span>{c.games === 0 ? '' : `${c.games} p.`}</span>}
              </div>
            </Tooltip>
          ))}
        </div>
      ))}
    </div>
  );
}

function HourBars({ hours }: { hours: number[] }) {
  const max = Math.max(1, ...hours);
  return (
    <div className="hours" role="img" aria-label="Parties par heure">
      {hours.map((n, h) => (
        <Tooltip key={h} focusable={false} delay={60} content={`${h} h – ${h + 1} h : ${n} parties`}>
          <div className="hours__col"><div className="hours__bar" style={{ height: `${(n / max) * 100}%` }} /><span>{h % 3 === 0 ? h : ''}</span></div>
        </Tooltip>
      ))}
    </div>
  );
}

export function HabitsTab({ rows }: { rows: GameRow[] }) {
  const data = useMemo(() => {
    const bands = bandHeatmap(rows);
    return {
      bands, slots: bestWorstSlots(bands), weekdays: weekdayBuckets(rows), hours: hourHistogram(rows), sessions: sessionHabits(rows),
      roles: roleDistribution(rows), pool: poolDiversity(rows), duration: durationBuckets(rows), form: recentForm(rows),
    };
  }, [rows]);
  if (rows.filter((r) => !r.remake).length === 0) return <EmptyState icon="chart" message={labels.overview.noHistory} />;
  const h = labels.habits;
  const { sessions, pool, form, slots } = data;
  const favDay = data.weekdays.reduce((best, b, i) => (b.games > data.weekdays[best]!.games ? i : best), 0);
  const favHour = data.hours.indexOf(Math.max(...data.hours));

  return (
    <div className="stack" style={{ gap: 'var(--s-4)' }}>
      <div className="insights">
        {slots.best ? <Insight icon="trophy" tone="win" title="Meilleur créneau" value={slotText(slots.best)} hint={`${pct(slots.best.bucket.winrate!)} % de victoires · ${slots.best.bucket.games} parties`} /> : <Insight icon="trophy" tone="info" title="Meilleur créneau" value="–" hint={`Il faut ${MIN_SLOT_SAMPLE} parties dans un créneau`} />}
        {slots.worst ? <Insight icon="alert" tone="loss" title="Créneau à éviter" value={slotText(slots.worst)} hint={`${pct(slots.worst.bucket.winrate!)} % de victoires · ${slots.worst.bucket.games} parties`} /> : <Insight icon="alert" tone="info" title="Créneau à éviter" value="–" hint={`Il faut ${MIN_SLOT_SAMPLE} parties dans un créneau`} />}
        <Insight icon="calendar" tone="info" title="Jour préféré" value={DAY_LABELS[favDay]!} hint={`${data.weekdays[favDay]!.games} parties`} />
        <Insight icon="clock" tone="info" title="Heure préférée" value={`${favHour} h – ${favHour + 1} h`} hint={`${data.hours[favHour]} parties`} />
      </div>

      <div className="grid-habits">
        <section className="glass card">
          <h2 className="section-title"><Icon name="calendar" size={17} />Quand joues-tu ?</h2>
          <p className="muted small">Winrate par jour et tranche horaire. Les cases pâles ont moins de {MIN_SLOT_SAMPLE} parties : trop peu pour conclure.</p>
          <BandGrid grid={data.bands} />
        </section>
        <div className="stack" style={{ gap: 'var(--s-4)' }}>
          <section className="glass card">
            <h2 className="section-title"><Icon name="clock" size={17} />Parties par heure</h2>
            <HourBars hours={data.hours} />
          </section>
          <section className="glass card">
            <h2 className="section-title"><Icon name="chart" size={17} />Winrate par jour</h2>
            <BucketBars items={data.weekdays.map((bucket, i) => ({ label: DAY_LABELS[i]!, bucket }))} />
          </section>
        </div>
      </div>

      <div className="grid-3">
        <section className="glass card">
          <h2 className="section-title"><Icon name="list" size={17} />{h.byGameNumber}</h2>
          <BucketBars items={sessions.byGameNumber.map((bucket, i) => ({ label: h.gameN(i + 1, i === SESSION_GAME_BUCKETS - 1), bucket }))} />
        </section>
        <section className="glass card">
          <h2 className="section-title"><Icon name="skull" size={17} />{h.afterLosses}</h2>
          <BucketBars items={sessions.afterLosses.map((bucket, i) => ({ label: h.lossesN(i, i === LOSS_BUCKETS - 1), bucket }))} />
        </section>
        <section className="glass card">
          <h2 className="section-title"><Icon name="clock" size={17} />{h.duration}</h2>
          <BucketBars items={data.duration.map((b) => ({ label: `${b.label} (${b.id === 'short' ? '< 25 min' : b.id === 'medium' ? '25–35' : '≥ 35 min'})`, bucket: b }))} />
        </section>
      </div>

      <div className="grid-3">
        <section className="glass card">
          <h2 className="section-title"><Icon name="flame" size={17} />{h.form}</h2>
          {form.delta === null || form.recent.winrate === null ? (
            <p className="muted">{h.notEnough(MIN_SAMPLE * 2)}</p>
          ) : (
            <>
              <div className="bigstat"><b className={form.delta >= 0 ? 'win-text' : 'loss-text'}>{pct(form.recent.winrate)} %</b><span>sur les {form.recent.games} dernières</span></div>
              <p className="muted">{h.formDelta(Math.round(form.delta * 100))}</p>
            </>
          )}
        </section>
        <section className="glass card">
          <h2 className="section-title"><Icon name="target" size={17} />{h.roles}</h2>
          {data.roles.length === 0 ? <p className="muted">{h.notEnough(1)}</p> : (
            <div className="bars">
              {data.roles.map((r) => (
                <div key={r.role} className="bars__row">
                  <div className="bars__label row" style={{ gap: 6, flexWrap: 'nowrap' }}><RoleIcon role={r.role} size={18} />{labels.roles[r.role] ?? r.role}</div>
                  <div className="bars__track"><div className="bars__fill" style={{ width: `${pct(r.share)}%` }} /></div>
                  <div className="bars__value">{pct(r.share)} % <span className="faint xs">({r.games})</span></div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="glass card">
          <h2 className="section-title"><Icon name="users" size={17} />{h.pool}</h2>
          {pool.enough ? (
            <div className="tiles tiles--stack">
              <StatTile icon="users" label="Champions" value={pool.distinctChampions} hint={h.distinct(pool.distinctChampions)} />
              <StatTile icon="trophy" label="Top 3" value={pct(pool.top3Share)} suffix=" %" hint={h.top3(pct(pool.top3Share))} />
              <StatTile icon="sparkle" label="Effectif" value={pool.effectiveChampions} decimals={1} hint={h.effective(oneDecimal(pool.effectiveChampions))} />
            </div>
          ) : <p className="muted">{h.notEnough(MIN_SAMPLE)}</p>}
        </section>
      </div>
    </div>
  );
}
