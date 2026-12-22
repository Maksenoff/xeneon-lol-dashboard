import { BADGE_LABELS, badgesFor, queueLabel, scoreTier, type DataDragon, type GameRow } from '@xeneon/core';
import { Link } from 'wouter';
import { formatDuration, formatKda, oneDecimal, pct, timeAgo } from '../format';
import { labels } from '../i18n/fr';
import { ChampionIcon, ItemIcon, RuneIcon, SpellIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { RoleIcon } from '../ui/RoleIcon';
import { ScoreBadge } from '../ui/ScoreBadge';
import { Tooltip } from '../ui/Tooltip';

const kfmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')} k` : String(n));

/**
 * Ligne de partie. Colonnes : résultat · champion (sorts, runes) · KDA · statistiques · objets · rôle et score.
 * Une partie à 90+ (« légendaire ») a tout son encart en couleur prismatique.
 */
export function MatchRow({ row, dragon, now, score, href, scoreHint }: { row: GameRow; dragon: DataDragon; now: number; score?: number; href?: string; scoreHint?: string }) {
  const outcome = row.remake ? 'remake' : row.win ? 'win' : 'loss';
  const tier = score !== undefined ? scoreTier(score) : null;
  const mins = Math.max(1, row.durationS / 60);
  const badges = badgesFor(row);
  const body = (
    <div className={`mrow glass-lite mrow--${outcome}${tier === 'legend' ? ' mrow--legend' : ''}`}>
      <div className="mrow__result">
        <div className={`mrow__outcome mrow__outcome--${outcome}`}>{row.remake ? labels.overview.remake : row.win ? labels.overview.win : labels.overview.loss}</div>
        <div className="mrow__queue truncate">{queueLabel(row.queueId)}</div>
        <div className="mrow__time truncate"><Icon name="clock" size={12} />{formatDuration(row.durationS)} · {timeAgo(row.gameEnd, now)}</div>
      </div>

      <div className="mrow__champ">
        <ChampionIcon dragon={dragon} championId={row.championId} name={row.championName} size={56} level={row.champLevel} />
        <div className="mrow__pair">
          <SpellIcon dragon={dragon} spellId={row.spell1} size={24} />
          <SpellIcon dragon={dragon} spellId={row.spell2} size={24} />
        </div>
        <div className="mrow__pair">
          <RuneIcon dragon={dragon} runeId={row.keystone} size={24} />
          <RuneIcon dragon={dragon} runeId={row.runeStyle} size={24} />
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
              <div className="tt__row"><span className="tt__k">Or gagné</span><span>{row.gold.toLocaleString('fr-FR')}</span></div>
            </div>
          </>
        )}
      >
        <div className="mrow__kda">
          <div className="mrow__kdanums"><b>{row.kills}</b><i>/</i><b className="mrow__deaths">{row.deaths}</b><i>/</i><b>{row.assists}</b></div>
          <div className="mrow__ratio">{formatKda(row.kills, row.deaths, row.assists)} <span>KDA</span></div>
        </div>
      </Tooltip>

      <dl className="mrow__stats">
        <div><dt>CS</dt><dd>{row.cs}<span> · {oneDecimal(row.cs / mins)}/min</span></dd></div>
        <div><dt>Dégâts</dt><dd>{kfmt(row.damage)}{row.damageShare !== null && <span> · {pct(row.damageShare)} %</span>}</dd></div>
        <div><dt>Part.</dt><dd>{row.killParticipation === null ? '–' : `${pct(row.killParticipation)} %`}<span> · vision {row.vision}</span></dd></div>
      </dl>

      <div className="mrow__items">
        {row.items.slice(0, 6).map((id, i) => <ItemIcon key={i} dragon={dragon} itemId={id} size={30} />)}
        <ItemIcon dragon={dragon} itemId={row.items[6] ?? 0} size={30} />
      </div>

      <div className="mrow__end">
        <RoleIcon role={row.position} size={22} />
        {score !== undefined && <ScoreBadge score={score} hint={scoreHint} />}
        {badges.length > 0 && (
          <div className="mrow__badges">
            {badges.slice(0, 2).map((b) => <span key={b} className="chip chip--gold">{BADGE_LABELS[b]}</span>)}
          </div>
        )}
      </div>
      {tier === 'legend' && <span className="mrow__ribbon"><Icon name="sparkle" size={11} />Légendaire</span>}
    </div>
  );
  return href ? <Link className="mrow__link interactive" to={href}>{body}</Link> : body;
}
