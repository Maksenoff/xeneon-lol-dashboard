import { t } from '../i18n/fr';

export function About() {
  return (
    <div className="container">
      <h1>{t.about.title}</h1>
      <div className="card">
        <p>{t.about.legal}</p>
        <p className="muted small">{t.about.data}</p>
      </div>
    </div>
  );
}
