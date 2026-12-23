/**
 * Data Dragon (CDN officiel Riot, sans clé API) : version courante, champions, sorts d'invocateur,
 * objets, runes, et construction des URL d'images.
 * Les JSON passent par `HttpTransport` + `Storage` (cache) ; les images ne sont PAS téléchargées ici :
 * l'interface les charge directement via les URL de `imageUrls`.
 */
import { noopLogger, systemClock, type Clock, type HttpTransport, type Logger, type Storage } from '../ports/index.js';

export const DDRAGON_ORIGIN = 'https://ddragon.leagueoflegends.com';
const VERSION_TTL_MS = 6 * 3600_000;
const SAFE_KEY = /^[A-Za-z0-9_]+$/;
const VERSION_RE = /^[0-9]+(\.[0-9]+)*$/;
const LOCALE_RE = /^[a-z]{2}_[A-Z]{2}$/;

export interface ChampionInfo {
  /** Clé d'image (« MonkeyKing »). */
  key: string;
  name: string;
  /** « le Roi Singe » */
  title?: string;
  /** Rôles Riot : Fighter, Mage, Marksman… */
  tags?: string[];
  /** Ressource : Mana, Énergie… */
  resource?: string;
  /** Difficulté 1..10 et notes d'attaque/défense/magie 1..10. */
  info?: { attack: number; defense: number; magic: number; difficulty: number };
  stats?: { hp: number; armor: number; spellblock: number; attackdamage: number; movespeed: number; attackrange: number };
}
export interface SpellInfo {
  /** Identifiant d'image (« SummonerFlash »). */
  key: string;
  name: string;
  description?: string;
  /** Temps de recharge en secondes (« 300 »). */
  cooldown?: string;
}
export interface ItemInfo {
  name: string;
  /** Résumé d'une ligne. */
  plaintext?: string;
  /** Description officielle, en pseudo-HTML (voir `parseDdHtml`). */
  description?: string;
  gold?: { base: number; total: number; sell: number; purchasable: boolean };
  /** Composants directs, puis objets que celui-ci permet de fabriquer (vides si aucun). */
  from?: number[];
  into?: number[];
}
/** Compétence d'un champion (A, Z, E, R dans l'ordre). */
export interface AbilityInfo {
  /** Identifiant d'image (« AhriQ »). */
  key: string;
  name: string;
  description?: string;
}
export interface RuneInfo {
  name: string;
  /** Chemin relatif de l'icône (`perk-images/Styles/...`). */
  icon: string;
  /** Description courte et longue (pseudo-HTML). */
  shortDesc?: string;
  longDesc?: string;
  /** true pour une branche (Précision, Domination…). */
  isStyle?: boolean;
}

interface ChampionJson {
  data: Record<
    string,
    {
      id: string;
      key: string;
      name: string;
      title?: string;
      tags?: string[];
      partype?: string;
      info?: ChampionInfo['info'];
      stats?: Record<string, number>;
    }
  >;
}
interface SummonerJson {
  data: Record<string, { id: string; key: string; name: string; description?: string; cooldownBurn?: string }>;
}
interface ItemJson {
  data: Record<string, { name: string; plaintext?: string; description?: string; gold?: ItemInfo['gold']; from?: string[]; into?: string[] }>;
}
interface ChampionDetailJson {
  data: Record<string, { spells: Array<{ id: string; name: string; description?: string; image: { full: string } }> }>;
}
interface RunesJson
  extends Array<{
    id: number;
    name: string;
    icon: string;
    slots: Array<{ runes: Array<{ id: number; name: string; icon: string; shortDesc?: string; longDesc?: string }> }>;
  }> {}

export class DataDragon {
  private version: string | null = null;
  private versionCheckedAt = 0;
  private champions = new Map<number, ChampionInfo>();
  private spells = new Map<number, SpellInfo>();
  private items = new Map<number, ItemInfo>();
  private runes = new Map<number, RuneInfo>();
  private abilitiesByChampion = new Map<string, Promise<AbilityInfo[]>>();
  private loading: Promise<void> | null = null;

  constructor(
    private readonly transport: HttpTransport,
    private readonly storage: Storage,
    private readonly opts: { locale?: string; logger?: Logger; clock?: Clock } = {},
  ) {
    if (opts.locale && !LOCALE_RE.test(opts.locale)) throw new Error(`Locale Data Dragon invalide : ${opts.locale}`);
  }

  private get locale(): string {
    return this.opts.locale ?? 'fr_FR';
  }
  private get logger(): Logger {
    return this.opts.logger ?? noopLogger;
  }
  private get clock(): Clock {
    return this.opts.clock ?? systemClock;
  }

  /** Version courante (« 16.20.1 »), ou null tant que rien n'est chargé. */
  get currentVersion(): string | null {
    return this.version;
  }

  /** Charge (ou rafraîchit toutes les 6 h) version, champions, sorts, objets et runes. Ne lève jamais. */
  ensureLoaded(): Promise<void> {
    if (this.version && this.clock.now() - this.versionCheckedAt < VERSION_TTL_MS) return Promise.resolve();
    if (!this.loading) {
      this.loading = this.load()
        .catch((err) => this.logger.warn({ err: String(err) }, 'Data Dragon indisponible'))
        .finally(() => {
          this.loading = null;
        });
    }
    return this.loading;
  }

  championName(championId: number): string | undefined {
    return this.champions.get(championId)?.name;
  }
  champion(championId: number): ChampionInfo | undefined {
    return this.champions.get(championId);
  }
  spell(spellId: number): SpellInfo | undefined {
    return this.spells.get(spellId);
  }
  item(itemId: number): ItemInfo | undefined {
    return this.items.get(itemId);
  }
  rune(runeId: number): RuneInfo | undefined {
    return this.runes.get(runeId);
  }

  /**
   * Les 4 compétences d'un champion. Un petit fichier Data Dragon par champion (sans clé ni limite Riot),
   * lu une seule fois par version puis gardé en cache. Liste vide si indisponible : ne lève jamais.
   */
  abilities(championId: number): Promise<AbilityInfo[]> {
    const key = this.champions.get(championId)?.key;
    const version = this.version;
    if (!key || !version || !SAFE_KEY.test(key)) return Promise.resolve([]);
    const id = `${version}/${key}`;
    const connu = this.abilitiesByChampion.get(id);
    if (connu) return connu;
    const p = this.fetchJson<ChampionDetailJson>(`/cdn/${version}/data/${this.locale}/champion/${key}.json`, Infinity)
      .then((j) => (j.data[key]?.spells ?? []).slice(0, 4).map((s) => ({ key: s.image.full.replace(/\.png$/, ''), name: s.name, description: s.description })))
      .catch((err) => {
        this.logger.warn({ err: String(err), key }, 'Compétences indisponibles');
        this.abilitiesByChampion.delete(id);
        return [];
      });
    this.abilitiesByChampion.set(id, p);
    return p;
  }

  /**
   * Retrouve la clé d'un champion à partir de sa clé (« MonkeyKing ») ou de son nom affiché
   * (« Wukong »), sans tenir compte de la casse ni des accents/espaces.
   */
  resolveChampionKey(input: string): string | null {
    const norm = (s: string) => s.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
    const wanted = norm(input);
    for (const c of this.champions.values()) {
      if (norm(c.key) === wanted || norm(c.name) === wanted) return c.key;
    }
    return null;
  }

  /** URL des images ; null si la version n'est pas encore connue ou si la clé est suspecte. */
  imageUrls = {
    champion: (championId: number): string | null => {
      const c = this.champions.get(championId);
      return this.version && c && SAFE_KEY.test(c.key) ? `${DDRAGON_ORIGIN}/cdn/${this.version}/img/champion/${c.key}.png` : null;
    },
    spell: (spellId: number): string | null => {
      const s = this.spells.get(spellId);
      return this.version && s && SAFE_KEY.test(s.key) ? `${DDRAGON_ORIGIN}/cdn/${this.version}/img/spell/${s.key}.png` : null;
    },
    /** Icône d'une compétence de champion (clé donnée par `abilities`). */
    ability: (key: string): string | null => (this.version && SAFE_KEY.test(key) ? `${DDRAGON_ORIGIN}/cdn/${this.version}/img/spell/${key}.png` : null),
    item: (itemId: number): string | null => (this.version && itemId > 0 ? `${DDRAGON_ORIGIN}/cdn/${this.version}/img/item/${itemId}.png` : null),
    profileIcon: (iconId: number): string | null =>
      this.version && Number.isInteger(iconId) && iconId >= 0 ? `${DDRAGON_ORIGIN}/cdn/${this.version}/img/profileicon/${iconId}.png` : null,
    rune: (runeId: number): string | null => {
      const r = this.runes.get(runeId);
      return r && /^[A-Za-z0-9_/.\- ]+$/.test(r.icon) && !r.icon.includes('..') ? `${DDRAGON_ORIGIN}/cdn/img/${r.icon}` : null;
    },
    /** Illustration verticale (carte de sélection), version-indépendante. */
    loading: (championKey: string, skinNum = 0): string | null =>
      SAFE_KEY.test(championKey) && Number.isInteger(skinNum) && skinNum >= 0 && skinNum <= 999 ? `${DDRAGON_ORIGIN}/cdn/img/champion/loading/${championKey}_${skinNum}.jpg` : null,
    /** Illustration 16:9 cadrée sur le champion (bandeaux, lignes, duels). Version-indépendante. */
    centered: (championKey: string, skinNum = 0): string | null =>
      SAFE_KEY.test(championKey) && Number.isInteger(skinNum) && skinNum >= 0 && skinNum <= 999 ? `${DDRAGON_ORIGIN}/cdn/img/champion/centered/${championKey}_${skinNum}.jpg` : null,
    /** Splash art plein format (ex. Vayne_25.jpg = Vayne Sentinelle). Version-indépendant. */
    splash: (championKey: string, skinNum: number): string | null =>
      SAFE_KEY.test(championKey) && Number.isInteger(skinNum) && skinNum >= 0 && skinNum <= 999
        ? `${DDRAGON_ORIGIN}/cdn/img/champion/splash/${championKey}_${skinNum}.jpg`
        : null,
  };

  /** JSON Data Dragon, cache sans expiration pour une version donnée (les fichiers sont versionnés). */
  private async fetchJson<T>(path: string, ttlMs: number): Promise<T> {
    const key = `${DDRAGON_ORIGIN}${path}`;
    const cached = await this.storage.cacheGet(key);
    if (cached?.body) return JSON.parse(cached.body) as T;
    try {
      const res = await this.transport.request({ target: 'ddragon', path });
      if (res.status < 200 || res.status >= 300) throw new Error(`Data Dragon ${path} : HTTP ${res.status}`);
      await this.storage.cacheSet(key, res.status, res.body, ttlMs);
      return JSON.parse(res.body) as T;
    } catch (err) {
      const stale = await this.storage.cacheGetAny(key);
      if (stale?.body) return JSON.parse(stale.body) as T;
      throw err;
    }
  }

  private async load(): Promise<void> {
    const versions = await this.fetchJson<string[]>('/api/versions.json', VERSION_TTL_MS);
    const version = versions[0];
    if (!version || !VERSION_RE.test(version)) throw new Error('Aucune version Data Dragon disponible');

    const base = `/cdn/${version}/data/${this.locale}`;
    const [champs, spells, items, runes] = await Promise.all([
      this.fetchJson<ChampionJson>(`${base}/champion.json`, Infinity),
      this.fetchJson<SummonerJson>(`${base}/summoner.json`, Infinity),
      this.fetchJson<ItemJson>(`${base}/item.json`, Infinity),
      this.fetchJson<RunesJson>(`${base}/runesReforged.json`, Infinity),
    ]);

    this.champions = new Map(
      Object.values(champs.data).map((c) => {
        const st = c.stats;
        return [
          Number(c.key),
          {
            key: c.id,
            name: c.name,
            title: c.title,
            tags: c.tags,
            resource: c.partype,
            info: c.info,
            stats: st
              ? { hp: st.hp ?? 0, armor: st.armor ?? 0, spellblock: st.spellblock ?? 0, attackdamage: st.attackdamage ?? 0, movespeed: st.movespeed ?? 0, attackrange: st.attackrange ?? 0 }
              : undefined,
          },
        ];
      }),
    );
    this.spells = new Map(Object.values(spells.data).map((s) => [Number(s.key), { key: s.id, name: s.name, description: s.description, cooldown: s.cooldownBurn }]));
    this.items = new Map(Object.entries(items.data).map(([id, i]) => [Number(id), { name: i.name, plaintext: i.plaintext, description: i.description, gold: i.gold, from: (i.from ?? []).map(Number), into: (i.into ?? []).map(Number) }]));
    const runeMap = new Map<number, RuneInfo>();
    for (const style of runes) {
      runeMap.set(style.id, { name: style.name, icon: style.icon, isStyle: true });
      for (const slot of style.slots) for (const r of slot.runes) runeMap.set(r.id, { name: r.name, icon: r.icon, shortDesc: r.shortDesc, longDesc: r.longDesc });
    }
    this.runes = runeMap;
    this.version = version;
    this.versionCheckedAt = this.clock.now();
  }
}
