import { t } from '../i18n/fr';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice notice--error" role="alert">
      <p>{message}</p>
      {onRetry && <button onClick={onRetry}>{t.errors.retry}</button>}
    </div>
  );
}
