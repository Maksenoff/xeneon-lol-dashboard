export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pctDone = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      <div className="progress__fill" style={{ width: `${pctDone}%` }} />
    </div>
  );
}
