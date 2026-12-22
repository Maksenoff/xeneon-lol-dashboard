import { useMemo, useState } from 'react';
import { lpCurve, rankFromAbsolute, rankLabel, type RankSnapshotRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { LineChart } from '../../components/LineChart';
import { labels } from '../../i18n/fr';
import { Icon } from '../../ui/Icon';

const QUEUES = [
  { id: 'RANKED_SOLO_5x5', label: 'Solo/Duo' },
  { id: 'RANKED_FLEX_SR', label: 'Flex' },
];

export function LpTab({ tracked, snapshots, onFollow }: { tracked: boolean; snapshots: RankSnapshotRow[]; onFollow: () => void }) {
  const [queue, setQueue] = useState(QUEUES[0]!.id);
  const points = useMemo(() => lpCurve(snapshots, queue), [snapshots, queue]);

  if (!tracked) {
    return (
      <div className="glass card">
        <h2 className="section-title"><Icon name="bolt" size={18} />Courbe de LP</h2>
        <p className="muted">{labels.lp.notTracked}</p>
        <button className="btn btn--primary" onClick={onFollow}><Icon name="star" size={16} />{labels.follow}</button>
      </div>
    );
  }
  const fmt = (y: number) => {
    const r = rankFromAbsolute(y);
    return `${rankLabel(r.tier, r.division)} ${r.lp} LP`;
  };
  return (
    <>
      <div className="filters">
        <label className="field"><span className="field__label">{labels.lp.queue}</span>
          <select className="select" value={queue} onChange={(e) => setQueue(e.target.value)}>
            {QUEUES.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
          </select>
        </label>
      </div>
      {points.length < 2 ? (
        <EmptyState icon="bolt" message={labels.lp.notEnough} />
      ) : (
        <div className="glass card">
          <LineChart
            points={points.map((p) => ({ x: p.t, y: p.value }))}
            yLabel={(y) => fmt(y)}
            xFormat={(x) => new Date(x).toLocaleDateString('fr-FR')}
            tipFormat={(p) => `${new Date(p.x).toLocaleString('fr-FR')} · ${fmt(p.y)}`}
          />
          <p className="muted small">{labels.lp.since(new Date(points[0]!.t).toLocaleDateString('fr-FR'))}</p>
        </div>
      )}
    </>
  );
}
