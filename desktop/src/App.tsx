import { useEffect } from 'react';
import { Link, Route, Router, Switch, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { cmpLabels, t } from './i18n/fr';
import { About } from './screens/About';
import { Compare, ComparePicker } from './screens/Compare';
import { Live } from './screens/Live';
import { Match } from './screens/Match';
import { Search } from './screens/Search';
import { Settings } from './screens/Settings';
import { Summoner } from './screens/Summoner';
import { useSettings } from './store/settings';
import { Icon, LogoMark, type IconName } from './ui/Icon';

function NavLink({ to, icon, children, discret = false }: { to: string; icon: IconName; children: React.ReactNode; discret?: boolean }) {
  const [location] = useLocation();
  const active = to === '/' ? location === '/' || location.startsWith('/summoner') : location.startsWith(to);
  return (
    <Link className={`topnav__lien${active ? ' topnav__lien--actif' : ''}${discret ? ' topnav__lien--discret' : ''}`} to={to} aria-current={active ? 'page' : undefined}>
      <Icon name={icon} size={17} className="topnav__icone" />
      <span className="topnav__texte">{children}</span>
    </Link>
  );
}

function Routes() {
  const [location] = useLocation();
  // Chaque changement d'écran rejoue l'animation d'entrée.
  return (
    <div key={location.split('?')[0]} className="page">
      <Switch>
        <Route path="/" component={Search} />
        <Route path="/summoner/:platform/:riotId" component={Summoner} />
        <Route path="/compare" component={ComparePicker} />
        <Route path="/compare/:pa/:ida/:pb/:idb" component={Compare} />
        <Route path="/live/:platform/:riotId" component={Live} />
        <Route path="/match/:platform/:matchId" component={Match} />
        <Route path="/settings" component={Settings} />
        <Route path="/about" component={About} />
        <Route><Search /></Route>
      </Switch>
    </div>
  );
}

/** Écrans dont l'illustration monte derrière le menu. */
const SUR_BANDEAU = /^\/(summoner|match|live|compare\/)/;

/** Écrans qui s'ouvrent depuis un autre : le bouton Retour reste en haut à gauche. */
const SOUS_ECRAN = /^\/(summoner|match|live|compare\/|about)/;

function Coque() {
  const [location, navigate] = useLocation();
  const retour = () => (history.length > 1 ? history.back() : navigate('/'));
  const loaded = useSettings((s) => s.loaded);
  const keyConfigured = useSettings((s) => s.keyConfigured);
  return (
    <div className={`app${SUR_BANDEAU.test(location) ? ' app--bandeau' : ''}${/^\/match/.test(location) ? ' app--fige' : ''}`}>
      <header className="topbar">
        <div className="topbar__gauche">
          {SOUS_ECRAN.test(location) && (
            <button type="button" className="topbar__retour" onClick={retour} aria-label="Retour">
              <Icon name="back" size={18} /><span>Retour</span>
            </button>
          )}
        <Link className="topbar__marque" to="/"><LogoMark size={28} /><span>{t.appName}</span></Link>
        </div>
        <nav className="topnav" aria-label="Navigation principale">
          <NavLink to="/" icon="search">{t.nav.search}</NavLink>
          <NavLink to="/compare" icon="compare">{cmpLabels.nav}</NavLink>
          <NavLink to="/settings" icon="settings">{t.nav.settings}</NavLink>
        </nav>
        <div className="topbar__droite">
          {loaded && (
            <Link className="topbar__cle" to="/settings" title={keyConfigured ? t.nav.keyOk : t.errors.noKey}>
              <span className={`topbar__point${keyConfigured ? ' topbar__point--ok' : ''}`} />
              <span>{keyConfigured ? t.nav.keyOk : t.nav.keyMissing}</span>
            </Link>
          )}
          <NavLink to="/about" icon="info" discret>{t.nav.about}</NavLink>
        </div>
      </header>
      <main className="main">
        <div className="container">
          {loaded && !keyConfigured && (
            <div className="notice notice--info reveal">
              <Icon name="key" size={18} />
              <div>{t.errors.noKey} <Link to="/settings">{t.nav.settings}</Link></div>
            </div>
          )}
          <Routes />
        </div>
      </main>
    </div>
  );
}

export function App() {
  const load = useSettings((s) => s.load);
  useEffect(() => { void load(); }, [load]);
  return (
    <Router hook={useHashLocation}>
      <Coque />
    </Router>
  );
}
