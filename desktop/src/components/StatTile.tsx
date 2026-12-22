import { AnimatedNumber } from '../ui/AnimatedNumber';
import { Icon, type IconName } from '../ui/Icon';

/** Tuile de statistique : valeur animée, indication de tendance optionnelle. */
export function StatTile({ label, value, decimals = 0, suffix = '', hint, icon, trend }: {
  label: string; value: number | string | null; decimals?: number; suffix?: string; hint?: string; icon?: IconName;
  /** Écart avec la période précédente (même unité que la valeur). */
  trend?: { delta: number; decimals?: number; suffix?: string } | null;
}) {
  return (
    <div className="tile">
      <div className="tile__label">{icon && <Icon name={icon} size={13} />}{label}</div>
      <div className="tile__value">
        {value === null ? '–' : typeof value === 'number' ? <AnimatedNumber value={value} decimals={decimals} suffix={suffix} /> : value}
      </div>
      {trend && Math.abs(trend.delta) >= 0.5 * 10 ** -(trend.decimals ?? 0) && (
        <div className={`trend ${trend.delta >= 0 ? 'trend--up' : 'trend--down'}`}>
          {trend.delta >= 0 ? '▲' : '▼'} {Math.abs(trend.delta).toFixed(trend.decimals ?? 0).replace('.', ',')}{trend.suffix ?? ''}
        </div>
      )}
      {hint && <div className="tile__hint">{hint}</div>}
    </div>
  );
}
