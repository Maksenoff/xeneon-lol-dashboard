import { PLATFORMS } from '@xeneon/core';
import { PLATFORM_LABELS } from '../i18n/fr';

export function PlatformSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {PLATFORMS.map((p) => (
        <option key={p} value={p}>{PLATFORM_LABELS[p] ?? p}</option>
      ))}
    </select>
  );
}
