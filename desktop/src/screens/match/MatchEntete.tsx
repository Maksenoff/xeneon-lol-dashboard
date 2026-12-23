import { Link } from 'wouter';
import { MATCH_SCORE_FORMULA, queueLabel, type CompactTimeline, type DataDragon, type GameRow, type MatchDto, type PlayerMatchScore } from '@xeneon/core';
import { formatDuration, formatKda } from '../../format';
import { partieLabels as L } from '../../i18n/fr';
import { Illustration } from '../../ui/Illustration';
import { Icon } from '../../ui/Icon';
import { badgesEntete, nomJoueur } from './donnees';

export function MatchEntete({ match, vue, score, dragon, compact, retour }: {
  match: MatchDto; vue: GameRow; score?: PlayerMatchScore; dragon: DataDragon; compact: CompactTimeline | null; retour: string;
}) {
  const info = match.info;
  const patch = info.gameVersion?.split('.').slice(0, 2).join('.');
  const date = new Date(info.gameStartTimestamp);
  const quand = date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  const icone = dragon.imageUrls.champion(vue.championId);
  const badges = badgesEntete(vue, compact);
  return (
    <>
      <div className="bandeau" aria-hidden>
        <div className="bandeau__image"><Illustration dragon={dragon} championId={vue.championId} position="50% 22%" /></div>
      </div>
      <section className="partie__tete" aria-label="Résumé">
        <Link className="partie__retour" to={retour}><Icon name="back" size={15} />{L.backToProfile(nomJoueur(vue))}</Link>
        <div className="partie__corps">
          <div className="partie__champ avatar-or">
            {icone && <img src={icone} alt="" width={116} height={116} draggable={false} />}
            <span className="avatar-or__niveau">{vue.champLevel ?? '–'}</span>
          </div>
          <div className="partie__texte">
            <h1 className={`partie__resultat partie__resultat--${vue.win ? 'win' : 'loss'}`}>{vue.win ? L.win : L.loss}</h1>
            <p className="partie__sous">{queueLabel(info.queueId)}, {L.inGame(formatDuration(info.gameDuration))}. {quand}{patch ? `, ${L.patch(patch)}` : ''}</p>
            {badges.length > 0 && <div className="partie__badges">{badges.map((b) => <span key={b} className="puce-or">{b}</span>)}</div>}
          </div>
          <div className="partie__droite">
            <div className="partie__kda"><b>{vue.kills} / <i>{vue.deaths}</i> / {vue.assists}</b><small>{formatKda(vue.kills, vue.deaths, vue.assists)} KDA</small></div>
            {score && (
              <div className="partie__score" title={MATCH_SCORE_FORMULA}>
                {score.badge && <span className={score.badge === 'MVP' ? 'badge-mvp' : 'badge-ace'}>{score.badge}</span>}
                <strong>{Math.round(score.score)}</strong>
                <small>{L.scoreVs10}</small>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
