/**
 * Logique pure de l'accueil : tag par défaut, suggestions, lane à éclairer sur la carte.
 * Aucune requête : tout vient des joueurs déjà stockés (favoris, récents, parties, relevés de rang).
 */
import { parseRiotId, roleDistribution, type GameRow, type Platform } from '@xeneon/core';

/** Code court de la région, aussi utilisé comme tag Riot par défaut (Nom#EUW). */
export const CODE_REGION: Record<Platform, string> = {
  euw1: 'EUW', eun1: 'EUNE', tr1: 'TR', ru: 'RU', me1: 'ME', na1: 'NA', br1: 'BR', la1: 'LAN', la2: 'LAS',
  kr: 'KR', jp1: 'JP', oc1: 'OCE', ph2: 'PH', sg2: 'SG', th2: 'TH', tw2: 'TW', vn2: 'VN',
};

/** Lane éclairée sur la carte : 0 top, 1 jungle, 2 mid, 3 bot (le support joue sur la lane du bas). */
export type Lane = 0 | 1 | 2 | 3;
const LANE_DU_ROLE: Record<string, Lane> = { TOP: 0, JUNGLE: 1, MIDDLE: 2, BOTTOM: 3, UTILITY: 3 };

/** Rôle le plus joué dans les parties stockées, null s'il n'y en a pas. Jamais deviné. */
export function laneDepuisParties(rows: readonly GameRow[]): Lane | null {
  const principal = roleDistribution(rows)[0];
  return principal ? (LANE_DU_ROLE[principal.role] ?? null) : null;
}

/** « Nom » ou « Nom# » reçoivent le tag par défaut de la région ; « Nom#TAG » reste tel quel. */
export function riotIdComplet(saisie: string, platform: Platform): string {
  const texte = saisie.trim();
  const i = texte.lastIndexOf('#');
  if (i < 0) return `${texte}#${CODE_REGION[platform]}`;
  return texte.slice(i + 1).trim() ? texte : `${texte.slice(0, i).trim()}#${CODE_REGION[platform]}`;
}

/** Texte grisé affiché après la saisie quand aucun tag n'a été tapé. */
export function tagFantome(saisie: string, platform: Platform): string {
  return saisie.trim() && !saisie.includes('#') ? `#${CODE_REGION[platform]}` : '';
}

/** Résultat de validation, avec les messages d'erreur existants de `parseRiotId`. */
export function valide(saisie: string, platform: Platform) {
  return parseRiotId(riotIdComplet(saisie, platform));
}

export interface Candidat {
  puuid: string;
  gameName: string;
  tagLine: string;
}

/** Suggestions : joueurs connus dont « Nom#TAG » commence par la saisie (favoris d'abord, sans doublon). */
export function suggestions<T extends Candidat>(saisie: string, favoris: readonly T[], recents: readonly T[], max = 4): T[] {
  const q = saisie.trim().toLowerCase();
  if (!q) return [];
  const vus = new Set<string>();
  return [...favoris, ...recents]
    .filter((p) => {
      if (vus.has(p.puuid)) return false;
      vus.add(p.puuid);
      return `${p.gameName}#${p.tagLine}`.toLowerCase().startsWith(q);
    })
    .slice(0, max);
}

/** Dégradé d'avatar stable, tiré du nom : aucune image de profil n'est stockée localement. */
export function degrade(nom: string): string {
  let h = 0;
  for (const c of nom.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `linear-gradient(150deg, hsl(${h} 46% 38%), hsl(${(h + 40) % 360} 42% 17%))`;
}

export const TEINTE_PALIER: Record<string, string> = {
  IRON: '#9b928d', BRONZE: '#d08a58', SILVER: '#b9c7d2', GOLD: '#e8b64e', PLATINUM: '#58cdc2', EMERALD: '#39d58b',
  DIAMOND: '#8fb4ff', MASTER: '#cf8bf5', GRANDMASTER: '#ff7a73', CHALLENGER: '#f5d479',
};
export const teinte = (tier: string | undefined | null): string => (tier ? (TEINTE_PALIER[tier.toUpperCase()] ?? '#b3bcc2') : '#b3bcc2');
