import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'wouter';
import { PLATFORMS, formatRiotId, isPlatform, parseRiotId, rankLabel, rankProgress, type Platform, type RankSnapshotRow } from '@xeneon/core';
import { accueilLabels as A, labels, t } from '../i18n/fr';
import { timeAgo } from '../format';
import { addFavorite, listFavorites, listRecents, listSnapshots, loadPlayerRows, removeFavorite, type PlayerRef } from '../platform/db';
import { useSettings } from '../store/settings';
import { CarteFaille, type Eclairage } from '../ui/CarteFaille';
import { tauriStorage } from '../platform/tauriStorage';
import { useDragon } from '../useDragon';
import { Icon } from '../ui/Icon';
import { RankEmblem } from '../ui/RankEmblem';
import { CODE_REGION, degrade, laneDepuisParties, riotIdComplet, suggestions, tagFantome, teinte, valide, type Lane } from './accueilLogique';

export function profilePath(platform: string, riotId: string): string {
  return `/summoner/${platform}/${encodeURIComponent(riotId)}`;
}

/** Un joueur de l'accueil, avec ce que le stockage local sait de lui (jamais de requête réseau). */
interface Joueur extends PlayerRef {
  rang: RankSnapshotRow | null;
  lane: Lane | null;
}

/** Icône de profil déjà connue : celle enregistrée, sinon celle du cache local de l'API (aucune requête). */
async function iconeConnue(p: PlayerRef): Promise<number | null> {
  if (p.iconId != null) return p.iconId;
  try {
    const url = `https://${p.platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(p.puuid)}`;
    const entree = await tauriStorage.cacheGetAny(url);
    const id = entree?.body ? (JSON.parse(entree.body) as { profileIconId?: number }).profileIconId : undefined;
    return typeof id === 'number' ? id : null;
  } catch {
    return null;
  }
}

async function enrichit(p: PlayerRef): Promise<Joueur> {
  const [releves, parties] = await Promise.all([listSnapshots(p.puuid).catch(() => []), loadPlayerRows(p.puuid, 60).catch(() => [])]);
  const solo = releves.filter((s) => s.queueType === 'RANKED_SOLO_5x5').at(-1);
  return { ...p, iconId: await iconeConnue(p), rang: solo ?? releves.filter((s) => s.queueType === 'RANKED_FLEX_SR').at(-1) ?? null, lane: laneDepuisParties(parties) };
}

/** Icône de profil du compte ; initiale sur dégradé tant qu'elle est inconnue ou si l'image ne charge pas. */
function Avatar({ nom, taille, anneau, icone }: { nom: string; taille: number; anneau?: string; icone?: string | null }) {
  const [ratee, setRatee] = useState(false);
  useEffect(() => setRatee(false), [icone]);
  const ombre = anneau ? `0 0 0 2px var(--bg-1), 0 0 0 4px ${anneau}` : undefined;
  if (icone && !ratee) {
    return <img className="avatar avatar--icone" src={icone} alt="" width={taille} height={taille} draggable={false} style={{ width: taille, height: taille, boxShadow: ombre }} onError={() => setRatee(true)} />;
  }
  return (
    <span className="avatar" style={{ width: taille, height: taille, background: degrade(nom), boxShadow: ombre, fontSize: taille * 0.46 }} aria-hidden>
      {nom.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Etoile({ pleine, label, onClick, className }: { pleine: boolean; label: string; onClick: () => void; className: string }) {
  return (
    <button type="button" className={`accueil-etoile ${className}`} aria-label={label} aria-pressed={pleine} onClick={onClick}>
      <Icon name="star" size={18} filled={pleine} />
    </button>
  );
}

export function Search() {
  const [, navigate] = useLocation();
  const settings = useSettings((s) => s.settings);
  const plateformeDefaut = isPlatform(settings.my_platform) ? settings.my_platform : 'euw1';
  const [q, setQ] = useState('');
  const [platform, setPlatform] = useState<Platform>(plateformeDefaut);
  const [regionOuverte, setRegionOuverte] = useState(false);
  const [focus, setFocus] = useState(false);
  const [sel, setSel] = useState(0);
  const [erreur, setErreur] = useState('');
  const [secousse, setSecousse] = useState(0);
  const [favoris, setFavoris] = useState<Joueur[]>([]);
  const [recents, setRecents] = useState<Joueur[]>([]);
  const [moi, setMoi] = useState<Joueur | null>(null);
  const [eclairage, setEclairage] = useState<Eclairage | null>(null);
  const maintenant = useRef(Date.now());
  const { dragon } = useDragon();
  const icone = (id: number | null | undefined) => (id == null ? null : dragon.imageUrls.profileIcon(id));

  useEffect(() => setPlatform(plateformeDefaut), [plateformeDefaut]);

  const charge = useCallback(async () => {
    const [f, r] = await Promise.all([listFavorites(), listRecents()]);
    const tous = [...new Map([...f, ...r].map((p) => [p.puuid, p])).values()];
    const enrichis = new Map((await Promise.all(tous.map(enrichit))).map((j) => [j.puuid, j]));
    const me = parseRiotId(settings.my_riot_id);
    const trouve = me.ok
      ? [...enrichis.values()].find((j) => j.gameName.toLowerCase() === me.value.gameName.toLowerCase() && j.tagLine.toLowerCase() === me.value.tagLine.toLowerCase() && j.platform === settings.my_platform)
      : undefined;
    const idsFavoris = new Set(f.map((p) => p.puuid));
    setFavoris(f.map((p) => enrichis.get(p.puuid)!).filter((j) => j.puuid !== trouve?.puuid));
    setRecents(r.filter((p) => !idsFavoris.has(p.puuid) && p.puuid !== trouve?.puuid).map((p) => enrichis.get(p.puuid)!));
    setMoi(trouve ?? null);
  }, [settings.my_riot_id, settings.my_platform]);
  useEffect(() => void charge(), [charge]);

  const candidats = useMemo(() => suggestions(q, favoris, recents), [q, favoris, recents]);
  const complet = riotIdComplet(q, platform);
  const listeOuverte = focus && q.trim().length > 0 && !regionOuverte;
  const selection = Math.min(sel, candidats.length);

  function ouvre(p: PlayerRef) {
    navigate(profilePath(p.platform, formatRiotId({ gameName: p.gameName, tagLine: p.tagLine })));
  }
  function direct() {
    const r = valide(q, platform);
    if (!r.ok) {
      setErreur(t.search.errors[r.error]);
      setSecousse((n) => n + 1);
      setFocus(false);
      return;
    }
    setErreur('');
    navigate(profilePath(platform, formatRiotId(r.value)));
  }
  function envoie(e: React.FormEvent) {
    e.preventDefault();
    const choisi = candidats[selection];
    if (focus && choisi) ouvre(choisi);
    else direct();
  }
  function touches(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = candidats.length + 1;
      setSel((selection + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Escape') {
      setFocus(false);
      setRegionOuverte(false);
    }
  }
  const eclaire = (j: Joueur) => () => setEclairage(j.lane === null ? null : { role: j.lane, couleur: teinte(j.rang?.tier) });
  const eteint = () => setEclairage(null);

  async function bascule(j: Joueur, estFavori: boolean) {
    if (estFavori) await removeFavorite(j.puuid);
    else await addFavorite({ puuid: j.puuid, gameName: j.gameName, tagLine: j.tagLine, platform: j.platform, iconId: j.iconId });
    await charge();
  }

  const rangDe = (j: Joueur) => (j.rang ? { texte: rankLabel(j.rang.tier, j.rang.division), lp: `${j.rang.lp} LP`, teinte: teinte(j.rang.tier) } : null);
  const progression = moi?.rang ? rankProgress(moi.rang.tier, moi.rang.division, moi.rang.lp) : null;
  const parties = moi?.rang ? moi.rang.wins + moi.rang.losses : 0;
  const me = parseRiotId(settings.my_riot_id);

  return (
    <div className="accueil">
      {createPortal(<div className="carte-fond"><CarteFaille eclairage={eclairage} /></div>, document.body)}

      <section className="accueil__haut">
        <h1 className="accueil__titre">{t.search.title}</h1>

        <div className="accueil__recherche">
          <form className="barre" onSubmit={envoie} style={{ animation: erreur ? `secousse 0.${35 + (secousse % 2)}s ease` : undefined }}>
            <div className="barre__anneau" />
            <div className="barre__corps">
              <Icon name="search" size={24} className="barre__loupe" />
              <div className="barre__champ">
                <div className="barre__fantome" aria-hidden>
                  <span style={{ visibility: 'hidden' }}>{q}</span>
                  <span>{tagFantome(q, platform)}</span>
                </div>
                <input
                  className="barre__saisie"
                  aria-label={A.searchInput}
                  placeholder={t.search.placeholder}
                  autoComplete="off"
                  spellCheck={false}
                  value={q}
                  autoFocus
                  onChange={(e) => (setQ(e.target.value), setSel(0), setErreur(''), setFocus(true), setRegionOuverte(false))}
                  onFocus={() => (setFocus(true), setRegionOuverte(false))}
                  onBlur={() => setFocus(false)}
                  onKeyDown={touches}
                />
              </div>
              <button type="button" className="barre__region" aria-label={A.regionButton} aria-expanded={regionOuverte} onClick={() => (setRegionOuverte((o) => !o), setFocus(false))}>
                {CODE_REGION[platform]}<Icon name="chevron" size={16} style={{ transform: 'rotate(90deg)' }} />
              </button>
              <button type="submit" className="barre__go">{t.search.submit}</button>
            </div>
          </form>

          {regionOuverte && (
            <div className="menu-region" role="listbox" aria-label={A.regionPanel}>
              {PLATFORMS.map((p) => (
                <button key={p} type="button" role="option" aria-selected={p === platform} className={`menu-region__btn${p === platform ? ' menu-region__btn--on' : ''}`} onClick={() => (setPlatform(p), setRegionOuverte(false))}>{CODE_REGION[p]}</button>
              ))}
            </div>
          )}

          {listeOuverte && (
            <div className="suggestions" onMouseDown={(e) => e.preventDefault()}>
              {candidats.map((p, i) => {
                const j = [...favoris, ...recents].find((x) => x.puuid === p.puuid);
                const r = j ? rangDe(j) : null;
                return (
                  <button key={p.puuid} type="button" className={`suggestion${i === selection ? ' suggestion--on' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => ouvre(p)}>
                    <Avatar nom={p.gameName} taille={40} icone={icone((p as Joueur).iconId)} />
                    <span className="suggestion__nom">{p.gameName}<span>#{p.tagLine}</span></span>
                    {r && <span style={{ color: r.teinte, fontWeight: 600 }}>{r.texte}</span>}
                    {r && <span className="suggestion__lp">{r.lp}</span>}
                  </button>
                );
              })}
              <button type="button" className={`suggestion suggestion--direct${selection === candidats.length ? ' suggestion--on' : ''}`} onMouseEnter={() => setSel(candidats.length)} onClick={direct}>
                <Icon name="search" size={20} className="suggestion__loupe" />
                <span>{A.directSearch(complet)}</span>
              </button>
            </div>
          )}
        </div>
        <div role="status" className={`accueil__message${erreur ? ' accueil__message--erreur' : ''}`}>{erreur}</div>
      </section>

      <div className="accueil__bas">
        <section className="accueil__moi" aria-label={A.myAccount}>
          {me.ok ? (
            <button type="button" className="carte-moi" onClick={() => navigate(profilePath(settings.my_platform, formatRiotId(me.value)))} onMouseEnter={moi ? eclaire(moi) : undefined} onMouseLeave={eteint} onFocus={moi ? eclaire(moi) : undefined} onBlur={eteint}>
              <span className="carte-moi__tete">
                <Avatar nom={me.value.gameName} taille={48} anneau={teinte(moi?.rang?.tier)} icone={icone(moi?.iconId)} />
                <span><span className="carte-moi__nom">{me.value.gameName}<span>#{me.value.tagLine}</span></span><span className="carte-moi__sous">{A.myAccount}</span></span>
              </span>
              {moi?.rang && progression ? (
                <>
                  <span className="carte-moi__rang">
                    <RankEmblem tier={moi.rang.tier} size={74} />
                    <span>
                      <span className="carte-moi__palier" style={{ color: teinte(moi.rang.tier) }}>{rankLabel(moi.rang.tier, moi.rang.division)}</span>
                      <span className="carte-moi__detail">{A.soloDuo}{parties > 0 && <><br />{A.winrate(Math.round((moi.rang.wins / parties) * 100))}</>}</span>
                    </span>
                  </span>
                  <span className="carte-moi__pied">
                    <span className="carte-moi__lp"><strong>{moi.rang.lp} LP</strong>{!progression.apex && progression.next && progression.lpToNext !== null && <span>{A.lpToNext(progression.lpToNext, progression.next)}</span>}</span>
                    {!progression.apex && <span className="barre-lp"><span style={{ width: `${progression.pct}%`, background: teinte(moi.rang.tier) }} /></span>}
                  </span>
                </>
              ) : (
                <span className="carte-moi__vide">{A.noRankYet}</span>
              )}
            </button>
          ) : (
            <div className="carte-moi carte-moi--vide"><span className="carte-moi__vide">{A.noAccount}</span></div>
          )}
        </section>

        <section className="accueil__favoris">
          <h2 className="titre-bloc">{labels.favorites}</h2>
          <div className="favoris">
            {favoris.length === 0 && <p className="accueil__vide">{A.noFavorites}</p>}
            {favoris.slice(0, 6).map((j) => {
              const r = rangDe(j);
              return (
                <div key={j.puuid} className="favori">
                  <button type="button" className="favori__carte" onClick={() => ouvre(j)} onMouseEnter={eclaire(j)} onMouseLeave={eteint} onFocus={eclaire(j)} onBlur={eteint}>
                    <Avatar nom={j.gameName} taille={44} anneau={teinte(j.rang?.tier)} icone={icone(j.iconId)} />
                    <span className="grow">
                      <span className="favori__nom truncate">{j.gameName}<span>#{j.tagLine}</span></span>
                      <span className="favori__rang">
                        {r ? <><RankEmblem tier={j.rang!.tier} size={34} /><span style={{ color: r.teinte }}>{r.texte}<span> {r.lp}</span></span></> : <span className="faint">{A.unranked}</span>}
                      </span>
                    </span>
                  </button>
                  <Etoile pleine label={A.removeFavorite(j.gameName)} onClick={() => void bascule(j, true)} className="favori__etoile" />
                </div>
              );
            })}
          </div>
        </section>

        <section className="accueil__recents">
          <h2 className="titre-bloc">{labels.recents}</h2>
          <div className="recents">
            {recents.length === 0 && <p className="accueil__vide">{A.noRecents}</p>}
            {recents.slice(0, 4).map((j) => {
              const r = rangDe(j);
              return (
                <div key={j.puuid} className="recent">
                  <button type="button" className="recent__ligne" onClick={() => ouvre(j)} onMouseEnter={eclaire(j)} onMouseLeave={eteint} onFocus={eclaire(j)} onBlur={eteint}>
                    <Avatar nom={j.gameName} taille={34} icone={icone(j.iconId)} />
                    <span className="grow">
                      <span className="recent__nom truncate">{j.gameName}<span>#{j.tagLine}</span></span>
                      <span className="recent__quand">{j.at ? timeAgo(j.at, maintenant.current).replace(/^il y a/, 'Il y a').replace(/^à/, 'À') : ''}</span>
                    </span>
                    {r ? <><RankEmblem tier={j.rang!.tier} size={32} /><span className="recent__rang"><span style={{ color: r.teinte }}>{r.texte}</span><span>{r.lp}</span></span></> : <span className="recent__rang"><span className="faint">{A.unranked}</span></span>}
                  </button>
                  <Etoile pleine={false} label={A.addFavorite(j.gameName)} onClick={() => void bascule(j, false)} className="recent__etoile" />
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
