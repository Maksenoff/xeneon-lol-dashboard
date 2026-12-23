import { useMemo } from 'react';
import { championStats, rankLabel, rankProgress, rankedGames, reconstructLp, summarize, DEFAULT_LP_PER_GAME, type DataDragon, type GameRow, type LeagueEntryDto } from '@xeneon/core';
import { oneDecimal, pct } from '../../format';
import { profilLabels as P, t } from '../../i18n/fr';
import { AnimatedNumber } from '../../ui/AnimatedNumber';
import { RankEmblem } from '../../ui/RankEmblem';
import { courbe, moyenneMobile } from '../../ui/mouvement';
import { teinte } from '../accueilLogique';

/** Courbe de LP des 30 derniers jours (estimée) en tracé lissé qui passe par chaque partie, espacées régulièrement. */
function MiniCourbe({ valeurs }: { valeurs: number[] }) {
  const g = useMemo(() => {
    const W = 280;
    const H = 70;
    const lisses = moyenneMobile(valeurs, Math.min(6, Math.max(1, Math.round(valeurs.length / 14))));
    const f = courbe(lisses);
    const lo = Math.min(...lisses);
    const hi = Math.max(...lisses);
    const y = (v: number) => 62 - ((v - lo) / Math.max(1, hi - lo)) * 54;
    const pas = 6;
    const n = (valeurs.length - 1) * pas;
    const pts = Array.from({ length: n + 1 }, (_, i) => [4 + (i / n) * (W - 8), y(f(i / pas))] as const);
    const ligne = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    return { ligne, aire: `${ligne} L${W - 4},${H} L4,${H} Z`, fin: pts.at(-1)![1] };
  }, [valeurs]);
  return (
    <svg role="img" aria-label="Courbe de LP estimée sur 30 jours" viewBox="0 0 280 70" className="mini-lp">
      <defs><linearGradient id="miniLp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c8aa6e" stopOpacity=".38" /><stop offset="1" stopColor="#c8aa6e" stopOpacity="0" /></linearGradient></defs>
      <path d={g.aire} fill="url(#miniLp)" />
      <path d={g.ligne} pathLength={1} className="mini-lp__trait" />
      <circle cx="276" cy={g.fin} r="4.5" fill="#fff6dc" stroke="#071624" strokeWidth="2" />
    </svg>
  );
}

function PanneauSolo({ entry, rows }: { entry: LeagueEntryDto | null; rows: GameRow[] }) {
  const prog = entry ? rankProgress(entry.tier, entry.rank, entry.leaguePoints) : null;
  const couleur = teinte(entry?.tier);
  const pointsLp = useMemo(() => {
    if (!entry) return [];
    const depuis = Date.now() - 30 * 86400_000;
    const jeux = rankedGames(rows, 'RANKED_SOLO_5x5').filter((g) => g.gameEnd >= depuis);
    return jeux.length >= 6 ? reconstructLp(jeux, { tier: entry.tier, division: entry.rank, lp: entry.leaguePoints }, DEFAULT_LP_PER_GAME) : [];
  }, [entry, rows]);
  const net = pointsLp.length > 1 ? pointsLp.at(-1)!.value - pointsLp[0]!.value : null;
  const total = entry ? entry.wins + entry.losses : 0;

  return (
    <section className="panneau rail-rang" style={{ '--palier': couleur } as React.CSSProperties}>
      <div className="rail-rang__tete">
        <RankEmblem tier={entry?.tier} size={116} />
        <div className="rail-rang__texte">
          <h2>{t.profile.soloDuo.replace('Classé ', '')}</h2>
          {entry ? (
            <>
              <div className="rail-rang__palier" style={{ color: couleur }}>{rankLabel(entry.tier, entry.rank)}</div>
              <div className="rail-rang__lp"><AnimatedNumber value={entry.leaguePoints} /> LP</div>
            </>
          ) : <div className="rail-rang__palier rail-rang__palier--vide">{t.profile.unranked}</div>}
        </div>
      </div>
      {entry && prog && (
        <>
          {!prog.apex && <div className="rail-barre"><span style={{ width: `${prog.pct}%`, background: couleur }} /></div>}
          <div className="rail-rang__ligne">
            {!prog.apex && prog.next && prog.lpToNext !== null ? <span>{P.lpBefore(prog.lpToNext, prog.next)}</span> : <span />}
            {!prog.apex && <strong>{prog.pct} %</strong>}
          </div>
          <div className="rail-rang__sous">{P.winsLosses(entry.wins, entry.losses)}{total > 0 && ` · ${pct(entry.wins / total)} %`}</div>
        </>
      )}
      {net !== null && (
        <div className="rail-rang__lp30">
          <div className="rail-rang__ligne"><span>{P.last30}</span><strong style={{ color: net >= 0 ? 'var(--win)' : 'var(--loss)' }}>≈ {net >= 0 ? '+' : '−'}{Math.abs(Math.round(net))} LP</strong></div>
          <MiniCourbe valeurs={pointsLp.map((p) => p.value)} />
          <p className="rail-note">{P.curveNote(DEFAULT_LP_PER_GAME)}</p>
        </div>
      )}
    </section>
  );
}

function PanneauFlex({ entry }: { entry: LeagueEntryDto }) {
  const total = entry.wins + entry.losses;
  const couleur = teinte(entry.tier);
  return (
    <section className="panneau rail-flex">
      <RankEmblem tier={entry.tier} size={72} />
      <div className="grow">
        <h2>{t.profile.flex.replace('Classé ', '')}</h2>
        <div className="rail-flex__rang" style={{ color: couleur }}>{rankLabel(entry.tier, entry.rank)} <span>{entry.leaguePoints} LP</span></div>
        <div className="rail-rang__sous">{entry.wins} V, {entry.losses} D</div>
      </div>
      {total > 0 && <strong>{pct(entry.wins / total)} %</strong>}
    </section>
  );
}

function Delta({ cur, prev, mult = 1, dec = 1, suffixe = '' }: { cur: number | null; prev: number | null | undefined; mult?: number; dec?: number; suffixe?: string }) {
  if (cur === null || prev == null) return <span />;
  const d = (cur - prev) * mult;
  if (Math.abs(d) < 0.5 * 10 ** -dec) return <span />;
  return <span className={d > 0 ? 'ecart ecart--haut' : 'ecart ecart--bas'}>{d > 0 ? '▲' : '▼'} {Math.abs(d).toFixed(dec).replace('.', ',')}{suffixe}</span>;
}

function PanneauForme({ rows }: { rows: GameRow[] }) {
  const joues = rows.filter((r) => !r.remake);
  const cur = summarize(joues.slice(0, 20));
  const prev = joues.length >= 30 ? summarize(joues.slice(20, 40)) : null;
  const ok = prev && prev.games >= 10;
  if (cur.games < 3) return null;
  const lignes: Array<[string, React.ReactNode, React.ReactNode]> = [
    [P.statRows.wr, cur.winrate === null ? '–' : <><AnimatedNumber value={cur.winrate * 100} /> %</>, ok ? <Delta cur={cur.winrate} prev={prev.winrate} mult={100} dec={0} suffixe=" pts" /> : <span />],
    [P.statRows.kda, cur.kda === null ? '–' : <AnimatedNumber value={cur.kda} decimals={1} />, ok ? <Delta cur={cur.kda} prev={prev.kda} /> : <span />],
    [P.statRows.cs, cur.csPerMin === null ? '–' : <AnimatedNumber value={cur.csPerMin} decimals={1} />, ok ? <Delta cur={cur.csPerMin} prev={prev.csPerMin} /> : <span />],
    [P.statRows.vision, cur.visionPerMin === null ? '–' : <AnimatedNumber value={cur.visionPerMin} decimals={1} />, ok ? <Delta cur={cur.visionPerMin} prev={prev.visionPerMin} /> : <span />],
    [P.statRows.dmg, cur.damagePerMin === null ? '–' : <AnimatedNumber value={cur.damagePerMin} />, ok ? <Delta cur={cur.damagePerMin} prev={prev.damagePerMin} dec={0} /> : <span />],
    [P.statRows.kp, cur.killParticipation === null ? '–' : <><AnimatedNumber value={cur.killParticipation * 100} /> %</>, ok ? <Delta cur={cur.killParticipation} prev={prev.killParticipation} mult={100} dec={0} suffixe=" pts" /> : <span />],
  ];
  return (
    <section className="panneau rail-forme">
      <div className="rail-forme__tete"><h2 className="titre-bloc">{P.last20}</h2>{ok && <span>{P.vsBefore}</span>}</div>
      {lignes.map(([k, v, d]) => <div key={k} className="rail-forme__ligne"><span>{k}</span><strong>{v}</strong>{d}</div>)}
    </section>
  );
}

function PanneauMains({ rows, dragon, onPick }: { rows: GameRow[]; dragon: DataDragon; onPick: (championId: number) => void }) {
  const mains = useMemo(() => championStats(rows).slice(0, 5), [rows]);
  if (mains.length === 0) return null;
  return (
    <section className="panneau rail-mains">
      <h2 className="titre-bloc">{P.mostPlayed}</h2>
      <div className="rail-note rail-note--sous">{P.analysed(rows.filter((r) => !r.remake).length)}</div>
      {mains.map((c) => (
        <button key={c.championId} type="button" className="rail-main" onClick={() => onPick(c.championId)} title={`Filtrer les parties sur ${dragon.championName(c.championId) ?? c.championName}`}>
          {dragon.imageUrls.champion(c.championId) ? <img src={dragon.imageUrls.champion(c.championId)!} alt="" width={40} height={40} /> : <span className="rail-main__vide" />}
          <span><strong>{dragon.championName(c.championId) ?? c.championName}</strong><span>{P.games(c.games)}</span></span>
          <span className="rail-main__stats"><strong style={{ color: c.winrate >= 0.5 ? 'var(--win)' : 'var(--loss)' }}>{pct(c.winrate)} %</strong><span>{oneDecimal(c.kda)} KDA</span></span>
        </button>
      ))}
    </section>
  );
}

export function ProfilRail({ solo, flex, rows, dragon, onPickChampion }: {
  solo: LeagueEntryDto | null; flex: LeagueEntryDto | null; rows: GameRow[]; dragon: DataDragon; onPickChampion: (id: number) => void;
}) {
  return (
    <aside className="profil__rail" aria-label="Rangs et forme">
      <PanneauSolo entry={solo} rows={rows} />
      {flex && <PanneauFlex entry={flex} />}
      <PanneauForme rows={rows} />
      <PanneauMains rows={rows} dragon={dragon} onPick={onPickChampion} />
    </aside>
  );
}
