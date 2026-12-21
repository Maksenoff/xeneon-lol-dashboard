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

function NavLink({ to, children }: { to: string; children: React.ReactNode }) {
  const [location] = useLocation();
  const active = to === '/' ? location === '/' : location.startsWith(to);
  return <Link className={`nav__link${active ? ' nav__link--active' : ''}`} to={to}>{children}</Link>;
}

export function App() {
  const load = useSettings((s) => s.load);
  const loaded = useSettings((s) => s.loaded);
  const keyConfigured = useSettings((s) => s.keyConfigured);
  useEffect(() => { void load(); }, [load]);

  return (
    <Router hook={useHashLocation}>
      <div className="app">
        <nav className="nav">
          <span className="nav__brand">{t.appName}</span>
          <NavLink to="/">{t.nav.search}</NavLink>
          <NavLink to="/compare">{cmpLabels.nav}</NavLink>
          <NavLink to="/settings">{t.nav.settings}</NavLink>
          <span className="nav__spacer" />
          <NavLink to="/about">{t.nav.about}</NavLink>
        </nav>
        <main className="main">
          {loaded && !keyConfigured && (
            <div className="notice notice--info container">
              {t.errors.noKey} <Link to="/settings">{t.nav.settings}</Link>
            </div>
          )}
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
        </main>
      </div>
    </Router>
  );
}
