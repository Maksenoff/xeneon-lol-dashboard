import { PLATFORMS } from '@xeneon/core';
import { PLATFORM_LABELS } from '../i18n/fr';
import { Select } from '../ui/Select';

const OPTIONS = PLATFORMS.map((p) => ({ value: p as string, label: PLATFORM_LABELS[p] ?? p }));

export function PlatformSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; id?: string; label?: string }) {
  return <Select value={value} options={OPTIONS} onChange={onChange} label={label ?? 'Région'} minWidth={230} />;
}
