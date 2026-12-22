import { Icon } from './Icon';
import { Tooltip } from './Tooltip';

export type TagLevelUi = 'elite' | 'good' | 'info' | 'bad' | 'awful';

const LEVEL_NAME: Record<TagLevelUi, string> = { elite: 'Exceptionnel', good: 'Au-dessus de la moyenne', info: 'Information', bad: 'En dessous de la moyenne', awful: 'Très en dessous' };

/**
 * Tag coloré : le nom ET le cadre prennent la couleur du niveau.
 * Vert = bon, « brillant » = exceptionnel, rouge = faible, noir = très mauvais.
 */
export function Tag({ label, level, title, hint, explain }: { label: string; level: TagLevelUi; title?: string; hint?: string; explain?: string }) {
  return (
    <Tooltip
      content={() => (
        <>
          <div className="tt__title">{title ?? label}</div>
          <div className={`tt__sub tt__level tt__level--${level}`}>{LEVEL_NAME[level]}</div>
          {hint && <div className="tt__body" style={{ marginTop: 6 }}>{hint}</div>}
          {explain && <div className="tt__sub" style={{ marginTop: 4 }}>{explain}</div>}
        </>
      )}
    >
      <span className={`tag tag--${level}`}>
        {level === 'elite' && <Icon name="sparkle" size={12} />}
        {level === 'awful' && <Icon name="skull" size={12} />}
        {label}
      </span>
    </Tooltip>
  );
}
