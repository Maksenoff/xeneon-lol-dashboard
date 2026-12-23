import { useMemo } from 'react';
import { rankLabel, scoreTier, type DataDragon, type GameRow, type LeagueEntryDto, type MatchDto, type PlayerMatchScore } from '@xeneon/core';
import { formatKda, oneDecimal, pct } from '../../format';
import { partieLabels as L } from '../../i18n/fr';
import { ChampionIcon, ItemIcon, RuneIcon, SpellIcon } from '../../ui/GameIcons';
import { Illustration } from '../../ui/Illustration';
import { Icon, type IconName } from '../../ui/Icon';
import { RankEmblem } from '../../ui/RankEmblem';
import { teinte } from '../accueilLogique';
import { Anneau, Radar, ScoreAnneau, useCompte } from './Graphiques';
import { aObjectifs, bilanEquipe, nombre, nomJoueur, roleCourt, type BilanEquipe } from './donnees';

function Resume({ a, b, afficheObjectifs }: { a: BilanEquipe; b: BilanEquipe; afficheObjectifs: boolean }) {
  const objs: Array<[string, number, number]> = [
    [L.objectives.towers, a.towers, b.towers], [L.objectives.dragons, a.dragons, b.dragons], [L.objectives.barons, a.barons, b.barons],
    [L.objectives.heralds, a.heralds, b.heralds], [L.objectives.grubs, a.grubs, b.grubs], [L.objectives.inhibitors, a.inhibitors, b.inhibitors],
  ];
  return (
    <section className="panneau resume" data-a>
      <div className="resume__haut">
        <div className="resume__equipe resume__equipe--bleue"><strong>{L.blueTeam}</strong><span>{a.win ? L.win : L.loss}</span></div>
        <div className="anneaux">
          <Anneau nom="Kills" a={a.kills} b={b.kills} fmt={nombre} />
          <Anneau nom="Or" a={a.gold} b={b.gold} fmt={nombre} />
          <Anneau nom="Dégâts" a={a.damage} b={b.damage} fmt={nombre} />
        </div>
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

function Comparatif({ rows, a, b, dureeMin }: { rows: GameRow[]; a: BilanEquipe; b: BilanEquipe; dureeMin: number }) {
  const somme = (id: number, f: (r: GameRow) => number) => rows.filter((r) => r.teamId === id).reduce((n, r) => n + f(r), 0);
  const kdaEq = (t: BilanEquipe) => Math.round(((t.kills + t.assists) / Math.max(1, t.deaths)) * 10) / 10;
  const lignes: Array<[string, number, number, boolean?]> = [
    ['Kills', a.kills, b.kills], ['Assistances', a.assists, b.assists], ['Morts', a.deaths, b.deaths, true], ['KDA d’équipe', kdaEq(a), kdaEq(b)],
    ['CS', somme(100, (r) => r.cs), somme(200, (r) => r.cs)], ['Vision', somme(100, (r) => r.vision), somme(200, (r) => r.vision)],
    ['Dégâts par min', Math.round(a.damage / dureeMin), Math.round(b.damage / dureeMin)], ['Or par min', Math.round(a.gold / dureeMin), Math.round(b.gold / dureeMin)],
  ];
  const radar = lignes.filter((l) => !l[3] && l[0] !== 'KDA d’équipe');
  return (
    <section className="panneau comparatif" data-a>
      <h2 className="equipes__titre">Comparatif des équipes</h2>
      <div className="comparatif__corps">
        <div className="comparatif__radar">
          <Radar axes={radar.map((l) => l[0])} a={radar.map((l) => l[1] / Math.max(l[1], l[2], 1))} b={radar.map((l) => l[2] / Math.max(l[1], l[2], 1))} />
          <div className="comparatif__legende"><span><i className="pt pt--b" />{L.blueTeam}</span><span><i className="pt pt--r" />{L.redTeam}</span></div>
        </div>
        <div className="tuiles">
          {lignes.map(([nom, x, y, moins]) => {
            const gagnant = x === y ? 0 : (x > y) === !moins ? 1 : 2;
            const [haut, bas] = gagnant === 1 ? [x, y] : [y, x];
            const ecart = gagnant && bas > 0 ? Math.round((Math.abs(haut - bas) / bas) * 100) : null;
            return (
              <div key={nom} className={`tuile${gagnant === 1 ? ' tuile--bleu' : gagnant === 2 ? ' tuile--rouge' : ''}`}>
                <small>{nom}</small>
                <div className="tuile__duo">
                  <b className={gagnant === 1 ? 'est-gagnant texte-win' : ''}>{nombre(x)}</b>
                  <i>vs</i>
                  <b className={gagnant === 2 ? 'est-gagnant texte-loss' : ''}>{nombre(y)}</b>
                </div>
                <span className="tuile__ecart">{ecart === null ? 'Égalité' : `${moins ? '−' : '+'}${ecart} % pour ${gagnant === 1 ? 'les bleus' : 'les rouges'}`}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Record({ nom, valeur, unite, fmt, joueur, dragon, rang, icone, grand }: { nom: string; valeur: number; unite: string; fmt: (n: number) => string; joueur: GameRow; dragon: DataDragon; rang: number; icone: IconName; grand: boolean }) {
  const v = useCompte(valeur);
  return (
    <div className={`record record--${joueur.teamId === 100 ? 'bleu' : 'rouge'}${grand ? ' record--grand' : ''}`} style={{ '--retard': `${rang * 70}ms` } as React.CSSProperties} data-a>
      <span className="record__art"><Illustration dragon={dragon} championId={joueur.championId} position="50% 16%" /></span>
      <span className="record__medaille"><Icon name={icone} size={grand ? 26 : 20} /></span>
      <span className="record__texte">
        <small>{nom}</small>
        <b>{fmt(Math.round(v * 10) / 10)}<i>{unite}</i></b>
        <em className="record__qui"><ChampionIcon dragon={dragon} championId={joueur.championId} size={26} /><span className="truncate">{nomJoueur(joueur)}</span></em>
      </span>
    </div>
  );
}

function Records({ rows, dragon }: { rows: GameRow[]; dragon: DataDragon }) {
  const kda = (r: GameRow) => Math.round(((r.kills + r.assists) / Math.max(1, r.deaths)) * 10) / 10;
  const entier = (n: number) => nombre(Math.round(n));
  const defs: Array<[string, (r: GameRow) => number, (v: number) => string, string, IconName]> = [
    ['Le plus de kills', (r) => r.kills, entier, 'kills', 'sword'],
    ['Le plus de dégâts', (r) => r.damage, entier, '', 'bolt'],
    ['Le plus d’assistances', (r) => r.assists, entier, 'assist.', 'users'],
    ['Le meilleur KDA', kda, (v) => oneDecimal(v), '', 'trophy'],
    ['Le plus d’or', (r) => r.gold, entier, '', 'coin'],
    ['Le plus de CS', (r) => r.cs, entier, 'CS', 'chart'],
    ['La meilleure vision', (r) => r.vision, entier, '', 'eye'],
    ['Le plus de morts', (r) => r.deaths, entier, 'morts', 'skull'],
  ];
  return (
    <section className="records-zone" data-a>
      <h2 className="equipes__titre">Records de la partie</h2>
      <div className="records">
        {defs.map(([nom, f, fmt, unite, icone], i) => {
          const best = rows.reduce((m, r) => (f(r) > f(m) ? r : m), rows[0]!);
          return <Record key={nom} nom={nom} valeur={f(best)} unite={unite ? ` ${unite}` : ''} fmt={fmt} joueur={best} dragon={dragon} rang={i} icone={icone} grand={i === 0} />;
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

function LigneJoueur({ r, dragon, rang, score, moi, match, indice }: {
  r: GameRow; dragon: DataDragon; rang: LeagueEntryDto | null | undefined; score?: PlayerMatchScore; moi: boolean; match: MatchDto; indice: number;
}) {
  const brut = match.info.participants.find((p) => p.puuid === r.puuid);
  const styles = brut?.perks?.styles;
  const mins = Math.max(1, r.durationS / 60);
  const nom = dragon.championName(r.championId) ?? r.championName;
  const palier = score ? scoreTier(score.score) : 'average';
  const cadre = score?.badge === 'ACE' ? 'ace' : score?.badge === 'MVP' || (score?.score ?? 0) >= 90 ? 'or' : null;
  const ligne = (
    <div className={`ligne jr jr--${palier}${moi ? ' ligne--moi' : ''}`}>
      <span className="ligne__image"><Illustration dragon={dragon} championId={r.championId} position="50% 20%" /></span>
      <span className="jr__niveau">{r.champLevel ?? '–'}</span>
      <span className="jr__icones">
        <SpellIcon dragon={dragon} spellId={r.spell1} size={24} /><RuneIcon dragon={dragon} runeId={styles?.[0]?.selections[0]?.perk} size={24} />
        <SpellIcon dragon={dragon} spellId={r.spell2} size={24} /><RuneIcon dragon={dragon} runeId={styles?.[1]?.style} size={24} />
      </span>
      <span className="jr__nom"><strong className="truncate">{r.riotIdName ?? nom}<small>#{r.riotIdTag}</small></strong><span className="truncate">{nom}{r.position ? `, ${roleCourt(r.position)}` : ''}</span></span>
      <div className="jr__score"><ScoreAnneau score={score?.score} />{score?.badge && <span className={score.badge === 'MVP' ? 'badge-mvp' : 'badge-ace'}>{score.badge}</span>}</div>
      <div className="jr__rang">
        {rang === undefined ? <span className="faint">…</span> : rang ? (
          <><RankEmblem tier={rang.tier} size={34} /><span><b style={{ color: teinte(rang.tier) }}>{rankLabel(rang.tier, rang.rank)}</b><small>{rang.leaguePoints} LP</small></span></>
        ) : <span className="jr__sans">{L.unranked}</span>}
      </div>
      <div className="jr__stats">
        <div className="cel"><small>KDA</small><b>{r.kills} / <i>{r.deaths}</i> / {r.assists}</b><em>{formatKda(r.kills, r.deaths, r.assists)}{r.killParticipation === null ? '' : ` · ${pct(r.killParticipation)} %`}</em></div>
        <div className="cel"><small>Dégâts</small><b>{nombre(r.damage)}</b><em>{r.damageShare === null ? '–' : `${pct(r.damageShare)} %`}</em></div>
        <div className="cel"><small>CS</small><b>{r.cs}</b><em>{oneDecimal(r.cs / mins)} / min</em></div>
        <div className="cel"><small>Or</small><b>{nombre(r.gold)}</b><em>{nombre(Math.round(r.gold / mins))} / min</em></div>
        <div className="cel"><small>Vision</small><b>{r.vision}</b><em>{oneDecimal(r.vision / mins)} / min</em></div>
      </div>
      <div className="jr__objets">{r.items.slice(0, 6).map((id, i) => <ItemIcon key={i} dragon={dragon} itemId={id} size={26} />)}<ItemIcon dragon={dragon} itemId={r.items[6] ?? 0} size={26} /></div>
    </div>
  );
  if (!cadre) return <div className="cadre-neutre" data-a>{ligne}</div>;
  return (
    <div className={`or${cadre === 'ace' ? ' or--ace' : ''}`} data-a style={{ '--retard': `${-(indice * 1.7) % 5.5}s` } as React.CSSProperties}>
      {ligne}
      <span className="or__chaleur" aria-hidden />
      <span className="or__eclat" aria-hidden />
      <span className="or__poussiere" aria-hidden>{[1, 2, 3, 4, 5, 6].map((i) => <i key={i} />)}</span>
    </div>
  );
}

export function OngletEquipes({ rows, match, dragon, ranks, scores, moiPuuid }: {
  rows: GameRow[]; match: MatchDto; dragon: DataDragon; ranks: Map<string, LeagueEntryDto | null>; scores: Map<string, PlayerMatchScore>; moiPuuid: string | null;
}) {
  const a = useMemo(() => bilanEquipe(rows, match.info.teams, 100), [rows, match]);
  const b = useMemo(() => bilanEquipe(rows, match.info.teams, 200), [rows, match]);
  const dureeMin = Math.max(1, (rows[0]?.durationS ?? 60) / 60);
  return (
    <div className="equipes">
      <div className="equipes__cols">
      <Resume a={a} b={b} afficheObjectifs={aObjectifs(match)} />
      {[{ id: 100, t: a, nom: L.blueTeam, cls: 'bleue' }, { id: 200, t: b, nom: L.redTeam, cls: 'rouge' }].map(({ id, t, nom, cls }) => (
        <section key={id} className={`equipe equipe--${cls}`} aria-label={nom}>
          <header className="equipe__tete" data-a>
            <h2><span className={`equipe__nom equipe__nom--${cls}`}>{nom}</span> {t.win ? L.win : L.loss}</h2>
            <span>{L.teamTotals(t.kills, t.deaths, t.assists)}</span>
          </header>
          <div className="equipe__liste">
            {rows.filter((r) => r.teamId === id).map((r) => (
              <LigneJoueur key={r.puuid} r={r} dragon={dragon} rang={ranks.get(r.puuid)} score={scores.get(r.puuid)} moi={r.puuid === moiPuuid} match={match} indice={rows.filter((x) => x.teamId === id).indexOf(r)} />
            ))}
          </div>
          <Bannis liste={t.bans} dragon={dragon} />
        </section>
      ))}
      </div>
      <Comparatif rows={rows} a={a} b={b} dureeMin={dureeMin} />
      <Records rows={rows} dragon={dragon} />
      <p className="note-bas">{L.scoreNote}</p>
    </div>
  );
}
