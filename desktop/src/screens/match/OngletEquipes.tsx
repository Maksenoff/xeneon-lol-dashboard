import { useMemo } from 'react';
import { rankLabel, type DataDragon, type GameRow, type LeagueEntryDto, type MatchDto, type PlayerMatchScore } from '@xeneon/core';
import { formatKda, oneDecimal, pct } from '../../format';
import { partieLabels as L } from '../../i18n/fr';
import { ChampionIcon, ItemIcon, RuneIcon, SpellIcon } from '../../ui/GameIcons';
import { Illustration } from '../../ui/Illustration';
import { RankEmblem } from '../../ui/RankEmblem';
import { teinte } from '../accueilLogique';
import { aObjectifs, bilanEquipe, nombre, nomJoueur, roleCourt, type BilanEquipe } from './donnees';

function Barres({ lignes }: { lignes: Array<[string, number, number]> }) {
  return (
    <div className="resume__barres">
      {lignes.map(([nom, x, y]) => {
        const max = Math.max(x, y, 1);
        return (
          <div key={nom} className="resume__ligne">
            <b className="resume__v resume__v--bleu">{nombre(x)}</b>
            <span className="resume__piste"><span className="resume__trait resume__trait--bleu" style={{ width: `${(x / max) * 100}%` }} /></span>
            <span className="resume__nom">{nom}</span>
            <span className="resume__piste"><span className="resume__trait resume__trait--rouge" style={{ width: `${(y / max) * 100}%` }} /></span>
            <b className="resume__v resume__v--rouge">{nombre(y)}</b>
          </div>
        );
      })}
    </div>
  );
}

function Resume({ a, b, afficheObjectifs }: { a: BilanEquipe; b: BilanEquipe; afficheObjectifs: boolean }) {
  const objs: Array<[string, number, number]> = [
    [L.objectives.towers, a.towers, b.towers], [L.objectives.dragons, a.dragons, b.dragons], [L.objectives.barons, a.barons, b.barons],
    [L.objectives.heralds, a.heralds, b.heralds], [L.objectives.grubs, a.grubs, b.grubs], [L.objectives.inhibitors, a.inhibitors, b.inhibitors],
  ];
  return (
    <section className="panneau resume" data-a>
      <div className="resume__haut">
        <div className="resume__equipe resume__equipe--bleue"><strong>{L.blueTeam}</strong><span>{a.win ? L.win : L.loss}</span></div>
        <Barres lignes={[['Kills', a.kills, b.kills], ['Or', a.gold, b.gold], ['Dégâts', a.damage, b.damage]]} />
        <div className="resume__equipe resume__equipe--rouge"><strong>{L.redTeam}</strong><span>{b.win ? L.win : L.loss}</span></div>
      </div>
      {afficheObjectifs && (
        <div className="resume__objectifs">
          {objs.map(([nom, x, y]) => (
            <div key={nom}><span><b className="texte-win">{x}</b> à <b className="texte-loss">{y}</b></span><small>{nom}</small></div>
          ))}
        </div>
      )}
    </section>
  );
}

function Records({ rows, dragon }: { rows: GameRow[]; dragon: DataDragon }) {
  const mins = Math.max(1, (rows[0]?.durationS ?? 60) / 60);
  const kda = (r: GameRow) => (r.kills + r.assists) / Math.max(1, r.deaths);
  const defs: Array<[string, (r: GameRow) => number, (v: number) => string]> = [
    ['Le plus de kills', (r) => r.kills, (v) => `${v} kills`],
    ['Le plus d’assistances', (r) => r.assists, (v) => `${v} assistances`],
    ['Le meilleur KDA', kda, (v) => oneDecimal(v)],
    ['Le plus de dégâts', (r) => r.damage, (v) => nombre(v)],
    ['Le plus d’or', (r) => r.gold, (v) => nombre(v)],
    ['Le plus de CS', (r) => r.cs, (v) => `${v} (${oneDecimal(v / mins)}/min)`],
    ['La meilleure vision', (r) => r.vision, (v) => `${v}`],
    ['Le plus de morts', (r) => r.deaths, (v) => `${v} morts`],
  ];
  return (
    <section className="panneau" data-a>
      <h2 className="equipes__titre">Records de la partie</h2>
      <div className="records">
        {defs.map(([nom, f, fmt]) => {
          const best = rows.reduce((m, r) => (f(r) > f(m) ? r : m), rows[0]!);
          return (
            <div key={nom} className={`record record--${best.teamId === 100 ? 'bleu' : 'rouge'}`}>
              <ChampionIcon dragon={dragon} championId={best.championId} size={38} />
              <span><small>{nom}</small><b>{fmt(f(best))}</b><em className="truncate">{nomJoueur(best)}</em></span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Bannis({ liste, dragon }: { liste: BilanEquipe['bans']; dragon: DataDragon }) {
  if (liste.length === 0) return null;
  return (
    <div className="bannis"><span>{L.bans}</span>{liste.map((b) => <span key={b.pickTurn} className="banni">{b.championId > 0 ? <ChampionIcon dragon={dragon} championId={b.championId} size={30} /> : <span className="banni__vide" />}</span>)}</div>
  );
}

function LigneJoueur({ r, dragon, rang, score, moi, match, degatsMax }: {
  r: GameRow; dragon: DataDragon; rang: LeagueEntryDto | null | undefined; score?: PlayerMatchScore; moi: boolean; match: MatchDto; degatsMax: number;
}) {
  const brut = match.info.participants.find((p) => p.puuid === r.puuid);
  const styles = brut?.perks?.styles;
  const mins = Math.max(1, r.durationS / 60);
  const nom = dragon.championName(r.championId) ?? r.championName;
  return (
    <div className={`ligne jr${moi ? ' ligne--moi' : ''}`} data-a>
      <span className="ligne__image"><Illustration dragon={dragon} championId={r.championId} position="50% 20%" /></span>
      <span className="jr__niveau">{r.champLevel ?? '–'}</span>
      <div className="jr__identite">
        <span className="jr__icones">
          <SpellIcon dragon={dragon} spellId={r.spell1} size={24} /><RuneIcon dragon={dragon} runeId={styles?.[0]?.selections[0]?.perk} size={24} />
          <SpellIcon dragon={dragon} spellId={r.spell2} size={24} /><RuneIcon dragon={dragon} runeId={styles?.[1]?.style} size={24} />
        </span>
        <span className="jr__nom"><strong className="truncate">{r.riotIdName ?? nom}<small>#{r.riotIdTag}</small></strong><span className="truncate">{nom}{r.position ? `, ${roleCourt(r.position)}` : ''}</span></span>
      </div>
      <div className="jr__score">{score ? <><strong>{Math.round(score.score)}</strong>{score.badge && <span className={score.badge === 'MVP' ? 'badge-mvp' : 'badge-ace'}>{score.badge}</span>}</> : '–'}</div>
      <div className="jr__rang">
        {rang === undefined ? <span className="faint">…</span> : rang ? (
          <><RankEmblem tier={rang.tier} size={36} /><span><b style={{ color: teinte(rang.tier) }}>{rankLabel(rang.tier, rang.rank)}</b><small>{rang.leaguePoints} LP</small></span></>
        ) : <span className="jr__sans">{L.unranked}</span>}
      </div>
      <div className="jr__stats">
      <div className="jr__kda"><b>{r.kills} / <i>{r.deaths}</i> / {r.assists}</b><small>{formatKda(r.kills, r.deaths, r.assists)} KDA{r.killParticipation === null ? '' : `, ${pct(r.killParticipation)} %`}</small></div>
      <div className="jr__degats">
        <span className="jr__degats-haut"><b>{nombre(r.damage)}</b><small>{r.damageShare === null ? '' : `${pct(r.damageShare)} %`}</small></span>
        <span className="jr__piste"><span className={r.teamId === 100 ? 'jr__trait--bleu' : 'jr__trait--rouge'} style={{ width: `${(r.damage / degatsMax) * 100}%` }} /></span>
      </div>
      <div className="jr__farm"><b>{r.cs}</b> <small>({oneDecimal(r.cs / mins)}/min)</small><small>{nombre(r.gold)} or</small></div>
      <div className="jr__vision"><small>Vision</small><b>{r.vision}</b></div>
      <div className="jr__objets">{r.items.slice(0, 6).map((id, i) => <ItemIcon key={i} dragon={dragon} itemId={id} size={26} />)}<ItemIcon dragon={dragon} itemId={r.items[6] ?? 0} size={26} /></div>
      </div>
    </div>
  );
}

export function OngletEquipes({ rows, match, dragon, ranks, scores, moiPuuid }: {
  rows: GameRow[]; match: MatchDto; dragon: DataDragon; ranks: Map<string, LeagueEntryDto | null>; scores: Map<string, PlayerMatchScore>; moiPuuid: string | null;
}) {
  const a = useMemo(() => bilanEquipe(rows, match.info.teams, 100), [rows, match]);
  const b = useMemo(() => bilanEquipe(rows, match.info.teams, 200), [rows, match]);
  const dureeMin = Math.max(1, (rows[0]?.durationS ?? 60) / 60);
  const degatsMax = Math.max(1, ...rows.map((r) => r.damage));
  return (
    <div className="equipes">
      <Resume a={a} b={b} afficheObjectifs={aObjectifs(match)} />
      <div className="equipes__cols">
      {[{ id: 100, t: a, nom: L.blueTeam, cls: 'bleue' }, { id: 200, t: b, nom: L.redTeam, cls: 'rouge' }].map(({ id, t, nom, cls }) => (
        <section key={id} className="equipe" aria-label={nom}>
          <header className="equipe__tete" data-a>
            <h2><span className={`equipe__nom equipe__nom--${cls}`}>{nom}</span> {t.win ? L.win : L.loss}</h2>
            <span>{L.teamTotals(t.kills, t.deaths, t.assists)}</span>
          </header>
          <div className="equipe__liste">
            {rows.filter((r) => r.teamId === id).map((r) => (
              <LigneJoueur key={r.puuid} r={r} dragon={dragon} rang={ranks.get(r.puuid)} score={scores.get(r.puuid)} moi={r.puuid === moiPuuid} match={match} degatsMax={degatsMax} />
            ))}
          </div>
          <Bannis liste={t.bans} dragon={dragon} />
        </section>
      ))}
      </div>
      <section className="panneau" data-a>
        <h2 className="equipes__titre">Comparatif détaillé</h2>
        <div className="resume__haut resume__haut--bas"><span className="resume__equipe resume__equipe--bleue"><strong>{L.blueTeam}</strong></span>
          <Barres lignes={[
            ['Assistances', a.assists, b.assists], ['Morts', a.deaths, b.deaths],
            ['CS', rows.filter((r) => r.teamId === 100).reduce((n, r) => n + r.cs, 0), rows.filter((r) => r.teamId === 200).reduce((n, r) => n + r.cs, 0)],
            ['Vision', rows.filter((r) => r.teamId === 100).reduce((n, r) => n + r.vision, 0), rows.filter((r) => r.teamId === 200).reduce((n, r) => n + r.vision, 0)],
            ['Dégâts par min', Math.round(a.damage / dureeMin), Math.round(b.damage / dureeMin)],
            ['Or par min', Math.round(a.gold / dureeMin), Math.round(b.gold / dureeMin)],
          ]} />
          <span className="resume__equipe resume__equipe--rouge"><strong>{L.redTeam}</strong></span></div>
      </section>
      <Records rows={rows} dragon={dragon} />
      <p className="note-bas">{L.scoreNote}</p>
    </div>
  );
}
