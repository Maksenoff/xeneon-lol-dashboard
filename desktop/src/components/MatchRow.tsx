import { useState } from 'react';
import { useLocation } from 'wouter';
import { BADGE_LABELS, badgesFor, queueLabel, scoreTier, type DataDragon, type GameRow } from '@xeneon/core';
import { oneDecimal, pct } from '../format';
import { labels, profilLabels as P } from '../i18n/fr';
import { ItemIcon, RuneIcon, SpellIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { Illustration } from '../ui/Illustration';
import { ScoreBloc } from '../ui/ScoreBadge';

/** Moyennes du joueur, pour comparer une partie à son niveau habituel. */
export interface Moyennes {
  kda: number | null;
  csPerMin: number | null;
  damagePerMin: number | null;
  visionPerMin: number | null;
  killParticipation: number | null;
}

const FILES: Record<number, string> = { 420: 'Solo/Duo', 440: 'Flex', 450: 'ARAM', 400: 'Normale', 430: 'Normale', 480: 'Swiftplay', 490: 'Partie rapide', 700: 'Clash', 1700: 'Arena', 2400: 'ARAM Mayhem' };
export const fileCourte = (queueId: number): string => FILES[queueId] ?? queueLabel(queueId).replace(/^Classée /, '');
const roleBas = (role: string | null): string => (role ? (role === 'BOTTOM' ? 'ADC' : (labels.roles[role] ?? role).toLowerCase()) : '');
const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const virgule = (n: number, d = 1) => n.toFixed(d).replace('.', ',');

function Ecart({ valeur, moyenne, decimales = 1, suffixe = '' }: { valeur: number | null; moyenne: number | null; decimales?: number; suffixe?: string }) {
  if (valeur === null || moyenne === null) return <span className="faint">–</span>;
  const d = valeur - moyenne;
  if (Math.abs(d) < 0.5 * 10 ** -decimales) return <span className="faint">=</span>;
  return <span className={d > 0 ? 'ecart ecart--haut' : 'ecart ecart--bas'}>{d > 0 ? '▲' : '▼'} {virgule(Math.abs(d), decimales)}{suffixe}</span>;
}

/**
 * Ligne de partie illustrée (champion joué en début de ligne). Un clic la déplie : cette partie face à tes
 * moyennes, et l'accès au détail. Une partie à 90 et plus reçoit le cadre en métal doré.
 */
export function MatchRow({ row, dragon, now, score, href, moyennes, retard = 0 }: {
  row: GameRow; dragon: DataDragon; now?: number; score?: number; href?: string; scoreHint?: string; moyennes?: Moyennes; retard?: number;
}) {
  const [, navigate] = useLocation();
  const [ouvert, setOuvert] = useState(false);
  const issue = row.remake ? 'remake' : row.win ? 'win' : 'loss';
  const legende = score !== undefined && !row.remake && scoreTier(score) === 'legend';
  const mins = Math.max(1, row.durationS / 60);
  const badge = badgesFor(row)[0];
  const nom = dragon.championName(row.championId) ?? row.championName;
  const tete = (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOuvert((o) => !o));
  void now;

  const detail = [
    { k: 'KDA', v: (row.kills + row.assists) / Math.max(1, row.deaths), m: moyennes?.kda ?? null, d: 1, f: virgule },
    { k: 'CS/min', v: row.cs / mins, m: moyennes?.csPerMin ?? null, d: 1, f: virgule },
    { k: 'Dégâts/min', v: row.damage / mins, m: moyennes?.damagePerMin ?? null, d: 0, f: (n: number) => String(Math.round(n)) },
    { k: 'Vision/min', v: row.vision / mins, m: moyennes?.visionPerMin ?? null, d: 1, f: virgule },
    { k: 'Participation', v: row.killParticipation === null ? null : row.killParticipation * 100, m: moyennes?.killParticipation == null ? null : moyennes.killParticipation * 100, d: 0, f: (n: number) => `${Math.round(n)} %` },
  ];

  const ligne = (
    <div className={`ligne ligne--${issue}${ouvert ? ' ligne--ouverte' : ''}`}>
      <div className="ligne__tete" role="button" tabIndex={0} aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)} onKeyDown={tete}>
        <span className={`ligne__image ligne__image--${issue}`}><Illustration dragon={dragon} championId={row.championId} position="50% 20%" /></span>
        <span className="ligne__champion"><strong>{nom}</strong> <span>niv. {row.champLevel ?? '–'}</span></span>

        <span className="ligne__resultat">
          <strong className={`ligne__issue ligne__issue--${issue}`}>{row.remake ? labels.overview.remake : row.win ? labels.overview.win : labels.overview.loss}</strong>
          <span>{fileCourte(row.queueId)}{row.position ? `, ${roleBas(row.position)}` : ''}</span>
          <span className="faint">{heure(row.gameEnd)}, {Math.round(mins)} min</span>
        </span>

        <span className="ligne__kda">
          <span className="ligne__kdanums"><b>{row.kills}</b> / <b className="ligne__morts">{row.deaths}</b> / <b>{row.assists}</b></span>
          <span className="ligne__ratio">{virgule((row.kills + row.assists) / Math.max(1, row.deaths))} KDA</span>
          {badge && <span className="ligne__badge">{BADGE_LABELS[badge]}</span>}
        </span>

        <span className="ligne__stats">
          <span><b>{virgule(row.cs / mins)}</b> CS/min</span>
          <span><b>{virgule(row.damage / 1000)} k</b> dégâts</span>
          <span><b>{row.killParticipation === null ? '–' : `${pct(row.killParticipation)} %`}</b> des kills</span>
        </span>

        <span className="ligne__equipement">
          <span className="ligne__duo">
            <SpellIcon dragon={dragon} spellId={row.spell1} size={26} />
            <RuneIcon dragon={dragon} runeId={row.keystone} size={26} />
            <SpellIcon dragon={dragon} spellId={row.spell2} size={26} />
            <RuneIcon dragon={dragon} runeId={row.runeStyle} size={26} />
          </span>
          <span className="ligne__objets">
            {row.items.slice(0, 6).map((id, i) => <ItemIcon key={i} dragon={dragon} itemId={id} size={28} />)}
          </span>
          <ItemIcon dragon={dragon} itemId={row.items[6] ?? 0} size={28} />
        </span>

        <span className="ligne__score"><ScoreBloc score={row.remake ? null : (score ?? null)} vide={row.remake ? P.notCounted : '–'} /></span>
        <Icon name="chevron" size={16} className="ligne__fleche" />
      </div>

      <div className="deplie" data-ouvert={ouvert}>
        <div className="deplie__contenu">
          <div className="deplie__grille">
            {detail.map((d) => (
              <div key={d.k} className="deplie__case">
                <span className="deplie__k">{d.k}</span>
                <strong>{d.v === null ? '–' : d.f(d.v)}</strong>
                <span className="deplie__moy">{P.yourAvg} {d.m === null ? '–' : d.f(d.m)}</span>
                <Ecart valeur={d.v} moyenne={d.m} decimales={d.d} suffixe={d.k === 'Participation' ? ' pts' : ''} />
              </div>
            ))}
            <div className="deplie__case">
              <span className="deplie__k">Or gagné</span>
              <strong>{row.gold.toLocaleString('fr-FR')}</strong>
              <span className="deplie__moy">{virgule(row.gold / mins, 0)} par minute</span>
            </div>
            <div className="deplie__case">
              <span className="deplie__k">Part des dégâts</span>
              <strong>{row.damageShare === null ? '–' : `${pct(row.damageShare)} %`}</strong>
              <span className="deplie__moy">de l’équipe</span>
            </div>
          </div>
          {href && <button type="button" className="btn-or" onClick={() => navigate(href)}>{P.details}<Icon name="chevron" size={16} /></button>}
        </div>
      </div>
    </div>
  );

  if (!legende) return ligne;
  return (
    <div className="or" style={{ '--retard': `${-(retard * 1.7) % 5.5}s` } as React.CSSProperties}>
      {ligne}
      <span className="or__chaleur" aria-hidden />
      <span className="or__eclat" aria-hidden />
      <span className="or__poussiere" aria-hidden>{[1, 2, 3, 4, 5, 6].map((i) => <i key={i} />)}</span>
    </div>
  );
}

export { oneDecimal };
