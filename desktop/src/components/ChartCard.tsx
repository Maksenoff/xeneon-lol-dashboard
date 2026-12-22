import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';

/** Carte de graphique compacte ; un clic (ou Entrée) l'ouvre en grand dans une fenêtre. */
export function ChartCard({ title, subtitle, children }: {
  title: string;
  subtitle?: string;
  /** Reçoit `big` : true dans la fenêtre agrandie. */
  children: (big: boolean) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="chartcard glass-lite interactive" role="button" tabIndex={0} aria-label={`${title} — agrandir`} onClick={() => setOpen(true)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(true))}>
        <div className="chartcard__head">
          <div>
            <div className="chartcard__title">{title}</div>
            {subtitle && <div className="xs faint">{subtitle}</div>}
          </div>
          <span className="chartcard__zoom"><Icon name="chart" size={13} />Agrandir</span>
        </div>
        {children(false)}
      </div>
      {open && <Modal title={title} onClose={() => setOpen(false)}>{subtitle && <p className="muted small">{subtitle}</p>}{children(true)}</Modal>}
    </>
  );
}
