import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LP_PER_GAME, absoluteLp, rankFromAbsolute, rankLabel, rankedGames, reconstructLp, regionOf, summarizeLp, syncRankedSeason, tierLabel,
  type DataDragon, type GameRow, type LeagueEntryDto, type Platform, type RankSnapshotRow,
} from '@xeneon/core';
import { ChartCard } from '../../components/ChartCard';
import { EmptyState } from '../../components/EmptyState';
import { moyenneMobile } from '../../ui/mouvement';
import { LineChart, type ChartMarker, type RefLine } from '../../components/LineChart';
import { StatTile } from '../../components/StatTile';
import { pct } from '../../format';
import { labels } from '../../i18n/fr';
import { matchStore } from '../../platform/db';
import { riotClient } from '../../platform/services';
import { Icon } from '../../ui/Icon';
import { Select } from '../../ui/Select';

const QUEUES = [
  { value: 'RANKED_SOLO_5x5', label: 'Solo/Duo', queueId: 420 },
  { value: 'RANKED_FLEX_SR', label: 'Flex', queueId: 440 },
] as const;
type QueueType = (typeof QUEUES)[number]['value'];
const RANGES = [{ id: '30', label: '30 jours', days: 30 }, { id: '90', label: '90 jours', days: 90 }, { id: 'all', label: 'Tout', days: 0 }] as const;
const GAINS = [16, 18, 20, 22, 24].map((g) => ({ value: String(g), label: `±${g} LP / partie` }));

const seasonStart = () => Math.floor(new Date(new Date().getFullYear(), 0, 1).getTime() / 1000);
const day = (x: number) => new Date(x).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export function LpTab({ rows, solo, flex, snapshots, tracked, platform, puuid, onFollow, onRowsChanged }: {
  rows: GameRow[]; solo: LeagueEntryDto | null; flex: LeagueEntryDto | null; snapshots: RankSnapshotRow[]; tracked: boolean;
  platform: Platform; puuid: string; dragon: DataDragon; onFollow: () => void; onRowsChanged: () => void;
}) {
  const [queue, setQueue] = useState<QueueType>('RANKED_SOLO_5x5');
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('all');
  const [gain, setGain] = useState(String(DEFAULT_LP_PER_GAME));
  const [season, setSeason] = useState<{ done: number; total: number; running: boolean } | null>(null);
  const abort = useRef({ aborted: false });
  useEffect(() => () => void (abort.current.aborted = true), []);

  const entry = queue === 'RANKED_SOLO_5x5' ? solo : flex;
  const queueId = QUEUES.find((q) => q.value === queue)!.queueId;
  const games = useMemo(() => rankedGames(rows, queue), [rows, queue]);

  const all = useMemo(() => (entry ? reconstructLp(games, { tier: entry.tier, division: entry.rank, lp: entry.leaguePoints }, Number(gain)) : []), [games, entry, gain]);
  const points = useMemo(() => {
    const days = RANGES.find((r) => r.id === range)!.days;
    return days ? all.filter((p) => p.t >= Date.now() - days * 86400_000) : all;
  }, [all, range]);
  const summary = useMemo(() => summarizeLp(points), [points]);
  const real = useMemo(() => snapshots.filter((s) => s.queueType === queue), [snapshots, queue]);

  async function loadSeason() {
    abort.current = { aborted: false };
    setSeason({ done: 0, total: 0, running: true });
    try {
      await syncRankedSeason({
        client: riotClient, store: matchStore, platform, region: regionOf(platform), puuid, queue: queueId, startTime: seasonStart(), signal: abort.current,
        onProgress: (p) => setSeason({ done: p.done, total: p.total, running: true }),
      });
      onRowsChanged();
    } finally {
      setSeason((s) => (s ? { ...s, running: false } : s));
    }
  }

  const fmtY = (big: boolean) => (y: number) => {
    const r = rankFromAbsolute(y);
    return big ? `${rankLabel(r.tier, r.division)} · ${r.lp} LP` : `${tierLabel(r.tier).slice(0, 4)}. ${r.division}`;
  };

  const chart = (big: boolean) => {
    if (points.length < 2) return null;
    const span = (summary?.peak ?? 0) - (summary?.trough ?? 0);
    // Tracé adouci (moyenne mobile) : la valeur exacte de chaque partie reste dans l'infobulle.
    const lisses = moyenneMobile(points.map((p) => p.value), Math.min(8, Math.max(1, Math.round(points.length / 14))));
    const lo = Math.min(...lisses);
    const hi = Math.max(...lisses);
    const refLines: RefLine[] = [];
    for (let v = Math.ceil(lo / 100) * 100; v <= hi; v += 100) if (span < 1600 || v % 400 === 0) refLines.push({ y: v, label: rankLabel(rankFromAbsolute(v).tier, rankFromAbsolute(v).division) });
    // Parties espacées régulièrement (index), dates en bas : les longues pauses ne déforment pas la courbe.
    const indexProche = (t: number) => points.reduce((best, p, i) => (Math.abs(p.t - t) < Math.abs(points[best]!.t - t) ? i : best), 0);
    const markers: ChartMarker[] = [
      ...(points.length <= 160 ? points.map((p, i): ChartMarker => ({ x: i, y: lisses[i]!, tone: p.win ? 'win' : 'loss' })) : []),
      ...real.flatMap((s): ChartMarker[] => {
        const v = absoluteLp(s.tier, s.division, s.lp);
        return v === null ? [] : [{ x: indexProche(s.takenAt), y: v, tone: 'real' }];
      }),
    ];
    return (
      <LineChart
        compact={!big}
        lisse
        points={lisses.map((y, i) => ({ x: i, y }))}
        markers={markers}
        refLines={refLines}
        yLabel={fmtY(big)}
        xFormat={(x) => day(points[Math.max(0, Math.min(points.length - 1, Math.round(x)))]!.t)}
        tipFormat={(pt, i) => `${new Date(points[i]!.t).toLocaleDateString('fr-FR')} · ${fmtY(true)(points[i]!.value)} · ${points[i]?.win ? 'victoire' : 'défaite'} (estimé)`}
      />
    );
  };

  const toolbar = (
    <div className="toolbar">
      <div className="filters">
        <label className="field"><span className="field__label">{labels.lp.queue}</span><Select value={queue} options={QUEUES.map((q) => ({ value: q.value, label: q.label }))} onChange={setQueue} label={labels.lp.queue} minWidth={150} /></label>
        <div className="field"><span className="field__label">{labels.lp.range}</span>
          <div className="seg" role="group" aria-label={labels.lp.range}>
            {RANGES.map((r) => <button key={r.id} className={`seg__btn${range === r.id ? ' seg__btn--on' : ''}`} onClick={() => setRange(r.id)} aria-pressed={range === r.id}>{r.label}</button>)}
          </div>
        </div>
        <label className="field"><span className="field__label">{labels.lp.gain}</span><Select value={gain} options={GAINS} onChange={setGain} label={labels.lp.gain} minWidth={170} /></label>
      </div>
      <button className="btn btn--sm" disabled={season?.running} onClick={() => void loadSeason()}>
        <Icon name={season?.running ? 'refresh' : 'database'} size={14} className={season?.running ? 'spin' : undefined} />
        {season?.running ? labels.lp.loadingSeason(season.done, season.total) : labels.lp.loadSeason}
      </button>
    </div>
  );

  if (!entry) return <EmptyState icon="bolt" message="Aucun classement dans cette file : la courbe se construit à partir du rang actuel." />;

  return (
    <>
      {toolbar}
      {season?.running && <div className="progress" style={{ marginBottom: 'var(--s-3)' }}><div className="progress__fill" style={{ width: `${season.total ? (season.done / season.total) * 100 : 0}%` }} /></div>}
      {points.length < 2 ? (
        <div className="glass card">
          <h2 className="section-title"><Icon name="bolt" size={18} />Courbe de LP</h2>
          <p className="muted">Il faut au moins 2 parties classées {queue === 'RANKED_SOLO_5x5' ? 'Solo/Duo' : 'Flex'} pour tracer la courbe. Charge ta saison pour la reconstituer.</p>
          <button className="btn btn--primary" onClick={() => void loadSeason()} disabled={season?.running}><Icon name="database" size={15} />{labels.lp.loadSeason}</button>
        </div>
      ) : (
        <>
          <div className="tiles tiles--lp reveal">
            <StatTile icon="list" label="Parties classées" value={summary!.games} hint={`${summary!.wins} V · ${summary!.games - summary!.wins} D`} />
            <StatTile icon="trophy" label="Winrate" value={(summary!.wins / summary!.games) * 100} suffix=" %" decimals={0} />
            <StatTile icon="bolt" label="LP net estimé" value={`${summary!.net >= 0 ? '+' : ''}${Math.round(summary!.net)}`} hint="sur la période" />
            <StatTile icon="sparkle" label="Pic estimé" value={(() => { const r = rankFromAbsolute(summary!.peak); return `${rankLabel(r.tier, r.division)}`; })()} hint={`${rankFromAbsolute(summary!.peak).lp} LP`} />
            <StatTile icon="flame" label="Meilleure série" value={`${summary!.longestWinStreak} V`} hint={`pire : ${summary!.longestLossStreak} D`} />
          </div>
          <ChartCard title="Évolution des LP" subtitle={`${points.length} parties · ${day(points[0]!.t)} → ${day(points.at(-1)!.t)} · estimation (voir ci-dessous)`}>
            {(big) => chart(big)}
          </ChartCard>
          <div className="legend-row xs muted">
            <span className="legend"><span className="legend__dot legend__dot--win" />Victoire</span>
            <span className="legend"><span className="legend__dot legend__dot--bad" />Défaite</span>
            {real.length > 0 && <span className="legend"><span className="legend__dot legend__dot--real" />Relevé réel ({real.length})</span>}
            <span className="grow" />
            <span>{pct(summary!.wins / summary!.games)} % de victoires sur la période</span>
          </div>
        </>
      )}
      <div className="notice notice--info" style={{ marginTop: 'var(--s-4)' }}><Icon name="info" size={17} /><div><strong>{labels.lp.estimateTitle}.</strong> {labels.lp.estimateNote}{!tracked && <> <button className="link-btn" onClick={onFollow}>Suivre ce joueur</button> pour enregistrer des relevés réels à chaque visite.</>}</div></div>
    </>
  );
}
