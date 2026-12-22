import { Icon, type IconName } from '../ui/Icon';

export function EmptyState({ message, icon = 'sparkle' }: { message: string; icon?: IconName }) {
  return (
    <div className="empty reveal">
      <Icon name={icon} size={36} />
      <div>{message}</div>
    </div>
  );
}
