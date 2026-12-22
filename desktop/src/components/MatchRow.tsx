import { BADGE_LABELS, badgesFor, queueLabel, type DataDragon, type GameRow } from '@xeneon/core';
import { Link } from 'wouter';
import { formatDuration, formatKda, oneDecimal, pct, timeAgo } from '../format';
import { labels } from '../i18n/fr';
import { ChampionIcon, ItemIcon, RuneIcon, SpellIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { RoleIcon } from '../ui/RoleIcon';
import { Tooltip } from '../ui/Tooltip';

export const scoreTone = (s: number): 'gold' | 'win' | 'mid' | 'loss' => (s >= 75 ? 'gold' : s >= 60 ? 'win' : s >= 40 ? 'mid' : 'loss');

/** Ligne de partie : résultat, champion (+ sorts, runes), KDA, statistiques, objets, score. Survol : détails de chaque élément. */
export function MatchRow({ row, dragon, now, score, href, scoreHint }: { row: GameRow; dragon: DataDragon; now: number; score?: number; href?: string; scoreHint?: string }) {
  const outcome = row.remake ? 'remake' : row.win ? 'win' : 'loss';
  const mins = Math.max(1, row.durationS / 60);
  const items = row.items.slice(0, 6);
  const badges = badgesFor(row);
  const body = (
    <div className={`mrow glass-lite mrow--${outcome}`}>
      <div className="mrow__result">
        <div className={`mrow__outcome mrow__outcome--${outcome}`}>{row.remake ? labels.overview.remake : row.win ? labels.overview.win : labels.overview.loss}</div>
        <div className="xs muted truncate">{queueLabel(row.queueId)}</div>
        <div className="xs faint truncate"><Icon name="clock" size={11} /> {formatDuration(row.durationS)} · {timeAgo(row.gameEnd, now)}</div>
      </div>

      <div className="mrow__champ">
        <ChampionIcon dragon={dragon} championId={row.championId} name={row.championName} size={50} level={row.champLevel} />
        <div className="mrow__pair">
          <SpellIcon dragon={dragon} spellId={row.spell1} size={22} />
          <SpellIcon dragon={dragon} spellId={row.spell2} size={22} />
        </div>
        <div className="mrow__pair">
          <RuneIcon dragon={dragon} runeId={row.keystone} size={22} />
          <RuneIcon dragon={dragon} runeId={row.runeStyle} size={22} />
        </div>
      </div>

      <Tooltip
        content={() => (
          <>
            <div className="tt__title">{row.kills} / {row.deaths} / {row.assists}</div>
            <div className="tt__rows">
              <div className="tt__row"><span className="tt__k">KDA</span><span>{formatKda(row.kills, row.deaths, row.assists)}</span></div>
              {row.killParticipation !== null && <div className="tt__row"><span className="tt__k">Participation aux kills</span><span>{pct(row.killParticipation)} %</span></div>}
              {row.damageShare !== null && <div className="tt__row"><span className="tt__k">Part des dégâts de l’équipe</span><span>{pct(row.damageShare)} %</span></div>}
              <div className="tt__row"><span className="tt__k">Dégâts aux champions</span><span>{row.damage.toLocaleString('fr-FR')}</span></div>
              <div className="tt__row"><span className="tt__k">Or gagné</span><span>{row.gold.toLocaleString('fr-FR')}</span></div>
            </div>
          </>
        )}
      >
        <div className="mrow__kda">
          <div className="mrow__kdanums"><b>{row.kills}</b><i>/</i><b className="mrow__deaths">{row.deaths}</b><i>/</i><b>{row.assists}</b></div>
          <div className="xs muted">{formatKda(row.kills, row.deaths, row.assists)} KDA</div>
        </div>
      </Tooltip>

      <div className="mrow__stats xs">
        <span><Icon name="target" size={12} /> {row.cs} CS <span className="faint">({oneDecimal(row.cs / mins)}/min)</span></span>
        <span><Icon name="swords" size={12} /> {row.killParticipation === null ? '–' : `${pct(row.killParticipation)} %`} KP</span>
        <span><Icon name="eye" size={12} /> {row.vision} <span className="faint">vision</span></span>
      </div>

      <div className="mrow__items">
        {items.map((id, i) => <ItemIcon key={i} dragon={dragon} itemId={id} size={28} />)}
        <ItemIcon dragon={dragon} itemId={row.items[6] ?? 0} size={28} />
      </div>

      <div className="mrow__end">
        <RoleIcon role={row.position} size={20} />
        {score !== undefined && (
          <Tooltip content={scoreHint ?? 'Score de performance comparé à tes propres moyennes'} focusable={false}>
            <span className={`score score--${scoreTone(score)}`}>{Math.round(score)}</span>
          </Tooltip>
        )}
        {badges.length > 0 && (
          <div className="mrow__badges">
            {badges.map((b) => <span key={b} className="chip chip--gold">{BADGE_LABELS[b]}</span>)}
          </div>
        )}
      </div>
    </div>
  );
  return href ? <Link className="mrow__link interactive" to={href}>{body}</Link> : body;
}
