import { describe, expect, it } from 'vitest';
import { ddText, parseDdHtml } from '../src/ddragon/html.js';
import { matchScores } from '../src/analytics/matchScore.js';
import { DataDragon } from '../src/ddragon/ddragon.js';
import { MemoryStorage, res, routerTransport } from './helpers.js';
import { row } from './factories.js';

describe('parseDdHtml', () => {
  it('conserve le texte, les sauts de ligne et les styles connus', () => {
    const n = parseDdHtml('<mainText><stats>+55 <attention>dégâts</attention></stats><br><passive>Passif</passive> &amp; plus</mainText>');
    expect(ddText(n)).toBe('+55 dégâts\nPassif & plus');
    const stats = n.find((x) => typeof x !== 'string' && x.tag === 'span' && x.kind === 'stats');
    expect(stats).toBeTruthy();
  });
  it('n’exécute ni ne conserve aucune balise dangereuse', () => {
    const n = parseDdHtml('<script>alert(1)</script><img src=x onerror=alert(1)>texte<a href="javascript:x">lien</a>');
    const flat = JSON.stringify(n);
    expect(flat).not.toContain('<');
    expect(ddText(n)).toContain('texte');
    expect(ddText(n)).toContain('lien');
  });
  it('fusionne les sauts de ligne consécutifs et retire ceux des extrémités', () => {
    expect(ddText(parseDdHtml('<br><br>a<br><br><br>b<br>'))).toBe('a\nb');
  });
  it('supporte balises non refermées, entités numériques et entrée vide', () => {
    expect(ddText(parseDdHtml('<b>gras &#233;t&#xE9;'))).toBe('gras été');
    expect(parseDdHtml(undefined)).toEqual([]);
    expect(parseDdHtml('x'.repeat(10_000)).length).toBe(1);
  });
});

describe('matchScores', () => {
  it('désigne un MVP côté vainqueur et un ACE côté perdant', () => {
    const rows = [
      row({ puuid: 'A', win: true, kills: 12, deaths: 1, assists: 8, damageShare: 0.35, killParticipation: 0.8 }),
      row({ puuid: 'B', win: true, kills: 2, deaths: 5, assists: 6, damageShare: 0.12, killParticipation: 0.4 }),
      row({ puuid: 'C', win: false, kills: 6, deaths: 7, assists: 4, damageShare: 0.3, killParticipation: 0.6 }),
      row({ puuid: 'D', win: false, kills: 1, deaths: 9, assists: 2, damageShare: 0.1, killParticipation: 0.3 }),
    ];
    const s = matchScores(rows);
    expect(s.find((x) => x.puuid === 'A')!.badge).toBe('MVP');
    expect(s.find((x) => x.puuid === 'C')!.badge).toBe('ACE');
    expect(s.filter((x) => x.badge).length).toBe(2);
    for (const x of s) expect(x.score).toBeGreaterThanOrEqual(0), expect(x.score).toBeLessThanOrEqual(100);
    expect(s[0]!.score).toBeGreaterThan(s[1]!.score);
  });
  it('pas de badge sur un remake', () => {
    expect(matchScores([row({ remake: true }), row({ remake: true, win: false })]).every((x) => x.badge === null)).toBe(true);
  });
});

describe('DataDragon enrichi', () => {
  it('expose titre, tags, descriptions et coûts', async () => {
    const V = '16.20.1';
    const t = routerTransport((req) => {
      if (req.target !== 'ddragon') return undefined;
      if (req.path === '/api/versions.json') return res([V]);
      if (req.path.endsWith('champion.json')) return res({ data: { Vayne: { id: 'Vayne', key: '67', name: 'Vayne', title: 'la Chasseuse de la nuit', tags: ['Marksman', 'Assassin'], partype: 'Mana', info: { attack: 10, defense: 1, magic: 1, difficulty: 8 }, stats: { hp: 550, armor: 23, spellblock: 30, attackdamage: 60, movespeed: 330, attackrange: 550 } } } });
      if (req.path.endsWith('summoner.json')) return res({ data: { SummonerFlash: { id: 'SummonerFlash', key: '4', name: 'Saut éclair', description: 'Téléporte.', cooldownBurn: '300' } } });
      if (req.path.endsWith('item.json')) return res({ data: { '3031': { name: 'Lame d’infini', plaintext: 'Critiques', description: '<stats>+80 AD</stats>', gold: { base: 625, total: 3450, sell: 2415, purchasable: true } } } });
      if (req.path.endsWith('runesReforged.json')) return res([{ id: 8000, name: 'Précision', icon: 'a.png', slots: [{ runes: [{ id: 8005, name: 'Attaque soutenue', icon: 'b.png', shortDesc: 'Bonus', longDesc: 'Long' }] }] }]);
      return undefined;
    });
    const dd = new DataDragon(t, new MemoryStorage());
    await dd.ensureLoaded();
    expect(dd.champion(67)).toMatchObject({ title: 'la Chasseuse de la nuit', tags: ['Marksman', 'Assassin'], resource: 'Mana', stats: { hp: 550, movespeed: 330 } });
    expect(dd.spell(4)).toMatchObject({ description: 'Téléporte.', cooldown: '300' });
    expect(dd.item(3031)).toMatchObject({ plaintext: 'Critiques', gold: { total: 3450 } });
    expect(dd.rune(8005)).toMatchObject({ shortDesc: 'Bonus' });
    expect(dd.rune(8000)?.isStyle).toBe(true);
  });
});
