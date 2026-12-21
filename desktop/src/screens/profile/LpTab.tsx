import { useMemo, useState } from 'react';
import { lpCurve, rankFromAbsolute, rankLabel, type RankSnapshotRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { LineChart } from '../../components/LineChart';
import { labels } from '../../i18n/fr';

const QUEUES = [
  { id: 'RANKED_SOLO_5x5', label: 'Solo/Duo' },
  { id: 'RANKED_FLEX_SR', label: 'Flex' },
];

export function LpTab({ tracked, snapshots, onFollow }: { tracked: boolean; snapshots: RankSnapshotRow[]; onFollow: () => void }) {
  const [queue, setQueue] = useState(QUEUES[0]!.id);
  const points = useMemo(() => lpCurve(snapshots, queue), [snapshots, queue]);

  if (!tracked) {
    return (
      <div className="card">
        <p>{labels.lp.notTracked}</p>
        <button className="primary" onClick={onFollow}>{labels.follow}</button>
      </div>
    );
  }
  return (
    <>
      <div className="row filters">
        <label className="field"><span className="field__label">{labels.lp.queue}</span>
          <select value={queue} onChange={(e) => setQueue(e.target.value)}>
            {QUEUES.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
          </select>
        </label>
      </div>
      {points.length < 2 ? (
        <EmptyState message={labels.lp.notEnough} />
      ) : (
        <div className="card">
          <LineChart
            points={points.map((p) => ({ x: p.t, y: p.value }))}
            yLabel={(y) => {
              const r = rankFromAbsolute(y);
              return `${rankLabel(r.tier, r.division)} ${r.lp} LP`;
            }}
            xFormat={(x) => new Date(x).toLocaleDateString('fr-FR')}
          />
          <p className="muted small">{labels.lp.since(new Date(points[0]!.t).toLocaleDateString('fr-FR'))}</p>
        </div>
      )}
    </>
  );
}
