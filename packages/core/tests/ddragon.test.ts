import { describe, expect, it } from 'vitest';
import { DataDragon } from '../src/ddragon/ddragon.js';
import { MemoryStorage, res, routerTransport } from './helpers.js';

const V = '16.20.1';
function transport() {
  return routerTransport((req) => {
    if (req.target !== 'ddragon') return undefined;
    if (req.path === '/api/versions.json') return res([V, '16.19.1']);
    if (req.path === `/cdn/${V}/data/fr_FR/champion.json`)
      return res({ data: { MonkeyKing: { id: 'MonkeyKing', key: '62', name: 'Wukong' }, Vayne: { id: 'Vayne', key: '67', name: 'Vayne' } } });
    if (req.path === `/cdn/${V}/data/fr_FR/summoner.json`) return res({ data: { SummonerFlash: { id: 'SummonerFlash', key: '4', name: 'Saut éclair' } } });
    if (req.path === `/cdn/${V}/data/fr_FR/item.json`) return res({ data: { '3031': { name: 'Lame d’infini', from: ['1038', '1037'] } } });
    if (req.path === `/cdn/${V}/data/fr_FR/champion/Vayne.json`)
      return res({ data: { Vayne: { spells: ['Q', 'W', 'E', 'R'].map((k) => ({ id: `Vayne${k}`, name: `Sort ${k}`, image: { full: `Vayne${k}.png` } })) } } });
    if (req.path === `/cdn/${V}/data/fr_FR/runesReforged.json`)
      return res([{ id: 8000, name: 'Précision', icon: 'perk-images/Styles/7201_Precision.png', slots: [{ runes: [{ id: 8005, name: 'Attaque soutenue', icon: 'perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png' }] }] }]);
    return undefined;
  });
}

describe('DataDragon', () => {
  it('charge version, champions, sorts, objets et runes', async () => {
    const dd = new DataDragon(transport(), new MemoryStorage());
    await dd.ensureLoaded();
    expect(dd.currentVersion).toBe(V);
    expect(dd.championName(62)).toBe('Wukong');
    expect(dd.spell(4)?.name).toBe('Saut éclair');
    expect(dd.item(3031)?.name).toBe('Lame d’infini');
    expect(dd.rune(8005)?.name).toBe('Attaque soutenue');
  });

  it('compétences d’un champion et recettes d’objets', async () => {
    const tr = transport();
    const dd = new DataDragon(tr, new MemoryStorage());
    expect(await dd.abilities(67)).toEqual([]); // pas encore chargé
    await dd.ensureLoaded();
    const a = await dd.abilities(67);
    expect(a.map((x) => x.key)).toEqual(['VayneQ', 'VayneW', 'VayneE', 'VayneR']);
    expect(dd.imageUrls.ability(a[0]!.key)).toBe(`https://ddragon.leagueoflegends.com/cdn/${V}/img/spell/VayneQ.png`);
    expect(dd.imageUrls.ability('../x')).toBeNull();
    expect(dd.abilities(67)).toBe(dd.abilities(67)); // une seule lecture
    expect(await dd.abilities(62)).toEqual([]); // fichier absent : ne lève pas
    expect(dd.item(3031)).toMatchObject({ from: [1038, 1037], into: [] });
  });

  it('construit les URL d’images (champion, sort, objet, rune, splash)', async () => {
    const dd = new DataDragon(transport(), new MemoryStorage());
    expect(dd.imageUrls.champion(62)).toBeNull(); // pas encore chargé
    await dd.ensureLoaded();
    expect(dd.imageUrls.champion(62)).toBe(`https://ddragon.leagueoflegends.com/cdn/${V}/img/champion/MonkeyKing.png`);
    expect(dd.imageUrls.spell(4)).toContain('/img/spell/SummonerFlash.png');
    expect(dd.imageUrls.item(3031)).toContain('/img/item/3031.png');
    expect(dd.imageUrls.rune(8005)).toBe('https://ddragon.leagueoflegends.com/cdn/img/perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png');
    expect(dd.imageUrls.splash('Vayne', 25)).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Vayne_25.jpg');
    expect(dd.imageUrls.centered('Vayne')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/centered/Vayne_0.jpg');
    expect(dd.imageUrls.centered('../x')).toBeNull();
    expect(dd.imageUrls.splash('../x', 0)).toBeNull();
    expect(dd.imageUrls.splash('Vayne', 1000)).toBeNull();
  });

  it('retrouve un champion par clé ou par nom, sans casse ni accents', async () => {
    const dd = new DataDragon(transport(), new MemoryStorage());
    await dd.ensureLoaded();
    expect(dd.resolveChampionKey('wukong')).toBe('MonkeyKing');
    expect(dd.resolveChampionKey('MonkeyKing')).toBe('MonkeyKing');
    expect(dd.resolveChampionKey('inconnu')).toBeNull();
  });

  it('utilise le cache : un 2e chargement ne refait aucune requête', async () => {
    const t = transport();
    const storage = new MemoryStorage();
    await new DataDragon(t, storage).ensureLoaded();
    const calls = t.fn.mock.calls.length;
    await new DataDragon(t, storage).ensureLoaded();
    expect(t.fn.mock.calls.length).toBe(calls);
  });

  it('ne lève jamais si Data Dragon est injoignable', async () => {
    const dd = new DataDragon({ request: async () => { throw new Error('hors ligne'); } }, new MemoryStorage());
    await expect(dd.ensureLoaded()).resolves.toBeUndefined();
    expect(dd.currentVersion).toBeNull();
  });

  it('refuse une locale invalide', () => {
    expect(() => new DataDragon(transport(), new MemoryStorage(), { locale: '../x' })).toThrow(/Locale/);
  });
});
