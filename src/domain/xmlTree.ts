// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A small, forgiving reader for XML and HTML text (2026-12-15): enough to find books in a file
 * someone imports and the rows of an Excel sheet. It doesn't check the markup: a stray closing
 * tag is skipped and an unclosed one ends with its parent. Pure: no I/O.
 */

export interface XmlNode {
  /** Lower case, without a namespace prefix (`x:row` is `row`). */
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  /** Text and child elements in the order they came, for `textOf`. */
  content: (string | XmlNode)[];
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** `&amp;`, `&#39;`, `&#x2014;` and the other common entities as the characters they stand for. */
export function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, code: string) => {
      if (code[0] === '#') {
        const hex = code[1] === 'x' || code[1] === 'X';
        const n = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff
          ? String.fromCodePoint(n)
          : whole;
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    },
  );
}

/** HTML elements that never have a closing tag. */
const VOID = new Set([
  'br',
  'hr',
  'img',
  'meta',
  'link',
  'input',
  'col',
  'area',
  'base',
  'wbr',
  'source',
]);
/** HTML elements whose text is code, not content. */
const RAW = new Set(['script', 'style']);

const localName = (name: string) => name.replace(/^.*:/, '').toLowerCase();

function attrsOf(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    attrs[localName(match[1])] = decodeEntities(
      match[2] ?? match[3] ?? match[4] ?? '',
    );
  }
  return attrs;
}

const TOKEN =
  /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<[!?][^>]*>|<\/\s*([^\s>]+)\s*>|<([A-Za-z_][^\s/>]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;

/** The document as a tree under a root named `#root`. */
export function parseXml(text: string): XmlNode {
  const root: XmlNode = { name: '#root', attrs: {}, children: [], content: [] };
  const stack: XmlNode[] = [root];
  const pattern = new RegExp(TOKEN.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const top = stack[stack.length - 1];
    const [, cdata, closing, opening, attrs, selfClosing, plain] = match;
    if (cdata !== undefined) top.content.push(cdata);
    else if (closing !== undefined) {
      const name = localName(closing);
      // Close the nearest open element of that name; a closing tag with none open is skipped.
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
    } else if (opening !== undefined) {
      const node: XmlNode = {
        name: localName(opening),
        attrs: attrsOf(attrs ?? ''),
        children: [],
        content: [],
      };
      top.children.push(node);
      top.content.push(node);
      if (selfClosing || VOID.has(node.name)) continue;
      if (RAW.has(node.name)) {
        // Skip to its closing tag: what's inside isn't markup.
        const end = text
          .toLowerCase()
          .indexOf(`</${node.name}`, pattern.lastIndex);
        pattern.lastIndex = end < 0 ? text.length : end;
        continue;
      }
      stack.push(node);
    } else if (plain !== undefined) top.content.push(decodeEntities(plain));
  }
  return root;
}

/** All the text inside a node, in order. */
export function textOf(node: XmlNode): string {
  return node.content
    .map(part => (typeof part === 'string' ? part : textOf(part)))
    .join('');
}

/** Every element under `node` (itself not included) named `name`, in document order. */
export function descendants(node: XmlNode, name: string): XmlNode[] {
  const found: XmlNode[] = [];
  const walk = (at: XmlNode) => {
    for (const child of at.children) {
      if (child.name === name) found.push(child);
      walk(child);
    }
  };
  walk(node);
  return found;
}
