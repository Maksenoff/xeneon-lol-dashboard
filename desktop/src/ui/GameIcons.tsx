import { parseDdHtml, type DataDragon, type DdNode } from '@xeneon/core';
import { Tooltip } from './Tooltip';

/** Affiche une description Data Dragon déjà nettoyée (jamais de HTML brut). */
export function DdContent({ html }: { html: string | undefined }) {
  const nodes = parseDdHtml(html);
  const render = (list: DdNode[]): React.ReactNode[] =>
    list.map((n, i) => (typeof n === 'string' ? n : n.tag === 'br' ? <br key={i} /> : <span key={i} className={`dd-${n.kind}`}>{render(n.children)}</span>));
  return <>{render(nodes)}</>;
}

const TAGS_FR: Record<string, string> = { Fighter: 'Combattant', Tank: 'Tank', Mage: 'Mage', Assassin: 'Assassin', Marksman: 'Tireur', Support: 'Support' };
const fmtGold = (n: number) => n.toLocaleString('fr-FR');

function Empty({ size }: { size: number }) {
  return <span className="gi gi--empty" style={{ width: size, height: size }} aria-hidden />;
}

export function ItemIcon({ dragon, itemId, size = 28 }: { dragon: DataDragon; itemId: number; size?: number }) {
  const url = dragon.imageUrls.item(itemId);
  if (!itemId || !url) return <Empty size={size} />;
  const info = dragon.item(itemId);
  return (
    <Tooltip
      content={() => (
        <>
          <div className="tt__head">
            <img className="tt__img" src={url} alt="" />
            <div>
              <div className="tt__title">{info?.name ?? `#${itemId}`}</div>
              {info?.gold && info.gold.total > 0 && <div className="tt__gold">{fmtGold(info.gold.total)} or</div>}
            </div>
          </div>
          {info?.description ? <div className="tt__body"><DdContent html={info.description} /></div> : info?.plaintext ? <div className="tt__body">{info.plaintext}</div> : null}
          {info?.gold && info.gold.sell > 0 && (
            <div className="tt__rows"><div className="tt__row"><span className="tt__k">Revente</span><span>{fmtGold(info.gold.sell)} or</span></div></div>
          )}
        </>
      )}
    >
      <img className="gi gi-hover" style={{ width: size, height: size }} src={url} alt={info?.name ?? ''} loading="lazy" draggable={false} />
    </Tooltip>
  );
}

export function SpellIcon({ dragon, spellId, size = 24 }: { dragon: DataDragon; spellId: number | null | undefined; size?: number }) {
  const url = spellId ? dragon.imageUrls.spell(spellId) : null;
  if (!spellId || !url) return <Empty size={size} />;
  const info = dragon.spell(spellId);
  return (
    <Tooltip
      content={() => (
        <>
          <div className="tt__head">
            <img className="tt__img" src={url} alt="" />
            <div>
              <div className="tt__title">{info?.name ?? `#${spellId}`}</div>
              {info?.cooldown && <div className="tt__sub">Recharge : {info.cooldown} s</div>}
            </div>
          </div>
          {info?.description && <div className="tt__body">{info.description}</div>}
        </>
      )}
    >
      <img className="gi gi-hover" style={{ width: size, height: size }} src={url} alt={info?.name ?? ''} loading="lazy" draggable={false} />
    </Tooltip>
  );
}

export function RuneIcon({ dragon, runeId, size = 24 }: { dragon: DataDragon; runeId: number | null | undefined; size?: number }) {
  const url = runeId ? dragon.imageUrls.rune(runeId) : null;
  if (!runeId || !url) return <Empty size={size} />;
  const info = dragon.rune(runeId);
  return (
    <Tooltip
      content={() => (
        <>
          <div className="tt__head">
            <img className="tt__img" src={url} alt="" />
            <div>
              <div className="tt__title">{info?.name ?? `#${runeId}`}</div>
              <div className="tt__sub">{info?.isStyle ? 'Branche de runes' : 'Rune'}</div>
            </div>
          </div>
          {(info?.longDesc ?? info?.shortDesc) && <div className="tt__body"><DdContent html={info?.longDesc ?? info?.shortDesc} /></div>}
        </>
      )}
    >
      <img className="gi gi--round gi-hover" style={{ width: size, height: size }} src={url} alt={info?.name ?? ''} loading="lazy" draggable={false} />
    </Tooltip>
  );
}

export function ChampionIcon({ dragon, championId, name, size = 44, level, round = false }: {
  dragon: DataDragon; championId: number; name?: string; size?: number; level?: number | null; round?: boolean;
}) {
  const url = dragon.imageUrls.champion(championId);
  const info = dragon.champion(championId);
  const label = info?.name ?? name ?? `#${championId}`;
  const img = url ? (
    <img className={`gi gi-hover${round ? ' gi--round' : ''}`} style={{ width: size, height: size }} src={url} alt={label} loading="lazy" draggable={false} />
  ) : (
    <span className="gi gi--empty" style={{ width: size, height: size }} role="img" aria-label={label} />
  );
  return (
    <Tooltip
      content={() => (
        <>
          <div className="tt__head">
            {url && <img className="tt__img" src={url} alt="" />}
            <div>
              <div className="tt__title">{label}</div>
              {info?.title && <div className="tt__sub">{info.title}</div>}
            </div>
          </div>
          {info?.tags && <div className="row" style={{ gap: 4, marginBottom: 6 }}>{info.tags.map((t) => <span key={t} className="chip chip--accent">{TAGS_FR[t] ?? t}</span>)}</div>}
          {info?.stats && (
            <div className="tt__rows">
              <div className="tt__row"><span className="tt__k">PV</span><span>{Math.round(info.stats.hp)}</span></div>
              <div className="tt__row"><span className="tt__k">Dégâts d’attaque</span><span>{Math.round(info.stats.attackdamage)}</span></div>
              <div className="tt__row"><span className="tt__k">Armure / Résistance magique</span><span>{Math.round(info.stats.armor)} / {Math.round(info.stats.spellblock)}</span></div>
              <div className="tt__row"><span className="tt__k">Vitesse / Portée</span><span>{Math.round(info.stats.movespeed)} / {Math.round(info.stats.attackrange)}</span></div>
              {info.info && <div className="tt__row"><span className="tt__k">Difficulté</span><span>{info.info.difficulty}/10</span></div>}
            </div>
          )}
        </>
      )}
    >
      <span className="gi-wrap">
        {img}
        {level != null && <span className="gi-level">{level}</span>}
      </span>
    </Tooltip>
  );
}
