/**
 * Descriptions Data Dragon (objets, runes, sorts) : petit pseudo-HTML (<br>, <stats>, <attention>, <passive>…).
 * On ne l'injecte JAMAIS tel quel dans la page : cette fonction le transforme en arbre de nœuds sûrs
 * (texte + quelques styles), que l'interface affiche avec React.
 */

export type DdNode = string | { tag: 'br' } | { tag: 'span'; kind: DdKind; children: DdNode[] };
/** Styles reconnus ; toute autre balise est « dépliée » (son contenu est conservé). */
export type DdKind = 'bold' | 'stats' | 'attention' | 'head' | 'unique' | 'muted' | 'good' | 'bad' | 'plain';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const KIND_BY_TAG: Record<string, DdKind> = {
  b: 'bold', strong: 'bold', stats: 'stats', attention: 'attention', passive: 'head', active: 'head', unique: 'unique',
  rules: 'muted', flavortext: 'muted', i: 'muted', em: 'muted', status: 'attention', keyword: 'attention',
  raritylegendary: 'attention', raritymythic: 'attention', healing: 'good', scalehealth: 'good', scalear: 'good', scalemr: 'good',
  scalead: 'bad', scaleap: 'bad', scalelevel: 'plain', ornnbonus: 'attention',
};

export function parseDdHtml(html: string | undefined | null, maxLength = 4000): DdNode[] {
  if (!html) return [];
  const src = html.length > maxLength ? html.slice(0, maxLength) : html;
  const root: DdNode[] = [];
  const stack: Array<{ tag: string; kind: DdKind | null; children: DdNode[] }> = [{ tag: '', kind: null, children: root }];
  const push = (n: DdNode) => stack[stack.length - 1]!.children.push(n);

  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*?(\/?)>|([^<]+)|</g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m[4] !== undefined) {
      const text = decode(m[4]);
      if (text) push(text);
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      if (tag === 'br') push({ tag: 'br' });
      else if (m[1] === '/') {
        // Fermeture : on remonte jusqu'à la balise ouvrante correspondante (si elle existe).
        const at = stack.map((s) => s.tag).lastIndexOf(tag);
        while (at > 0 && stack.length > at) {
          const done = stack.pop()!;
          if (done.kind) stack[stack.length - 1]!.children.push({ tag: 'span', kind: done.kind, children: done.children });
          else stack[stack.length - 1]!.children.push(...done.children);
        }
      } else if (!m[3]) {
        stack.push({ tag, kind: KIND_BY_TAG[tag] ?? null, children: [] });
      }
    }
  }
  // (voir `tidy` plus bas)
  // Balises jamais refermées : on referme tout.
  while (stack.length > 1) {
    const done = stack.pop()!;
    if (done.kind) stack[stack.length - 1]!.children.push({ tag: 'span', kind: done.kind, children: done.children });
    else stack[stack.length - 1]!.children.push(...done.children);
  }
  return tidy(root);
}

/** Supprime les sauts de ligne en tête/en queue et fusionne les sauts de ligne consécutifs (les descriptions Riot en empilent 2 ou 3). */
function tidy(nodes: DdNode[]): DdNode[] {
  const out: DdNode[] = [];
  for (const n of nodes) {
    const node: DdNode = typeof n === 'string' || n.tag === 'br' ? n : { ...n, children: tidy(n.children) };
    const isBr = typeof node !== 'string' && node.tag === 'br';
    const last = out[out.length - 1];
    if (isBr && (out.length === 0 || (last !== undefined && typeof last !== 'string' && last.tag === 'br'))) continue;
    out.push(node);
  }
  while (out.length > 0) {
    const last = out[out.length - 1]!;
    if (typeof last !== 'string' && last.tag === 'br') out.pop();
    else break;
  }
  return out;
}

/** Texte brut (sans mise en forme), utile pour les `title` et les tests. */
export function ddText(nodes: DdNode[]): string {
  return nodes.map((n) => (typeof n === 'string' ? n : n.tag === 'br' ? '\n' : ddText(n.children))).join('');
}
