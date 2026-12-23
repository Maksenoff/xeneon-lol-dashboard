import { useMemo } from 'react';
import { laneDuels, type CompactTimeline, type DataDragon, type GameRow } from '@xeneon/core';
import { oneDecimal, pct } from '../../format';
import { labels, matchLabels as ML, partieLabels as L } from '../../i18n/fr';
import { Illustration } from '../../ui/Illustration';
import { nombre, nomJoueur } from './donnees';

function valeur(id: string, v: number | null): string {
  if (v === null) return '–';
  if (id === 'kp') return `${pct(v)} %`;
  if (id === 'gold') return nombre(Math.round(v / 100) * 100);
  if (id === 'damage') return String(Math.round(v));
  return oneDecimal(v);
}

function Ecart({ min, or, cs, bleu, rouge }: { min: number; or: number | null; cs: number | null; bleu: GameRow; rouge: GameRow }) {
  if (or === null || cs === null) return null;
  const avantBleu = or >= 0;
  const meneur = avantBleu ? bleu : rouge;
  const csMeneur = avantBleu ? cs : -cs;
  return (
    <span className="duel2__ecart">{L.atMin(min)} <b className={avantBleu ? 'texte-win' : 'texte-loss'}>{nomJoueur(meneur)}</b> +{nombre(Math.abs(Math.round(or / 50) * 50))} {L.gold}, {csMeneur >= 0 ? '+' : '−'}{Math.abs(csMeneur)} {L.cs}</span>
  );
}

export function OngletDuels({ rows, dragon, compact }: { rows: GameRow[]; dragon: DataDragon; compact: CompactTimeline | null }) {
  const duels = useMemo(() => laneDuels(rows), [rows]);
  if (duels.length === 0) return <p className="muted">{ML.timelineUnavailable}</p>;
  return (
    <div className="duels2">
      {duels.map((d) => {
        const t = compact?.duels.find((x) => x.position === d.position);
        return (
          <article key={d.position} className="duel2" data-a>
            <div className="duel2__art duel2__art--g"><Illustration dragon={dragon} championId={d.a.championId} position="40% 25%" /></div>
            <div className="duel2__art duel2__art--d"><Illustration dragon={dragon} championId={d.b.championId} position="60% 25%" inverse /></div>
            <header className="duel2__role">{labels.roles[d.position]}</header>
            <div className="duel2__stats">
              {d.stats.map((s) => {
                const max = Math.max(s.a ?? 0, s.b ?? 0, 1e-9);
                const tete = s.a !== null && s.b !== null && s.a !== s.b ? (s.a > s.b ? 'a' : 'b') : null;
                return (
                  <div key={s.id} className="duel2__ligne">
                    <span className={`duel2__v duel2__v--a${tete === 'a' ? ' duel2__v--tete' : ''}`}>{valeur(s.id, s.a)}</span>
                    <span className="duel2__piste duel2__piste--a"><span className={tete === 'b' ? 'est-faible' : ''} style={{ width: `${((s.a ?? 0) / max) * 100}%` }} /></span>
                    <span className="duel2__nom">{ML.duelStats[s.id]}</span>
                    <span className="duel2__piste duel2__piste--b"><span className={tete === 'a' ? 'est-faible' : ''} style={{ width: `${((s.b ?? 0) / max) * 100}%` }} /></span>
                    <span className={`duel2__v duel2__v--b${tete === 'b' ? ' duel2__v--tete' : ''}`}>{valeur(s.id, s.b)}</span>
                  </div>
                );
              })}
            </div>
            <div className="duel2__joueur duel2__joueur--g"><strong>{nomJoueur(d.a)}</strong><span>{dragon.championName(d.a.championId) ?? d.a.championName}</span><b>{d.a.kills}/{d.a.deaths}/{d.a.assists}</b></div>
            <div className="duel2__joueur duel2__joueur--d"><strong>{nomJoueur(d.b)}</strong><span>{dragon.championName(d.b.championId) ?? d.b.championName}</span><b>{d.b.kills}/{d.b.deaths}/{d.b.assists}</b></div>
            {t && (
              <div className="duel2__ecarts">
                <Ecart min={10} or={t.goldDiff10} cs={t.csDiff10} bleu={d.a} rouge={d.b} />
                <Ecart min={15} or={t.goldDiff15} cs={t.csDiff15} bleu={d.a} rouge={d.b} />
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
