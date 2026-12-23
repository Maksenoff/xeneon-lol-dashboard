import { useEffect, useMemo, useState } from 'react';
import type { AbilityInfo, CompactTimeline, DataDragon, GameRow } from '@xeneon/core';
import { ItemIcon } from '../../ui/GameIcons';
import { Illustration } from '../../ui/Illustration';
import { Tooltip } from '../../ui/Tooltip';
import { comparer, ecarter, priorites, trierAchats, type Achat, type Achats } from './achats';
import { nombre, nomJoueur, roleCourt } from './donnees';
import { mmss } from './evenements';
import { DROITE, GAUCHE, jalons, useLargeur } from './FilmPartie';
import { Tete, camp } from './LogosEvenements';
import { couleur } from './moments';

const TOUCHES = ['', 'A', 'Z', 'E', 'R'];
const ROLES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];
const duree = (ms: number): string => {
  const s = Math.round(Math.abs(ms) / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
};

/** Compétences des champions affichés : deux petits fichiers Data Dragon au plus, mis en cache (aucune requête Riot). */
function useCompetences(dragon: DataDragon, ids: number[]): Map<number, AbilityInfo[]> {
  const [m, setM] = useState<Map<number, AbilityInfo[]>>(new Map());
  const cle = ids.join('-');
  useEffect(() => {
    let vivant = true;
    for (const id of cle.split('-').map(Number)) void dragon.abilities(id).then((a) => { if (vivant) setM((x) => new Map(x).set(id, a)); });
    return () => { vivant = false; };
  }, [dragon, cle]);
  return m;
}

/** Icône d'une compétence ; la touche s'affiche si l'image manque. */
function Competence({ dragon, a, slot, taille }: { dragon: DataDragon; a: AbilityInfo | undefined; slot: number; taille: number }) {
  const url = a ? dragon.imageUrls.ability(a.key) : null;
  const style = { width: taille, height: taille };
  if (!a || !url) return <span className="competence competence--vide" style={style}>{TOUCHES[slot]}</span>;
  return (
    <Tooltip content={() => <div className="evt__bulle"><div className="tt__title">{TOUCHES[slot]} : {a.name}</div>{a.description && <p>{a.description.replace(/<[^>]+>/g, ' ')}</p>}</div>}>
      <img className="competence" src={url} alt={`${TOUCHES[slot]}, ${a.name}`} style={style} draggable={false} />
    </Tooltip>
  );
}

function BoutonDetail({ ouvert, onClick, ouvrir, fermer }: { ouvert: boolean; onClick: () => void; ouvrir: string; fermer: string }) {
  return (
    <button type="button" className="voir" aria-expanded={ouvert} onClick={onClick}>
      {ouvert ? fermer : ouvrir}
      <svg width="12" height="8" aria-hidden style={{ transform: ouvert ? 'rotate(180deg)' : undefined }}><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
    </button>
  );
}

function CarteJoueur({ r, skills, dragon, sorts, detail, onDetail }: { r: GameRow; skills: number[]; dragon: DataDragon; sorts: AbilityInfo[] | undefined; detail: boolean; onDetail: () => void }) {
  return (
    <section className={`fiche ${camp(r.teamId)}`}>
      <div className="fiche__tete">
        <span className="fiche__art"><Illustration dragon={dragon} championId={r.championId} position="50% 18%" /></span>
        <div className="fiche__nom"><strong>{nomJoueur(r)}{r.riotIdTag && <i>#{r.riotIdTag}</i>}</strong><span>{dragon.championName(r.championId) ?? r.championName}{roleCourt(r.position) && `, ${roleCourt(r.position)}`}</span></div>
        <dl><div><dt>KDA</dt><dd>{r.kills} / <i>{r.deaths}</i> / {r.assists}</dd></div><div><dt>CS</dt><dd>{r.cs}</dd></div><div><dt>Or</dt><dd>{nombre(r.gold)}</dd></div></dl>
      </div>
      <div className="fiche__corps">
        <div className="titre-bouton"><small>Compétences montées en priorité</small>{skills.length > 0 && <BoutonDetail ouvert={detail} onClick={onDetail} ouvrir="Voir le détail" fermer="Masquer le détail" />}</div>
        {skills.length > 0 ? (
          <div className="priorite">
            {priorites(skills).map((p, i) => (
              <div key={p.slot} className="priorite__un">
                {i > 0 && <svg width="10" height="16" aria-hidden><path d="M2 2l6 6-6 6" fill="none" stroke="#c8aa6e" strokeWidth="2" /></svg>}
                <Competence dragon={dragon} a={sorts?.[p.slot - 1]} slot={p.slot} taille={58} />
                <span><b>{TOUCHES[p.slot]}</b><small>{sorts?.[p.slot - 1]?.name}</small><small>{p.max ? `au max niv. ${p.max}` : 'pas au maximum'}</small></span>
              </div>
            ))}
          </div>
        ) : <p className="muted">Compétences indisponibles pour cette partie.</p>}
        {detail && skills.length > 0 && (
          <ol className="niveaux">{skills.slice(0, 18).map((s, i) => <li key={i} className={s === 4 ? 'niveaux__ulti' : ''}><Competence dragon={dragon} a={sorts?.[s - 1]} slot={s} taille={34} /><small>{i + 1}</small></li>)}</ol>
        )}
      </div>
    </section>
  );
}

/** Cadran central : qui a fini ses gros objets en premier. */
function Cadran({ a, b }: { a: number; b: number }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  const p = a / (a + b);
  return (
    <svg className="cadran" viewBox="0 0 160 160" role="img" aria-label={`Objets finis en premier : Bleu ${a}, Rouge ${b}`}>
      <circle cx="80" cy="80" r="73" fill="none" stroke="#e3c98a" strokeOpacity=".55" strokeWidth="6" strokeDasharray="1.1 5.57" />
      <circle cx="80" cy="80" r={R} fill="none" stroke="#ff8f97" strokeWidth="11" />
      <circle cx="80" cy="80" r={R} fill="none" stroke="#7fcdf5" strokeWidth="11" strokeDasharray={`${p * C} ${C}`} transform={`rotate(${-90 + 360 * (1 - p)} 80 80)`} />
      <circle cx="80" cy="80" r="43" fill="#06131f" stroke="#e3c98a" strokeOpacity=".4" />
      <text x="80" y="88" textAnchor="middle" fontSize="30" fontWeight="800" fill={a >= b ? '#bfe6ff' : '#ffc6ca'}>{Math.max(a, b)}<tspan fontSize="16" fill="#cdbe91">/{a + b}</tspan></text>
    </svg>
  );
}

function AxeAchats({ bleu, rouge, rb, rr, dragon, fin, composants }: { bleu: Achats; rouge: Achats; rb: GameRow; rr: GameRow; dragon: DataDragon; fin: number; composants: boolean }) {
  const [zone, W] = useLargeur<HTMLDivElement>();
  const x = (ms: number) => GAUCHE + (Math.min(ms / 60_000, fin) / fin) * (W - GAUCHE - DROITE);
  const y1 = composants ? 68 : 4;
  const yMilieu = y1 + 94;
  const y2 = yMilieu + 38;
  const yBas = y2 + 84;
  const bas = composants ? yBas + 58 : y2 + 82;
  const comp = comparer(bleu.gros, rouge.gros);
  const grosPx = (l: Achat[]) => ecarter(l.map((a) => x(a.t)), l.map(() => 56), GAUCHE - 26, W);

  const gros = (l: Achat[], y: number) => {
    const px = grosPx(l);
    return l.map((a, i) => <span key={`${a.itemId}-${a.t}`} className="objet" style={{ left: px[i], top: y }}><ItemIcon dragon={dragon} itemId={a.itemId} size={52} /><small>{mmss(a.t)}</small></span>);
  };
  const petits = (l: Achats['composants'], y: number) => {
    const larg = l.map((p) => Math.max(40, p.ids.length * 32 + 4));
    const px = ecarter(l.map((p) => x(p.t)), larg, GAUCHE - 20, W);
    return l.map((p, i) => <span key={p.t} className="objet objet--petit" style={{ left: px[i], top: y }}><span>{p.ids.map((id, k) => <ItemIcon key={k} dragon={dragon} itemId={id} size={30} />)}</span><small>{mmss(p.t)}</small></span>);
  };
  const depart = (l: Achat[], y: number) => <span className="objet__depart" style={{ left: GAUCHE, top: y + 10 }}>{l.filter((a) => (dragon.item(a.itemId)?.gold?.total ?? 0) > 0).slice(0, 3).map((a, i) => <ItemIcon key={i} dragon={dragon} itemId={a.itemId} size={32} />)}</span>;
  const etiquettes = comp.map((c) => `${couleur(c.ecart >= 0 ? 100 : 200)} ${duree(c.ecart)} avant`);
  const ecartsPx = ecarter(comp.map((c) => (x(c.bleu.t) + x(c.rouge.t)) / 2), etiquettes.map((t) => t.length * 8 + 14), GAUCHE, W);

  return (
    <div className="axe" ref={zone} style={{ height: bas + 26 }}>
      {jalons(fin).map((m) => <i key={m} className="axe__repere" style={{ left: x(m * 60_000), height: bas }} />)}
      <i className="axe__ligne" style={{ top: yMilieu, left: GAUCHE, right: DROITE }} />
      <span className="axe__tete" style={{ top: y1 + 2 }}><Tete dragon={dragon} r={rb} taille={48} /></span>
      <span className="axe__tete" style={{ top: y2 + 2 }}><Tete dragon={dragon} r={rr} taille={48} /></span>
      {composants && <><span className="axe__lib" style={{ top: 4 }}>Composants</span><span className="axe__lib" style={{ top: yBas + 6 }}>Composants</span></>}
      {composants && petits(bleu.composants, 0)}
      {depart(bleu.depart, y1)}{gros(bleu.gros, y1)}
      {comp.map((c, i) => <span key={i} className={`axe__ecart ${c.ecart >= 0 ? 'texte-win' : 'texte-loss'}`} style={{ left: ecartsPx[i], top: yMilieu - 12 }}>{etiquettes[i]}</span>)}
      {depart(rouge.depart, y2)}{gros(rouge.gros, y2)}
      {composants && petits(rouge.composants, yBas)}
      {[0, ...jalons(fin)].map((m) => <span key={m} className="axe__min" style={{ left: x(m * 60_000), top: bas + 4 }}>{m} min</span>)}
    </div>
  );
}

export function ObjetsCompetences({ compact, rows, dragon, depart }: { compact: CompactTimeline; rows: GameRow[]; dragon: DataDragon; /** puuid du joueur ouvert au départ. */ depart: string }) {
  const [joueur, setJoueur] = useState(() => Math.max(1, rows.findIndex((r) => r.puuid === depart) + 1));
  const [sorts, setSorts] = useState(false);
  const [composants, setComposants] = useState(false);
  // Les paires de lane viennent de la timeline ; sans lanes (ARAM…), même rang dans chaque équipe, sans nom de rôle.
  const paires = useMemo(() => {
    const d = compact.duels.map((l) => ({ nom: roleCourt(l.position) || '', bleu: l.blue, rouge: l.red }));
    return d.length === 5 ? d.map((p, i) => ({ ...p, nom: ROLES[i]! })) : [1, 2, 3, 4, 5].filter((i) => rows[i - 1] && rows[i + 4]).map((i) => ({ nom: `Paire ${i}`, bleu: i, rouge: i + 5 }));
  }, [compact.duels, rows]);
  const avecLanes = compact.duels.length === 5;
  const paire = paires.find((p) => p.bleu === joueur || p.rouge === joueur) ?? paires[0];
  const rb = paire && rows[paire.bleu - 1];
  const rr = paire && rows[paire.rouge - 1];
  const competences = useCompetences(dragon, [rb?.championId ?? 0, rr?.championId ?? 0]);
  if (!paire || !rb || !rr) return null;
  const achats = (pid: number) => trierAchats(compact.builds[String(pid)], (id) => dragon.item(id));
  const ab = achats(paire.bleu);
  const ar = achats(paire.rouge);
  const comp = comparer(ab.gros, ar.gros);
  const av = comp.filter((c) => c.ecart > 0).length;
  const nr = comp.filter((c) => c.ecart < 0).length;
  // Premier gros objet hors bottes : c'est lui qui donne le premier vrai pic de puissance.
  const premier = (a: Achats) => a.gros.find((g) => !dragon.item(g.itemId)?.from?.includes(1001));
  const ligne = (nom: string, a: Achat | undefined, b: Achat | undefined) => <div><dt>{nom}</dt><dd><b className="texte-win">{a ? mmss(a.t) : '–'}</b><b className="texte-loss">{b ? mmss(b.t) : '–'}</b></dd></div>;
  const vide = !ab.gros.length && !ar.gros.length && !ab.composants.length && !ar.composants.length;
  const fiche = (r: GameRow, pid: number) => <CarteJoueur r={r} skills={compact.builds[String(pid)]?.skills ?? []} dragon={dragon} sorts={competences.get(r.championId)} detail={sorts} onDetail={() => setSorts((v) => !v)} />;

  return (
    <section className="panneau" data-a>
      <h2>Objets et compétences</h2>
      <p>{avecLanes ? 'Choisis un joueur : il est comparé à son adversaire de lane.' : 'Pas de lanes dans cette partie : les joueurs sont comparés dans l’ordre des équipes.'}</p>
      <div className="vis" role="tablist" aria-label="Joueur">
        {paires.map((p) => (
          <div key={p.nom} className={`vis__une${p === paire ? ' vis__une--on' : ''}`}>
            <small>{p.nom}</small>
            {[p.bleu, p.rouge].map((pid, i) => (
              <span key={pid} className="vis__j">{i === 1 && <i>vs</i>}<button type="button" role="tab" aria-selected={pid === joueur} aria-label={nomJoueur(rows[pid - 1])} onClick={() => setJoueur(pid)}><Tete dragon={dragon} r={rows[pid - 1]} taille={48} /></button></span>
            ))}
          </div>
        ))}
      </div>
      <div className="face">
        {fiche(rb, paire.bleu)}
        <aside className="face__centre">
          <small>Objets finis en premier</small>
          {av + nr > 0 ? <><Cadran a={av} b={nr} /><div className="face__score"><span>{av}</span><i>vs</i><span>{nr}</span></div></> : <p className="muted">Pas assez de données</p>}
          <dl>{ligne('1er gros objet', premier(ab), premier(ar))}{ligne('Dernier gros objet', ab.gros.at(-1), ar.gros.at(-1))}</dl>
        </aside>
        {fiche(rr, paire.rouge)}
      </div>
      <div className="titre-bouton titre-bouton--achats"><h3>Achats, minute par minute</h3>{!vide && <BoutonDetail ouvert={composants} onClick={() => setComposants((v) => !v)} ouvrir="Voir les composants" fermer="Masquer les composants" />}</div>
      {vide ? <p className="muted">Achats indisponibles pour cette partie.</p> : <AxeAchats bleu={ab} rouge={ar} rb={rb} rr={rr} dragon={dragon} fin={Math.max(1, compact.durationMs / 60_000)} composants={composants} />}
    </section>
  );
}
