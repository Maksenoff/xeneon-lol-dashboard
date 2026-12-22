import { useEffect, useMemo, useState } from 'react';
import { useRoute } from 'wouter';
import {
  KEY_POINT_RULES, MATCH_SCORE_FORMULA, Priority, getLeagueEntries, isPlatform, laneDuels, matchScores, matchToRows, queueLabel, rankLabel,
  type CompactTimeline, type DataDragon, type GameRow, type KeyPoint, type LeagueEntryDto, type MatchDto, type ObjectiveEvent, type Platform, type PlayerMatchScore, type TeamDto,
} from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LineChart } from '../components/LineChart';
import { ChartCard } from '../components/ChartCard';
import { Skeleton } from '../components/Skeleton';
import { formatDuration, formatKda, oneDecimal, pct } from '../format';
import { labels, matchLabels as L, t } from '../i18n/fr';
import { getCompactTimeline, getMatchRaw, matchStore, saveCompactTimeline } from '../platform/db';
import { explainError } from '../platform/errors';
import { riotClient } from '../platform/services';
import { loadCompactTimeline, loadMatch, type MatchDeps } from '../match/loadMatch';
import { RANK_TTL_MS } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';
import { ChampionIcon, ItemIcon, RuneIcon, SpellIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { RankEmblem } from '../ui/RankEmblem';
import { RoleIcon } from '../ui/RoleIcon';
import { ScoreBadge } from '../ui/ScoreBadge';
import { Select } from '../ui/Select';
import { Tooltip } from '../ui/Tooltip';

const deps: MatchDeps = { client: riotClient, getRaw: getMatchRaw, save: matchStore.saveMatch, getCompact: getCompactTimeline, saveCompact: saveCompactTimeline };

const teamName = (id: number | undefined) => (id === 200 ? L.red : L.blue);
const playerName = (r: GameRow | undefined) => (r?.riotIdName ? `${r.riotIdName}#${r.riotIdTag ?? ''}` : (r?.championName ?? '?'));
const mmss = (ms: number) => formatDuration(ms / 1000);
const num = (n: number) => n.toLocaleString('fr-FR');

export function Match() {
  const [, params] = useRoute('/match/:platform/:matchId');
  const platform = params?.platform ?? '';
  const matchId = params?.matchId ?? '';
  const [state, reload] = useAsync(async () => (isPlatform(platform) ? loadMatch(deps, platform, matchId) : null), [platform, matchId]);

  if (!isPlatform(platform)) return <ErrorState message={t.errors.generic} />;
  return (
    <>
      <button className="btn btn--sm btn--ghost back" onClick={() => history.back()}><Icon name="back" size={15} />{L.back}</button>
      {state.status === 'loading' && (
        <div className="stack" aria-busy="true" aria-label={L.loading}><Skeleton height="6rem" radius="20px" /><Skeleton height="22rem" radius="20px" /></div>
      )}
      {state.status === 'error' && <ErrorState message={explainError(state.error)} onRetry={reload} />}
      {state.status === 'done' && state.data === null && <EmptyState icon="search" message={t.profile.notFound} />}
      {state.status === 'done' && state.data && <PostGame platform={platform} match={state.data} />}
    </>
  );
}

function useRanks(platform: Platform, rows: GameRow[]): Map<string, LeagueEntryDto | null> {
  const [ranks, setRanks] = useState<Map<string, LeagueEntryDto | null>>(new Map());
  useEffect(() => {
    let live = true;
    // Rangs actuels des 10 joueurs : « écran affiché », mis en cache 5 min.
    for (const r of rows) {
      void getLeagueEntries(riotClient, platform, r.puuid, Priority.Visible, RANK_TTL_MS)
        .then((entries) => live && setRanks((m) => new Map(m).set(r.puuid, entries.find((e) => e.queueType === 'RANKED_SOLO_5x5') ?? null)))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [platform, rows]);
  return ranks;
}

function PostGame({ platform, match }: { platform: Platform; match: MatchDto }) {
  const { dragon } = useDragon();
  const myId = useSettings((s) => s.settings.my_riot_id).toLowerCase();
  const rows = useMemo(() => matchToRows(match), [match]);
  const scores = useMemo(() => new Map(matchScores(rows).map((s) => [s.puuid, s])), [rows]);
  const [tl] = useAsync(() => loadCompactTimeline(deps, platform, match).catch(() => null), [match.metadata.matchId]);
  const ranks = useRanks(platform, rows);
  const compact = tl.status === 'done' ? tl.data : null;
  const info = match.info;
  const maxDamage = Math.max(1, ...rows.map((r) => r.damage));
  const me = rows.find((r) => myId !== '' && myId === `${r.riotIdName ?? ''}#${r.riotIdTag ?? ''}`.toLowerCase());
  const patch = info.gameVersion?.split('.').slice(0, 2).join('.');

  return (
    <>
      <section className={`glass card match-head reveal${me ? (me.win ? ' match-head--win' : ' match-head--loss') : ''}`}>
        <div className="grow">
          <h1 className="match-head__title">{me ? (me.win ? L.victory : L.defeat) : L.title}</h1>
          <div className="row" style={{ gap: 8 }}>
            <span className="chip chip--accent">{queueLabel(info.queueId)}</span>
            <span className="chip"><Icon name="clock" size={12} />{formatDuration(info.gameDuration)}</span>
            <span className="chip"><Icon name="calendar" size={12} />{new Date(info.gameStartTimestamp).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</span>
            {patch && <span className="chip">{L.patch(patch)}</span>}
            {compact?.comeback && <Tooltip content="L’équipe gagnante a été menée d’au moins 3 000 or"><span className="chip chip--gold"><Icon name="flame" size={12} />{L.comeback}</span></Tooltip>}
          </div>
        </div>
      </section>

      <TeamSummary teams={info.teams ?? []} rows={rows} dragon={dragon} />

      {[100, 200].map((team, ti) => (
        <TeamBlock key={team} team={team} index={ti} rows={rows.filter((r) => r.teamId === team)} dragon={dragon} match={match} ranks={ranks} scores={scores} maxDamage={maxDamage} myId={myId} />
      ))}

      <Duels rows={rows} dragon={dragon} />

      <section className="glass card reveal">
        <h2 className="section-title"><Icon name="chart" size={18} />{L.timeline}</h2>
        {tl.status === 'loading' && <div className="stack"><Skeleton height="14rem" radius="14px" /><p className="xs faint">{L.timelineLoading}</p></div>}
        {tl.status === 'done' && !compact && <p className="muted">{L.timelineUnavailable}</p>}
        {compact && <TimelineView compact={compact} rows={rows} dragon={dragon} />}
      </section>
    </>
  );
}

function TeamSummary({ teams, rows, dragon }: { teams: TeamDto[]; rows: GameRow[]; dragon: DataDragon }) {
  const side = (id: number) => {
    const r = rows.filter((x) => x.teamId === id);
    const o = teams.find((x) => x.teamId === id)?.objectives;
    return {
      kills: r.reduce((s, x) => s + x.kills, 0), gold: r.reduce((s, x) => s + x.gold, 0), damage: r.reduce((s, x) => s + x.damage, 0),
      towers: o?.tower?.kills ?? 0, dragons: o?.dragon?.kills ?? 0, barons: o?.baron?.kills ?? 0, heralds: o?.riftHerald?.kills ?? 0, grubs: o?.horde?.kills ?? 0, inhibitors: o?.inhibitor?.kills ?? 0,
      bans: teams.find((x) => x.teamId === id)?.bans ?? [],
    };
  };
  const a = side(100);
  const b = side(200);
  const bars: Array<[string, number, number, string]> = [[L.teamStats.kills, a.kills, b.kills, 'swords'], [L.teamStats.gold, a.gold, b.gold, 'coin'], [L.teamStats.damage, a.damage, b.damage, 'bolt']];
  const objs: Array<[string, number, number]> = [[L.teamStats.towers, a.towers, b.towers], [L.teamStats.dragons, a.dragons, b.dragons], [L.teamStats.barons, a.barons, b.barons], [L.teamStats.heralds, a.heralds, b.heralds], [L.teamStats.grubs, a.grubs, b.grubs], [L.teamStats.inhibitors, a.inhibitors, b.inhibitors]];
  const hasObjs = teams.some((x) => x.objectives);
  return (
    <section className="glass card reveal" style={{ '--i': 1 } as React.CSSProperties}>
      <div className="vs">
        <div className="vs__team vs__team--blue">{L.blue}</div>
        <div className="vs__rows">
          {bars.map(([label, x, y, icon]) => {
            const total = Math.max(1, x + y);
            return (
              <div key={label} className="vs__row">
                <span className="vs__v">{num(x)}</span>
                <div className="vs__mid">
                  <div className="vs__label"><Icon name={icon as 'swords'} size={12} />{label}</div>
                  <div className="vs__bar"><span className="vs__fill vs__fill--blue" style={{ width: `${(x / total) * 100}%` }} /><span className="vs__fill vs__fill--red" style={{ width: `${(y / total) * 100}%` }} /></div>
                </div>
                <span className="vs__v">{num(y)}</span>
              </div>
            );
          })}
        </div>
        <div className="vs__team vs__team--red">{L.red}</div>
      </div>
      {hasObjs && (
        <div className="vs-objs">
          {objs.map(([label, x, y]) => (
            <div key={label} className="vs-obj"><span className={x > y ? 'win-text' : ''}>{x}</span><span className="faint xs">{label}</span><span className={y > x ? 'win-text' : ''}>{y}</span></div>
          ))}
        </div>
      )}
      {(a.bans.length > 0 || b.bans.length > 0) && (
        <div className="bans">
          {[a.bans, b.bans].map((list, i) => (
            <div key={i} className="bans__side">
              <span className="xs faint">{L.teamStats.bans}</span>
              {list.map((x) => (x.championId > 0 ? <span key={x.pickTurn} className="ban"><ChampionIcon dragon={dragon} championId={x.championId} size={26} /></span> : <span key={x.pickTurn} className="gi gi--empty" style={{ width: 26, height: 26 }} />))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function TeamBlock({ team, index, rows, dragon, match, ranks, scores, maxDamage, myId }: {
  team: number; index: number; rows: GameRow[]; dragon: DataDragon; match: MatchDto; ranks: Map<string, LeagueEntryDto | null>;
  scores: Map<string, PlayerMatchScore>; maxDamage: number; myId: string;
}) {
  const win = rows[0]?.win ?? false;
  const kills = rows.reduce((s, r) => s + r.kills, 0);
  const deaths = rows.reduce((s, r) => s + r.deaths, 0);
  const assists = rows.reduce((s, r) => s + r.assists, 0);
  const gold = rows.reduce((s, r) => s + r.gold, 0);
  const c = L.columns;
  return (
    <section className="glass team reveal" style={{ '--i': 2 + index } as React.CSSProperties}>
      <header className={`team__head team__head--${win ? 'win' : 'loss'}`}>
        <h2>{teamName(team)} <span>— {win ? L.victory : L.defeat}</span></h2>
        <span className="xs muted">{kills}/{deaths}/{assists} · {num(gold)} or</span>
      </header>
      <div className="prow prow--head xs faint">
        <span>{c.player}</span><span>{L.score}</span><span>{L.rank}</span><span>{c.kda}</span><span>{c.damage}</span><span>{c.cs}</span><span>{c.vision}</span><span>{c.items}</span>
      </div>
      {rows.map((r, i) => {
        const raw = match.info.participants.find((p) => p.puuid === r.puuid);
        const styles = raw?.perks?.styles;
        const rank = ranks.get(r.puuid);
        const sc = scores.get(r.puuid);
        const me = myId !== '' && myId === `${r.riotIdName ?? ''}#${r.riotIdTag ?? ''}`.toLowerCase();
        const mins = Math.max(1, r.durationS / 60);
        return (
          <div key={r.puuid} className={`prow${me ? ' prow--me' : ''}`} style={{ '--i': i } as React.CSSProperties}>
            <div className="prow__player">
              <ChampionIcon dragon={dragon} championId={r.championId} name={r.championName} size={46} level={r.champLevel} />
              <div className="prow__pair"><SpellIcon dragon={dragon} spellId={r.spell1} size={21} /><SpellIcon dragon={dragon} spellId={r.spell2} size={21} /></div>
              <div className="prow__pair"><RuneIcon dragon={dragon} runeId={styles?.[0]?.selections[0]?.perk} size={21} /><RuneIcon dragon={dragon} runeId={styles?.[1]?.style} size={21} /></div>
              <div className="prow__name">
                <div className="truncate"><strong>{r.riotIdName ?? r.championName}</strong><span className="faint">#{r.riotIdTag}</span></div>
                <div className="xs muted truncate"><RoleIcon role={r.position} size={13} /> {dragon.championName(r.championId) ?? r.championName}</div>
              </div>
            </div>
            <div className="prow__scorecell">
              {sc && (
                <span className="prow__score">
                  {sc.badge && <span className={`chip chip--${sc.badge === 'MVP' ? 'mvp' : 'ace'}`}>{sc.badge}</span>}
                  <ScoreBadge score={sc.score} small hint={MATCH_SCORE_FORMULA} />
                </span>
              )}
            </div>
            <div className="prow__rank">
              <RankEmblem tier={rank?.tier} size={30} />
              <div className="xs">
                {rank === undefined ? <span className="faint">…</span> : rank ? <><div>{rankLabel(rank.tier, rank.rank)}</div><div className="faint">{rank.leaguePoints} LP</div></> : <span className="faint">–</span>}
              </div>
            </div>
            <Tooltip
              content={() => (
                <>
                  <div className="tt__title">{r.kills} / {r.deaths} / {r.assists}</div>
                  <div className="tt__rows">
                    <div className="tt__row"><span className="tt__k">KDA</span><span>{formatKda(r.kills, r.deaths, r.assists)}</span></div>
                    {r.killParticipation !== null && <div className="tt__row"><span className="tt__k">Participation aux kills</span><span>{pct(r.killParticipation)} %</span></div>}
                    {r.pentaKills > 0 && <div className="tt__row"><span className="tt__k">Pentakills</span><span>{r.pentaKills}</span></div>}
                    {r.quadraKills > 0 && <div className="tt__row"><span className="tt__k">Quadrakills</span><span>{r.quadraKills}</span></div>}
                    {r.soloKills ? <div className="tt__row"><span className="tt__k">Solo kills</span><span>{r.soloKills}</span></div> : null}
                  </div>
                </>
              )}
            >
              <div className="prow__kda"><div className="prow__kdanums"><b>{r.kills}</b>/<b className="mrow__deaths">{r.deaths}</b>/<b>{r.assists}</b></div><div className="xs muted">{formatKda(r.kills, r.deaths, r.assists)} · {r.killParticipation === null ? '–' : `${pct(r.killParticipation)} %`}</div></div>
            </Tooltip>
            <Tooltip content={() => <><div className="tt__title">{num(r.damage)} dégâts</div><div className="tt__rows">{r.damageShare !== null && <div className="tt__row"><span className="tt__k">Part de l’équipe</span><span>{pct(r.damageShare)} %</span></div>}<div className="tt__row"><span className="tt__k">Par minute</span><span>{Math.round(r.damage / mins)}</span></div></div></>}>
              <div className="prow__dmg"><span>{num(r.damage)}</span><div className="meter"><div className="meter__fill" style={{ width: `${(r.damage / maxDamage) * 100}%` }} /></div></div>
            </Tooltip>
            <div className="prow__farm"><div>{r.cs} <span className="faint xs">CS</span></div><div className="xs muted">{oneDecimal(r.cs / mins)}/min · {num(r.gold)} <Icon name="coin" size={11} /></div></div>
            <div className="prow__vision"><Icon name="eye" size={13} /> {r.vision}</div>
            <div className="prow__items">{r.items.slice(0, 6).map((id, k) => <ItemIcon key={k} dragon={dragon} itemId={id} size={27} />)}<ItemIcon dragon={dragon} itemId={r.items[6] ?? 0} size={27} /></div>
          </div>
        );
      })}
    </section>
  );
}

function fmtStat(id: string, v: number | null): string {
  if (v === null) return '–';
  if (id === 'kp') return `${pct(v)} %`;
  if (id === 'gold') return Math.round(v).toLocaleString('fr-FR');
  if (id === 'damage') return String(Math.round(v));
  return oneDecimal(v);
}

/** Une statistique d'un duel : valeurs aux extrémités, barres symétriques au centre (la meilleure est mise en avant). */
function DuelStatRow({ id, a, b }: { id: keyof typeof L.duelStats; a: number | null; b: number | null }) {
  const max = Math.max(a ?? 0, b ?? 0, 1e-9);
  const lead = a !== null && b !== null && a !== b ? (a > b ? 'a' : 'b') : null;
  return (
    <div className="dstat">
      <span className={`dstat__v${lead === 'a' ? ' dstat__v--lead' : ''}`}>{fmtStat(id, a)}</span>
      <div className="dstat__mid">
        <span className="dstat__label">{L.duelStats[id]}</span>
        <div className="dstat__bars">
          <div className="dstat__half dstat__half--a"><span className={lead === 'a' ? 'is-lead' : ''} style={{ width: `${((a ?? 0) / max) * 100}%` }} /></div>
          <div className="dstat__half dstat__half--b"><span className={lead === 'b' ? 'is-lead' : ''} style={{ width: `${((b ?? 0) / max) * 100}%` }} /></div>
        </div>
      </div>
      <span className={`dstat__v dstat__v--r${lead === 'b' ? ' dstat__v--lead' : ''}`}>{fmtStat(id, b)}</span>
    </div>
  );
}

function DuelPlayer({ r, dragon, right }: { r: GameRow; dragon: DataDragon; right?: boolean }) {
  return (
    <div className={`duelp${right ? ' duelp--right' : ''}`}>
      <ChampionIcon dragon={dragon} championId={r.championId} name={r.championName} size={56} level={r.champLevel} />
      <div className="duelp__txt">
        <div className="truncate"><strong>{playerName(r)}</strong></div>
        <div className="xs muted truncate">{dragon.championName(r.championId) ?? r.championName}</div>
        <div className="xs"><b>{r.kills}</b>/<b className="loss-text">{r.deaths}</b>/<b>{r.assists}</b></div>
      </div>
    </div>
  );
}

function Duels({ rows, dragon }: { rows: GameRow[]; dragon: DataDragon }) {
  const duels = useMemo(() => laneDuels(rows), [rows]);
  if (duels.length === 0) return null;
  return (
    <section className="reveal">
      <h2 className="section-title"><Icon name="swords" size={18} />{L.duels}</h2>
      <div className="duels">
        {duels.map((d, i) => (
          <article key={d.position} className="duel glass-lite reveal" style={{ '--i': i } as React.CSSProperties}>
            <header className="duel__role"><RoleIcon role={d.position} size={20} />{labels.roles[d.position]}</header>
            <div className="duel__players">
              <DuelPlayer r={d.a} dragon={dragon} />
              <span className="duel__vs">VS</span>
              <DuelPlayer r={d.b} dragon={dragon} right />
            </div>
            <div className="duel__stats">
              {d.stats.map((s) => <DuelStatRow key={s.id} id={s.id} a={s.a} b={s.b} />)}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

const signed = (n: number | null) => (n === null ? '–' : `${n > 0 ? '+' : ''}${Math.round(n).toLocaleString('fr-FR')}`);

function keyPointText(k: KeyPoint, rows: GameRow[], compact: CompactTimeline): string {
  const who = (pid?: number) => (pid ? playerName(rows[pid - 1]) : '');
  const team = teamName(k.teamId);
  const kp = L.keyPoint;
  switch (k.id) {
    case 'first_blood': return kp.first_blood(who(k.killer));
    case 'max_lead': return kp.max_lead(team, Math.round(k.gold ?? 0));
    case 'turning_point': return kp.turning_point(team, Math.round(k.gold ?? compact.winnerMaxDeficit));
    case 'baron': return kp.baron(team);
    case 'soul': return kp.soul(team);
    case 'first_inhibitor': return kp.first_inhibitor(team);
  }
}
const KEYPOINT_ICON = { first_blood: 'skull', max_lead: 'coin', turning_point: 'flame', baron: 'bolt', soul: 'sparkle', first_inhibitor: 'shield' } as const;
const OBJ_GLYPH: Record<ObjectiveEvent['kind'], string> = { dragon: 'D', herald: 'H', baron: 'N', grubs: 'L', tower: 'T', inhibitor: 'I' };

function TimelineView({ compact, rows, dragon }: { compact: CompactTimeline; rows: GameRow[]; dragon: DataDragon }) {
  const [player, setPlayer] = useState('1');
  const minutes = (arr: number[]) => arr.map((y, x) => ({ x, y }));
  const build = compact.builds[player];
  const max = Math.max(compact.durationMs, 1);
  const objs = compact.objectives.filter((o) => o.kind !== 'tower');
  const playerOptions = rows.map((r, i) => ({
    value: String(i + 1),
    label: `${playerName(r)} — ${dragon.championName(r.championId) ?? r.championName}`,
    icon: dragon.imageUrls.champion(r.championId) ? <img className="sel__img" src={dragon.imageUrls.champion(r.championId)!} alt="" width={20} height={20} /> : undefined,
  }));

  return (
    <div className="stack" style={{ gap: 'var(--s-5)' }}>
      <div className="grid-2">
        <ChartCard title={L.goldDiff} subtitle="Positif : l’équipe bleue mène.">
          {(big) => <LineChart compact={!big} zeroLine points={minutes(compact.goldDiff)} yLabel={signed} xFormat={(x) => `${x} min`} tipFormat={(p) => `${p.x} min · ${signed(p.y)} or`} />}
        </ChartCard>
        <ChartCard title={L.csDiff} subtitle="Positif : l’équipe bleue mène.">
          {(big) => <LineChart compact={!big} zeroLine points={minutes(compact.csDiff)} yLabel={signed} xFormat={(x) => `${x} min`} tipFormat={(p) => `${p.x} min · ${signed(p.y)} CS`} />}
        </ChartCard>
      </div>

      <div className="grid-2 grid-2--wide-left">
        <div>
          <h3>{L.lanes}</h3>
          <div className="lanes">
            {compact.duels.map((d) => (
              <div key={d.position} className="lane">
                <div className="lane__who"><RoleIcon role={d.position} size={20} /><span className="truncate xs muted">{playerName(rows[d.blue - 1])} <span className="faint">vs</span> {playerName(rows[d.red - 1])}</span></div>
                <div className="lane__vals">
                  {([['Or 10′', d.goldDiff10], ['CS 10′', d.csDiff10], ['Or 15′', d.goldDiff15], ['CS 15′', d.csDiff15]] as Array<[string, number | null]>).map(([l, v]) => (
                    <div key={l} className="lane__val"><span className="xs faint">{l}</span><b className={v === null ? 'faint' : v >= 0 ? 'win-text' : 'loss-text'}>{signed(v)}</b></div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3>{L.keyPoints}</h3>
          <ol className="keypoints">
            {compact.keyPoints.map((k, i) => (
              <li key={i} className="keypoint"><span className="keypoint__icon"><Icon name={KEYPOINT_ICON[k.id]} size={15} /></span><strong className="keypoint__time">{mmss(k.t)}</strong><span>{keyPointText(k, rows, compact)}</span></li>
            ))}
          </ol>
          <details className="formula">
            <summary className="small muted">{L.rules}</summary>
            <ul className="muted small">
              {Object.entries(KEY_POINT_RULES).map(([id, rule]) => <li key={id}>{rule}</li>)}
              <li>Remontada : l’équipe gagnante a été menée d’au moins 3 000 or à un moment de la partie.</li>
            </ul>
          </details>
        </div>
      </div>

      <div>
        <h3>{L.objectives}</h3>
        <div className="strip" role="img" aria-label={L.objectives}>
          <span className="strip__axis" />
          {objs.map((o, i) => (
            <Tooltip key={i} focusable={false} delay={80} content={`${mmss(o.t)} · ${L.objectiveKinds[o.kind]} · ${teamName(o.teamId)}`}>
              <span className={`strip__mark strip__mark--${o.teamId}`} style={{ left: `${(o.t / max) * 100}%`, top: o.teamId === 100 ? 2 : 'auto', bottom: o.teamId === 200 ? 2 : 'auto' }}>{OBJ_GLYPH[o.kind]}</span>
            </Tooltip>
          ))}
        </div>
        <div className="xs faint strip__legend"><span>D dragon</span><span>H héraut</span><span>N nashor</span><span>L larves</span><span>I inhibiteur</span></div>
      </div>

      <div>
        <h3>{L.builds}</h3>
        <Select value={player} options={playerOptions} onChange={setPlayer} label={L.builds} minWidth={320} />
        {build ? (
          <div className="stack" style={{ marginTop: 'var(--s-4)' }}>
            <div className="skills">
              {build.skills.map((s, i) => <span key={i} className={`skill skill--${s}`} title={`Niveau ${i + 1}`}>{L.skillSlots[s]}</span>)}
              {build.skills.length === 0 && <span className="muted">–</span>}
            </div>
            <div className="builds">
              {build.items.map((it, i) => (
                <div key={i} className="buy"><ItemIcon dragon={dragon} itemId={it.itemId} size={38} /><span className="xs faint">{mmss(it.t)}</span></div>
              ))}
            </div>
          </div>
        ) : <p className="muted">{L.timelineUnavailable}</p>}
      </div>
    </div>
  );
}
