import { t } from '../i18n/fr';
import { Icon, LogoMark } from '../ui/Icon';

export function About() {
  return (
    <>
      <div className="page-head reveal"><h1>{t.about.title}</h1></div>
      <section className="glass card about reveal">
        <LogoMark size={56} />
        <div>
          <h2>{t.appName}</h2>
          <p className="muted">{t.about.data}</p>
          <p className="small muted">{t.about.legal}</p>
          <div className="row" style={{ gap: 8 }}>
            <span className="chip"><Icon name="shield" size={12} />Clé stockée dans le coffre Windows</span>
            <span className="chip"><Icon name="eye" size={12} />Aucune télémétrie</span>
            <span className="chip"><Icon name="database" size={12} />Données locales</span>
          </div>
        </div>
      </section>
    </>
  );
}
