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

function NavLink({ to, icon, children }: { to: string; icon: IconName; children: React.ReactNode }) {
  const [location] = useLocation();
  const active = to === '/' ? location === '/' || location.startsWith('/summoner') : location.startsWith(to);
  return (
    <Link className={`nav__link${active ? ' nav__link--active' : ''}`} to={to} aria-current={active ? 'page' : undefined}>
      <Icon name={icon} size={17} />
      <span className="nav__label">{children}</span>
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

export function App() {
  const load = useSettings((s) => s.load);
  const loaded = useSettings((s) => s.loaded);
  const keyConfigured = useSettings((s) => s.keyConfigured);
  useEffect(() => { void load(); }, [load]);

  return (
    <Router hook={useHashLocation}>
      <div className="ambient" aria-hidden>
        <span className="ambient__orb ambient__orb--a" />
        <span className="ambient__orb ambient__orb--b" />
        <span className="ambient__orb ambient__orb--c" />
      </div>
      <div className="app">
        <nav className="nav glass" aria-label="Navigation principale">
          <Link className="nav__brand" to="/"><LogoMark /><span className="nav__label">{t.appName}</span></Link>
          <div className="nav__links">
            <NavLink to="/" icon="search">{t.nav.search}</NavLink>
            <NavLink to="/compare" icon="compare">{cmpLabels.nav}</NavLink>
            <NavLink to="/settings" icon="settings">{t.nav.settings}</NavLink>
          </div>
          <span className="nav__spacer" />
          {loaded && (
            <Link className="nav__key" to="/settings" title={keyConfigured ? t.nav.keyOk : t.errors.noKey}>
              <span className={`nav__dot${keyConfigured ? ' nav__dot--ok' : ''}`} />
              <span>{keyConfigured ? t.nav.keyOk : t.nav.keyMissing}</span>
            </Link>
          )}
          <NavLink to="/about" icon="info">{t.nav.about}</NavLink>
        </nav>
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
    </Router>
  );
}
