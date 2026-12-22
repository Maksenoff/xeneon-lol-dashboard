import { useEffect, useMemo, useState } from 'react';
import { useLocation, useRoute } from 'wouter';
import {
  commonChampions, formatRiotId, isPlatform, parseRiotId, rankLabel, summarize, summarizeCommonMatches,
  type CommonMatchRow, type Platform, type PlayerSummary, type RiotId,
} from '@xeneon/core';
import { invoke } from '@tauri-apps/api/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { PlatformSelect } from '../components/PlatformSelect';
import { Skeleton } from '../components/Skeleton';
import { oneDecimal, pct } from '../format';
import { cmpLabels as C, labels, t } from '../i18n/fr';
import { listFavorites, type PlayerRef } from '../platform/db';
import { explainError } from '../platform/errors';
import { riotClient } from '../platform/services';
import { loadProfileHeader } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';
import { useGameRows } from '../useGameRows';
import { ChampionIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { RankEmblem } from '../ui/RankEmblem';
import { RoleIcon } from '../ui/RoleIcon';

export const comparePath = (pa: string, a: string, pb: string, b: string) =>
  `/compare/${pa}/${encodeURIComponent(a)}/${pb}/${encodeURIComponent(b)}`;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Écran de choix des deux joueurs (`/compare`). */
export function ComparePicker() {
  const [, navigate] = useLocation();
  const settings = useSettings((s) => s.settings);
  const [a, setA] = useState({ id: settings.my_riot_id, platform: settings.my_platform });
  const [b, setB] = useState({ id: '', platform: settings.my_platform });
  const [favorites, setFavorites] = useState<PlayerRef[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => void listFavorites().then(setFavorites), []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const pa = parseRiotId(a.id);
    const pb = parseRiotId(b.id);
    if (!pa.ok || !pb.ok) return setError(t.search.errors.missing_tag);
    if (formatRiotId(pa.value).toLowerCase() === formatRiotId(pb.value).toLowerCase() && a.platform === b.platform) return setError(C.needTwo);
    navigate(comparePath(a.platform, formatRiotId(pa.value), b.platform, formatRiotId(pb.value)));
  }

  const slot = (title: string, v: typeof a, set: (x: typeof a) => void) => (
    <div className="glass card reveal">
      <h2 className="section-title"><Icon name="user" size={17} />{title}</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input grow" placeholder={t.search.placeholder} value={v.id} onChange={(e) => set({ ...v, id: e.target.value })} aria-label={title} spellCheck={false} />
        <PlatformSelect value={v.platform} onChange={(p) => set({ ...v, platform: p })} />
      </div>
      <div className="row" style={{ marginTop: 'var(--s-3)', gap: 6 }}>
        {settings.my_riot_id && <button type="button" className="chip btn--chip" onClick={() => set({ id: settings.my_riot_id, platform: settings.my_platform })}><Icon name="user" size={12} />{C.me}</button>}
        {favorites.map((f) => (
          <button type="button" className="chip btn--chip" key={f.puuid} onClick={() => set({ id: `${f.gameName}#${f.tagLine}`, platform: f.platform })}><Icon name="star" size={12} filled />{f.gameName}#{f.tagLine}</button>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <div className="page-head reveal"><h1>{C.title}</h1></div>
      <form onSubmit={submit}>
        <div className="grid-2">{slot(C.playerA, a, setA)}{slot(C.playerB, b, setB)}</div>
        {error && <div className="notice notice--error" role="alert"><Icon name="alert" size={18} />{error}</div>}
        <button className="btn btn--primary" type="submit"><Icon name="compare" size={16} />{C.submit}</button>
      </form>
    </>
  );
}

function usePlayer(platform: Platform | null, id: RiotId | null) {
  const [header] = useAsync(async () => (platform && id ? loadProfileHeader(riotClient, platform, id) : null), [platform, id?.gameName, id?.tagLine]);
  const puuid = header.status === 'done' && header.data ? header.data.account.puuid : null;
  const game = useGameRows(platform ?? 'euw1', puuid);
  return { header, puuid, game };
}

/** Barres comparées : chaque barre est proportionnelle à la plus grande des deux valeurs. */
function CompareBars({ rows }: { rows: Array<{ label: string; a: number | null; b: number | null; format: (n: number) => string }> }) {
  return (
    <div className="cmp">
      {rows.map(({ label, a, b, format }) => {
        const max = Math.max(a ?? 0, b ?? 0, 1e-9);
        const better = a !== null && b !== null && a !== b ? (a > b ? 'a' : 'b') : null;
        return (
          <div key={label} className="cmp__row">
            <div className={`cmp__val cmp__val--a${better === 'a' ? ' cmp__val--best' : ''}`}>{a === null ? C.na : format(a)}</div>
            <div className="cmp__bars">
              <div className="cmp__bar cmp__bar--a"><div style={{ width: `${((a ?? 0) / max) * 100}%` }} /></div>
              <div className="cmp__label">{label}</div>
              <div className="cmp__bar cmp__bar--b"><div style={{ width: `${((b ?? 0) / max) * 100}%` }} /></div>
            </div>
            <div className={`cmp__val${better === 'b' ? ' cmp__val--best' : ''}`}>{b === null ? C.na : format(b)}</div>
          </div>
        );
      })}
    </div>
  );
}

export function Compare() {
  const [, params] = useRoute('/compare/:pa/:ida/:pb/:idb');
  const pa = params?.pa ?? '';
  const pb = params?.pb ?? '';
  const ia = parseRiotId(safeDecode(params?.ida ?? ''));
  const ib = parseRiotId(safeDecode(params?.idb ?? ''));
  const valid = isPlatform(pa) && isPlatform(pb) && ia.ok && ib.ok;
  const A = usePlayer(valid ? pa : null, valid && ia.ok ? ia.value : null);
  const B = usePlayer(valid ? pb : null, valid && ib.ok ? ib.value : null);
  const { dragon } = useDragon();
  const [common, setCommon] = useState<CommonMatchRow[]>([]);

  const na = A.game.rows?.length ?? 0;
  const nb = B.game.rows?.length ?? 0;
  useEffect(() => {
    if (!A.puuid || !B.puuid) return;
    void invoke<CommonMatchRow[]>('common_matches', { a: A.puuid, b: B.puuid }).then(setCommon);
  }, [A.puuid, B.puuid, na, nb, A.game.syncing, B.game.syncing]);

  const sa = useMemo(() => summarize(A.game.rows ?? []), [A.game.rows]);
  const sb = useMemo(() => summarize(B.game.rows ?? []), [B.game.rows]);
  const champs = useMemo(() => commonChampions(A.game.rows ?? [], B.game.rows ?? []), [A.game.rows, B.game.rows]);
  const commonSummary = useMemo(() => summarizeCommonMatches(common), [common]);

  if (!valid) return <ErrorState message={t.search.errors.missing_tag} />;
  if (A.header.status === 'error') return <ErrorState message={explainError(A.header.error)} />;
  if (B.header.status === 'error') return <ErrorState message={explainError(B.header.error)} />;
  if (A.header.status === 'loading' || B.header.status === 'loading') return <div className="glass card" aria-busy="true"><Skeleton height="2rem" /><p className="muted small" style={{ marginTop: 12 }}>{C.loadingPlayer}</p></div>;
  const ha = A.header.data;
  const hb = B.header.data;
  if (!ha || !hb) return <EmptyState message={t.profile.notFound} />;
  const val = (key: keyof PlayerSummary, s: PlayerSummary) => s[key] as number | null;
  const fmtPct = (n: number) => `${pct(n)} %`;
  const metric = (key: keyof typeof C.metrics, f: (n: number) => string) => ({ label: C.metrics[key], a: val(key, sa), b: val(key, sb), format: f });
  const rankText = (h: typeof ha) => (h.solo ? `${rankLabel(h.solo.tier, h.solo.rank)} · ${h.solo.leaguePoints} LP` : t.profile.unranked);
  const fewGames = !sa.enough || !sb.enough;
  const syncing = A.game.syncing || B.game.syncing;

  const head = (h: typeof ha, s: PlayerSummary, side: 'a' | 'b') => (
    <div className={`glass card cmp__head cmp__head--${side} reveal`}>
      <RankEmblem tier={h.solo?.tier} size={64} glow />
      <div className="grow">
        <h2>{h.account.gameName}<span className="faint">#{h.account.tagLine}</span></h2>
        <div className="muted small">{rankText(h)}</div>
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <span className="chip">{s.games} parties</span>
          {s.roles[0] && <span className="chip"><RoleIcon role={s.roles[0].role} size={13} />{labels.roles[s.roles[0].role]}</span>}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="page-head reveal"><h1>{C.title}</h1></div>
      <div className="cmp__heads">
        {head(ha, sa, 'a')}
        <div className="cmp__vs" aria-hidden>VS</div>
        {head(hb, sb, 'b')}
      </div>

      {syncing && (
        <div className="sync">
          {[A, B].map((x, i) => x.game.progress && x.game.syncing && (
            <div key={i} className="sync__row"><Icon name="refresh" size={14} className="spin" /><span className="xs muted">{i === 0 ? C.playerA : C.playerB} — {labels.progress(x.game.progress.done, x.game.progress.total)}</span><div className="progress grow"><div className="progress__fill" style={{ width: `${x.game.progress.total ? (x.game.progress.done / x.game.progress.total) * 100 : 0}%` }} /></div></div>
          ))}
        </div>
      )}
      {(A.game.error || B.game.error) && <ErrorState message={A.game.error ?? B.game.error ?? ''} />}

      <section className="glass card reveal">
        <div className="xs faint" style={{ marginBottom: 'var(--s-3)' }}>{C.games} : {sa.games} — {sb.games}</div>
        {fewGames && <div className="notice notice--info"><Icon name="info" size={16} />{C.few}</div>}
        <CompareBars rows={[
          metric('winrate', fmtPct), metric('kda', oneDecimal), metric('csPerMin', oneDecimal),
          metric('visionPerMin', oneDecimal), metric('damagePerMin', (n) => String(Math.round(n))),
          metric('killParticipation', fmtPct), metric('recentWinrate', fmtPct),
        ]} />
      </section>

      <div className="grid-2">
        {[sa, sb].map((s, i) => (
          <section key={i} className="glass card reveal">
            <h2 className="section-title"><Icon name="target" size={17} />{C.roles} — {i === 0 ? C.playerA : C.playerB}</h2>
            {s.roles.length === 0 ? <p className="muted">{C.na}</p> : (
              <div className="bars">
                {s.roles.map((r) => (
                  <div key={r.role} className="bars__row">
                    <div className="bars__label row" style={{ gap: 6, flexWrap: 'nowrap' }}><RoleIcon role={r.role} size={16} />{labels.roles[r.role] ?? r.role}</div>
                    <div className="bars__track"><div className="bars__fill" style={{ width: `${pct(r.share)}%` }} /></div>
                    <div className="bars__value">{pct(r.share)} %</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      <section className="glass card reveal">
        <h2 className="section-title"><Icon name="users" size={17} />{C.commonChampions}</h2>
        {champs.length === 0 ? <p className="muted">{C.noCommonChampions}</p> : (
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Champion</th><th>A</th><th>B</th></tr></thead>
              <tbody>
                {champs.slice(0, 10).map((c) => (
                  <tr key={c.championId}>
                    <td><div className="champ-cell"><ChampionIcon dragon={dragon} championId={c.championId} name={c.championName} size={34} /><strong>{dragon.championName(c.championId) ?? c.championName}</strong></div></td>
                    <td>{c.a.games} p · <span className={c.a.winrate >= 0.5 ? 'win-text' : 'loss-text'}>{pct(c.a.winrate)} %</span> · KDA {oneDecimal(c.a.kda)}</td>
                    <td>{c.b.games} p · <span className={c.b.winrate >= 0.5 ? 'win-text' : 'loss-text'}>{pct(c.b.winrate)} %</span> · KDA {oneDecimal(c.b.kda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="glass card reveal">
        <h2 className="section-title"><Icon name="swords" size={17} />{C.commonMatches}</h2>
        {commonSummary.total === 0 ? <p className="muted">{C.noCommon}</p> : (
          <div className="grid-2">
            <div className="tile"><div className="tile__label"><Icon name="users" size={13} />Duo</div><div className="tile__value">{commonSummary.duo.games}</div><div className="tile__hint">{C.duo(commonSummary.duo.games, commonSummary.duo.wins)}</div></div>
            <div className="tile"><div className="tile__label"><Icon name="swords" size={13} />Face à face</div><div className="tile__value">{commonSummary.versus.games}</div><div className="tile__hint">{C.versus(commonSummary.versus.games, commonSummary.versus.aWins, commonSummary.versus.bWins)}</div></div>
          </div>
        )}
      </section>
    </>
  );
}
