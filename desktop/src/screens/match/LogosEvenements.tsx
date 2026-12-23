import type { DataDragon, GameRow } from '@xeneon/core';
import ancestral from '../../assets/objectifs/dragon-ancestral.webp';
import chimtech from '../../assets/objectifs/dragon-chimtech.webp';
import flammes from '../../assets/objectifs/dragon-flammes.webp';
import hextech from '../../assets/objectifs/dragon-hextech.webp';
import montagnes from '../../assets/objectifs/dragon-montagnes.webp';
import nuages from '../../assets/objectifs/dragon-nuages.webp';
import oceans from '../../assets/objectifs/dragon-oceans.webp';
import heraut from '../../assets/objectifs/heraut.webp';
import inhibiteur from '../../assets/objectifs/inhibiteur.webp';
import larves from '../../assets/objectifs/larves.webp';
import nashor from '../../assets/objectifs/nashor.webp';
import tourelle from '../../assets/objectifs/tourelle.webp';
import cadreSang from '../../assets/objectifs/cadre-premier-sang.webp';
import doubleB from '../../assets/objectifs/double-bleu.webp';
import doubleR from '../../assets/objectifs/double-rouge.webp';
import tripleB from '../../assets/objectifs/triple-bleu.webp';
import tripleR from '../../assets/objectifs/triple-rouge.webp';
import quadraB from '../../assets/objectifs/quadra-bleu.webp';
import quadraR from '../../assets/objectifs/quadra-rouge.webp';
import pentaB from '../../assets/objectifs/penta-bleu.webp';
import pentaR from '../../assets/objectifs/penta-rouge.webp';
import type { Marqueur, TypeEvt } from './evenements';
import { nomJoueur } from './donnees';

const DRAGONS: Record<string, string> = { FIRE_DRAGON: flammes, WATER_DRAGON: oceans, EARTH_DRAGON: montagnes, AIR_DRAGON: nuages, HEXTECH_DRAGON: hextech, CHEMTECH_DRAGON: chimtech, ELDER_DRAGON: ancestral };
const FIXES: Partial<Record<TypeEvt, string>> = { nashor, heraut, larves, tour: tourelle, inhibiteur };
const ORNEMENTS: Record<number, Record<number, string>> = { 100: { 2: doubleB, 3: tripleB, 4: quadraB, 5: pentaB }, 200: { 2: doubleR, 3: tripleR, 4: quadraR, 5: pentaR } };

export const camp = (e: number): string => (e === 200 ? 'dr-r' : 'dr-b');

/** Logo officiel d'un objectif, cerclé à la couleur de l'équipe ; une âme brille. */
export function LogoObjectif({ m, taille }: { m: Pick<Marqueur, 'type' | 'detail' | 'equipe' | 'titre'>; taille: number }) {
  // Élément inconnu (nouveau dragon) : portrait ancestral, plutôt qu'un rond vide.
  const src = m.type === 'dragon' || m.type === 'ame' ? (DRAGONS[m.detail ?? ''] ?? ancestral) : FIXES[m.type];
  const bat = m.type === 'tour' || m.type === 'inhibiteur';
  return (
    <span className={`rond ${camp(m.equipe)}${m.type === 'ame' ? ' rond--ame' : ''}${bat ? ' rond--bat' : ''}`} style={{ width: taille, height: taille }} title={m.titre}>
      {src && <img src={src} alt={m.titre} draggable={false} />}
    </span>
  );
}

function Portrait({ dragon, r }: { dragon: DataDragon; r: GameRow | undefined }) {
  const url = r ? dragon.imageUrls.champion(r.championId) : null;
  return url ? <img src={url} alt="" draggable={false} /> : null;
}

/** Portrait carré d'un joueur ; `mort` : grisé et barré. */
export function Tete({ dragon, r, taille, mort = false }: { dragon: DataDragon; r: GameRow | undefined; taille: number; mort?: boolean }) {
  const nom = `${nomJoueur(r)}, ${r ? (dragon.championName(r.championId) ?? r.championName) : '?'}`;
  return <span className={`tete ${camp(r?.teamId ?? 100)}${mort ? ' tete--mort' : ''}`} style={{ width: taille, height: taille }} title={nom} role="img" aria-label={nom}><Portrait dragon={dragon} r={r} /></span>;
}

/** Portrait rond avec l'ornement officiel double, triple, quadra ou penta. */
export function TeteMulti({ dragon, r, n, taille, ornement }: { dragon: DataDragon; r: GameRow | undefined; n: number; taille: number; ornement: number }) {
  const e = r?.teamId === 200 ? 200 : 100;
  return (
    <span className={`multi ${camp(e)}`}>
      <span className="multi__tete" style={{ width: taille, height: taille }}><Portrait dragon={dragon} r={r} /></span>
      <img className="multi__orne" src={ORNEMENTS[e]![Math.max(2, Math.min(5, n))]} alt="" style={{ width: ornement }} draggable={false} />
    </span>
  );
}

/** Premier sang : le tueur dans le cadre doré à gemme rouge. */
export function TetePremierSang({ dragon, r }: { dragon: DataDragon; r: GameRow | undefined }) {
  return <span className={`sang ${camp(r?.teamId ?? 100)}`}><span><Portrait dragon={dragon} r={r} /></span><img src={cadreSang} alt="" draggable={false} /></span>;
}
