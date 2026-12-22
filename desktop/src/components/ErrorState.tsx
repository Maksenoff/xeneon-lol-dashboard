import { t } from '../i18n/fr';
import { Icon } from '../ui/Icon';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice notice--error reveal" role="alert">
      <Icon name="alert" size={20} />
      <div className="grow">
        <p>{message}</p>
        {onRetry && <button className="btn btn--sm" onClick={onRetry}><Icon name="refresh" size={14} />{t.errors.retry}</button>}
      </div>
    </div>
  );
}
