import { t } from '../i18n/fr';

export function WinrateBar({ wins, losses }: { wins: number; losses: number }) {
  const total = wins + losses;
  const pct = total ? Math.round((wins / total) * 100) : 0;
  return (
    <div style={{ marginTop: 'var(--space-3)' }}>
      <div className="small muted">{t.profile.winrate} {pct} %</div>
      <div style={{ height: 'var(--space-2)', borderRadius: 'var(--radius-sm)', background: 'var(--color-loss)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--color-win)' }} />
      </div>
    </div>
  );
}
