/** Analyse et validation d'un Riot ID « Nom#TAG » saisi par l'utilisateur. */

export interface RiotId {
  gameName: string;
  tagLine: string;
}

export type RiotIdError = 'empty' | 'missing_tag' | 'bad_name' | 'bad_tag';

const NAME_MAX = 16;
const TAG_RE = /^[\p{L}\p{N}]{2,5}$/u;

/**
 * Sépare au DERNIER « # » (un nom ne contient pas de #, mais on reste tolérant), retire les espaces
 * de bord. La longueur réelle (3 à 16 / 3 à 5) est contrôlée par Riot : on ne bloque que l'évident.
 */
export function parseRiotId(input: string): { ok: true; value: RiotId } | { ok: false; error: RiotIdError } {
  const text = input.trim();
  if (!text) return { ok: false, error: 'empty' };
  const hash = text.lastIndexOf('#');
  if (hash < 0) return { ok: false, error: 'missing_tag' };
  const gameName = text.slice(0, hash).trim();
  const tagLine = text.slice(hash + 1).trim();
  if (gameName.length < 1 || gameName.length > NAME_MAX) return { ok: false, error: 'bad_name' };
  if (!TAG_RE.test(tagLine)) return { ok: false, error: 'bad_tag' };
  return { ok: true, value: { gameName, tagLine } };
}

export function formatRiotId(id: RiotId): string {
  return `${id.gameName}#${id.tagLine}`;
}
