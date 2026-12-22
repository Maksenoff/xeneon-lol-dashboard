import { PLATFORMS } from '@xeneon/core';
import { PLATFORM_LABELS } from '../i18n/fr';

export function PlatformSelect({ value, onChange, id, label }: { value: string; onChange: (v: string) => void; id?: string; label?: string }) {
  return (
    <select id={id} className="select" value={value} aria-label={label ?? 'Région'} onChange={(e) => onChange(e.target.value)}>
      {PLATFORMS.map((p) => (
        <option key={p} value={p}>{PLATFORM_LABELS[p] ?? p}</option>
      ))}
    </select>
  );
}
