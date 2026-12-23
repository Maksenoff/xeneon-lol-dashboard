import { useMemo, useRef, useState } from 'react';
import { championStats, getTopMastery, type ChampionStats, type DataDragon, type GameRow, type Platform } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { formatPts, oneDecimal, pct, timeAgo } from '../../format';
import { labels } from '../../i18n/fr';
import { riotClient } from '../../platform/services';
import { useAsync } from '../../useAsync';
import { Illustration } from '../../ui/Illustration';
import { Tooltip } from '../../ui/Tooltip';
import { useGlisse } from '../../ui/mouvement';

type Tri = 'last' | 'games' | 'winrate' | 'kda' | 'csPerMin' | 'goldPerMin' | 'damagePerMin' | 'visionPerMin' | 'killParticipation';
type Maitrise = { championLevel: number; championPoints: number };
const ROLES = [['', 'Tous les rôles'], ['TOP', 'Top'], ['JUNGLE', 'Jungle'], ['MIDDLE', 'Mid'], ['BOTTOM', 'ADC'], ['UTILITY', 'Support']] as const;
const roleBas = (r: string | null) => (r ? (r === 'BOTTOM' ? 'ADC' : (labels.roles[r] ?? '').toLowerCase()) : '');
const valeur = (c: ChampionStats, k: Tri): number => (k === 'last' ? c.lastPlayed : k === 'killParticipation' ? (c.killParticipation ?? -1) : c[k]);

function Carte({ c, rang, dragon, m, now }: { c: ChampionStats; rang: number; dragon: DataDragon; m?: Maitrise; now: number }) {
  return (
    <article className={`carte-champ${rang === 0 ? ' carte-champ--premiere' : ''}`} data-a>
      <div className="carte-champ__art"><Illustration dragon={dragon} championId={c.championId} position="50% 30%" /></div>
      <span className="carte-champ__voile" aria-hidden />
      {m && (
        <Tooltip content={`Niveau de maîtrise ${m.championLevel} · ${m.championPoints.toLocaleString('fr-FR')} points`} focusable={false}>
          <span className="carte-champ__maitrise"><strong>{m.championLevel}</strong><span>{formatPts(m.championPoints)}</span></span>
        </Tooltip>
      )}
      <div className="carte-champ__corps">
        <h3>{dragon.championName(c.championId) ?? c.championName}</h3>
        <p>{c.mainRole ? `Surtout ${roleBas(c.mainRole)}, ` : ''}{timeAgo(c.lastPlayed, now).replace(/^il y a/, 'il y a')}</p>
        <div className="carte-champ__stats">
          <div><b>{c.games}</b><span>parties</span></div>
          <div><b className={c.winrate >= 0.5 ? 'texte-win' : 'texte-loss'}>{pct(c.winrate)} %</b><span>victoires</span></div>
          <div><b>{oneDecimal(c.kda)}</b><span>KDA</span></div>
        </div>
      </div>
    </article>
  );
}

export function ChampionsTab({ rows, dragon, platform, puuid }: { rows: GameRow[]; dragon: DataDragon; platform: Platform; puuid: string }) {
  const [role, setRole] = useState('');
  const [tri, setTri] = useState<Tri>('games');
  const [mastery] = useAsync(() => getTopMastery(riotClient, platform, puuid, 300).catch(() => []), [platform, puuid]);
  const zone = useRef<HTMLTableSectionElement>(null);
  const now = Date.now();

  const maitrise = useMemo(() => new Map<number, Maitrise>(mastery.status === 'done' ? mastery.data.map((m) => [m.championId, m]) : []), [mastery]);
  const tous = useMemo(() => championStats(rows, role || undefined), [rows, role]);
  const tries = useMemo(() => [...tous].sort((a, b) => valeur(b, tri) - valeur(a, tri) || b.games - a.games), [tous, tri]);
  const podium = useMemo(() => [...tous].sort((a, b) => b.games - a.games).slice(0, 3), [tous]);
  const maxParties = Math.max(1, ...tries.map((c) => c.games));
  useGlisse(zone, tries.map((c) => c.championId).join(','));

  const th = (k: Tri, label: string, cls = '') => (
    <th className={`num ${cls}`}><button type="button" className={`tri${tri === k ? ' tri--actif' : ''}`} aria-pressed={tri === k} onClick={() => setTri(k)}>{label}</button></th>
  );

  return (
    <div>
      <div className="filtres" data-a>
        <div className="puces" role="group" aria-label={labels.overview.filterRole}>
          {ROLES.map(([id, nom]) => <button key={id} type="button" className="puce" aria-pressed={role === id} onClick={() => setRole(id)}>{nom}</button>)}
        </div>
        <span className="filtres__compte">{tous.length} champion{tous.length > 1 ? 's' : ''} joué{tous.length > 1 ? 's' : ''}</span>
      </div>
      {tries.length === 0 ? (
        <EmptyState icon="users" message={labels.champions.empty} />
      ) : (
        <>
          <div className="podium-champs">{podium.map((c, i) => <Carte key={c.championId} c={c} rang={i} dragon={dragon} m={maitrise.get(c.championId)} now={now} />)}</div>
          <div className="panneau tableau" data-a>
            <div className="tableau__defile">
              <table>
                <thead>
                  <tr>
                    {th('last', 'Champion, dernière partie', 'gauche')}
                    {th('games', 'Parties')}
                    {th('winrate', 'Victoires')}
                    {th('kda', 'KDA')}
                    {th('csPerMin', 'CS /min')}
                    {th('goldPerMin', 'Or /min')}
                    {th('damagePerMin', 'Dégâts /min')}
                    {th('visionPerMin', 'Vision /min')}
                    {th('killParticipation', 'Part. kills')}
                    <th className="num">Forme</th>
                    <th className="num">Maîtrise</th>
                  </tr>
                </thead>
                <tbody ref={zone}>
                  {tries.map((c) => {
                    const m = maitrise.get(c.championId);
                    return (
                      <tr key={c.championId} data-k={c.championId}>
                        <td>
                          <div className="champ-cell">
                            {dragon.imageUrls.champion(c.championId) ? <img src={dragon.imageUrls.champion(c.championId)!} alt="" width={44} height={44} draggable={false} /> : <span className="champ-cell__vide" />}
                            <div><strong>{dragon.championName(c.championId) ?? c.championName}</strong><span>{timeAgo(c.lastPlayed, now)}{c.pentaKills > 0 ? `, ${c.pentaKills} penta` : ''}</span></div>
                          </div>
                        </td>
                        <td className="num"><b>{c.games}</b><span className="barre-mini"><span style={{ width: `${(c.games / maxParties) * 100}%` }} /></span></td>
                        <td className={`num ${c.winrate >= 0.5 ? 'texte-win' : 'texte-loss'}`}><b>{pct(c.winrate)} %</b></td>
                        <td className="num"><b>{oneDecimal(c.kda)}</b><span className="detail">{oneDecimal(c.avgKills)} / <i>{oneDecimal(c.avgDeaths)}</i> / {oneDecimal(c.avgAssists)}</span></td>
                        <td className="num">{oneDecimal(c.csPerMin)}</td>
                        <td className="num">{Math.round(c.goldPerMin)}</td>
                        <td className="num">{Math.round(c.damagePerMin)}</td>
                        <td className="num">{oneDecimal(c.visionPerMin)}</td>
                        <td className="num">{c.killParticipation === null ? '–' : `${pct(c.killParticipation)} %`}</td>
                        <td className="num"><span className="forme5">{c.recent.map((w, k) => <i key={k} className={w ? 'forme5--win' : 'forme5--loss'} />)}</span></td>
                        <td className="num">{m ? <Tooltip content={`${m.championPoints.toLocaleString('fr-FR')} points`}><span className="maitrise"><b>{m.championLevel}</b><span>{formatPts(m.championPoints)}</span></span></Tooltip> : <span className="faint">–</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="note-bas">Clique sur un titre de colonne pour trier. Forme : 5 dernières parties, la plus récente à gauche. Maîtrise : niveau et points.</p>
        </>
      )}
    </div>
  );
}
