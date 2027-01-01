// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The libraries asked when Open Library doesn't know a book (2026-12-30, user's decision):
 * Inventaire, the German National Library (DNB) and the National Library of France (BnF). What is
 * asked and how their answers read; the requests live in `data/otherLibraries.ts`.
 */
import type { FoundBook, SearchHit } from './bookLookup';
import { isObject } from './docJson';
import { NO_FACTS, formatOf, parseSize, yearIn } from './editionFacts';
import type { EditionFacts, LibrarySource } from './editionFacts';
import { toIsbn13 } from './isbn';
import { descendants, parseXml, textOf } from './xmlTree';
import type { XmlNode } from './xmlTree';

export type { LibrarySource } from './editionFacts';

export const LIBRARY_NAMES: Record<LibrarySource | 'openLibrary', string> = {
  openLibrary: 'Open Library',
  inventaire: 'Inventaire',
  dnb: 'German National Library',
  bnf: 'National Library of France',
};

/** Where each may be asked: an answer from anywhere else, such as a Wi-Fi sign-in page, is none. */
export const LIBRARY_HOSTS: Record<LibrarySource, string> = {
  inventaire: 'https://inventaire.io/',
  dnb: 'https://services.dnb.de/',
  bnf: 'https://catalogue.bnf.fr/',
};

/** The least time between two requests to one of them. */
export const LIBRARY_PACE_MS = 1000;
/** How long one is left alone after it said it was busy, or refused. */
export const LIBRARY_REST_MS = 10 * 60_000;
/** How many books of each are read. */
const MOST = 5;

/** A book one of them knows, as a result of Search. */
export interface LibraryHit extends SearchHit {
  source: LibrarySource;
  facts: EditionFacts;
}

/** Which are asked about an ISBN, one after another. The national ones know their own country's. */
export function librariesFor(isbn: string): LibrarySource[] {
  const digits = toIsbn13(isbn);
  if (!digits) return [];
  if (digits.startsWith('9783')) return ['inventaire', 'dnb'];
  return /^(9782|97910)/.test(digits) ? ['inventaire', 'bnf'] : ['inventaire'];
}

/** Letters and digits only: quotes, brackets and signs mean something to these searches. */
const wordsOf = (text: string): string[] =>
  text
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 12);

const query = (parts: Record<string, string | number>): string =>
  Object.entries(parts)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');

// Inventaire

const ENTITY = /^(wd:Q\d{1,12}|inv:[0-9a-f]{32}|isbn:\d{13})$/;
const IMAGE = /^\/img\/entities\/([0-9a-f]{40})$/;

/** Books by their ISBNs or their names there, with their works, authors and publishers. */
export function inventaireBooksUrl(uris: readonly string[]): string | null {
  const known = uris.filter(uri => ENTITY.test(uri));
  if (known.length === 0) return null;
  return `${LIBRARY_HOSTS.inventaire}api/entities/by-uris?${query({
    uris: known.join('|'),
    relatives: 'wdt:P629|wdt:P50|wdt:P123',
    attributes: 'labels|claims|image',
    lang: 'en',
  })}`;
}

export function inventaireSearchUrl(words: string): string | null {
  const said = wordsOf(words);
  return said.length === 0
    ? null
    : `${LIBRARY_HOSTS.inventaire}api/search?${query({
        types: 'works',
        search: said.join(' '),
        lang: 'en',
        limit: MOST,
      })}`;
}

/** The works its search found, by name, best first. */
export function parseInventaireSearch(json: unknown): string[] {
  if (!isObject(json) || !Array.isArray(json.results)) return [];
  return json.results
    .map(one => (isObject(one) && typeof one.uri === 'string' ? one.uri : ''))
    .filter(uri => ENTITY.test(uri))
    .slice(0, MOST);
}

/** A cover there, by the hash that names it. */
export function inventaireCoverUrl(hash: string): string | null {
  return /^[0-9a-f]{40}$/.test(hash)
    ? `${LIBRARY_HOSTS.inventaire}img/entities/300x500/${hash}`
    : null;
}

const INVENTAIRE_LANGUAGES: Record<string, string> = {
  Q1860: 'eng',
  Q150: 'fre',
  Q188: 'ger',
  Q1321: 'spa',
  Q652: 'ita',
  Q5146: 'por',
  Q7411: 'dut',
  Q7737: 'rus',
  Q1568: 'hin',
  Q1571: 'mar',
  Q9610: 'ben',
  Q5885: 'tam',
  Q8097: 'tel',
};

type Entity = Record<string, unknown>;

/**
 * The books in an answer to `inventaireBooksUrl`, by what was asked for (`isbn:978…` or a work).
 * An edition takes its author from its work.
 */
export function parseInventaireBooks(
  json: unknown,
  uris: readonly string[],
): Record<string, LibraryHit> {
  if (!isObject(json) || !isObject(json.entities)) return {};
  const all = json.entities as Record<string, unknown>;
  const moved = isObject(json.redirects) ? json.redirects : {};
  const at = (uri: unknown): Entity | null => {
    const one = typeof uri === 'string' ? all[String(moved[uri] ?? uri)] : null;
    return isObject(one) ? one : null;
  };
  const claims = (e: Entity | null, name: string): unknown[] => {
    const list = e && isObject(e.claims) ? e.claims[name] : null;
    return Array.isArray(list) ? list : [];
  };
  const label = (e: Entity | null): string => {
    const labels = e && isObject(e.labels) ? e.labels : {};
    const said =
      labels.en ?? labels.mul ?? labels.fromclaims ?? Object.values(labels)[0];
    return typeof said === 'string' ? said.trim() : '';
  };
  const coverOf = (e: Entity | null): string | undefined => {
    const url = e && isObject(e.image) ? e.image.url : null;
    return typeof url === 'string' ? IMAGE.exec(url)?.[1] : undefined;
  };
  const found: Record<string, LibraryHit> = {};
  for (const uri of uris) {
    const book = at(uri);
    if (!book) continue;
    const work = at(claims(book, 'wdt:P629')[0]) ?? book;
    const said = claims(book, 'wdt:P1476')[0];
    const title = (typeof said === 'string' && said.trim()) || label(book);
    if (!title) continue;
    const pages = claims(book, 'wdt:P1104')[0];
    const isbn = toIsbn13(String(claims(book, 'wdt:P212')[0] ?? ''));
    const year = yearIn(String(claims(book, 'wdt:P577')[0] ?? ''));
    const coverHash = coverOf(book) ?? coverOf(work);
    found[uri] = {
      title: title.replace(/ \([^)]*edition\)$/i, ''),
      author: claims(work, 'wdt:P50')
        .slice(0, 3)
        .map(who => label(at(who)))
        .filter(Boolean)
        .join(', '),
      totalPages:
        typeof pages === 'number' && Number.isInteger(pages) && pages > 0
          ? pages
          : null,
      coverId: null,
      ...(coverHash ? { coverHash } : {}),
      workId: null,
      year,
      ...(isbn ? { isbn } : {}),
      source: 'inventaire',
      facts: {
        ...NO_FACTS,
        // A work has no publisher of its own, nor a year that is this edition's.
        ...(book === work
          ? {}
          : {
              publisher: label(at(claims(book, 'wdt:P123')[0])) || null,
              year,
              language:
                INVENTAIRE_LANGUAGES[
                  String(claims(book, 'wdt:P407')[0] ?? '').replace('wd:', '')
                ] ?? null,
            }),
        source: 'inventaire',
      },
    };
  }
  return found;
}

// The national libraries, which answer alike.

/** What a national library is asked: an ISBN, or words found anywhere in a book's record. */
export function catalogueUrl(
  library: 'dnb' | 'bnf',
  ask: { isbn: string } | { words: string },
): string | null {
  const isbn = 'isbn' in ask ? toIsbn13(ask.isbn) : null;
  const words = 'words' in ask ? wordsOf(ask.words) : [];
  if (!isbn && words.length === 0) return null;
  if (library === 'dnb')
    return `${LIBRARY_HOSTS.dnb}sru/dnb?${query({
      version: '1.1',
      operation: 'searchRetrieve',
      query: isbn
        ? `isbn=${isbn}`
        : `${words.map(word => `WOE=${word}`).join(' and ')} and mat=books`,
      recordSchema: 'oai_dc',
      maximumRecords: MOST,
    })}`;
  return `${LIBRARY_HOSTS.bnf}api/SRU?${query({
    version: '1.2',
    operation: 'searchRetrieve',
    query: isbn
      ? `bib.isbn adj "${isbn}"`
      : `bib.anywhere all "${words.join(' ')}" and bib.doctype any "a"`,
    recordSchema: 'dublincore',
    maximumRecords: MOST,
  })}`;
}

/** "Janosch erzählt Grimms Märchen : 50 ausgew. Märchen / mit Zeichn. …" as the book's own title. */
export function catalogueTitle(said: string): string {
  const title = said
    .replace(/[\u0098\u009c¬]/g, '')
    .split(/ \/ | : | ; /)[0]!
    .replace(/\s*\[[^\]]{4,}\]\s*$/, '')
    .replace(/[[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return title.replace(/[.,:]$/, '');
}

/** "Spyri, Johanna [Verfasser]" and "Grimm, Jacob (1785-1863). Auteur du texte", by what they did. */
function personIn(said: string): { name: string; role: string } {
  const role =
    /\[([^\]]+)\]/.exec(said)?.[1] ?? /\.\s+([^.]+)$/.exec(said)?.[1] ?? '';
  const name = said
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(role ? `. ${role}` : /$^/, '')
    .trim()
    .replace(/\.$/, '');
  const [last, first, ...more] = name.split(',').map(part => part.trim());
  return {
    name: first && more.length === 0 ? `${first} ${last}` : name,
    role: role.toLowerCase(),
  };
}

const WROTE = /^$|verfasser(?! eines)|auteur du texte|autrice|autor|composer/;
const TRANSLATED = /übersetz|traduct|translat/;
/** Not a book to hold: a disc, a file, a film. */
const NOT_A_BOOK = /\b(CDs?|DVD|Online-Ressource|MP3|Blu-ray|disque|cass\.)\b/i;

function bookOf(record: XmlNode, source: 'dnb' | 'bnf'): LibraryHit | null {
  const all = (name: string) =>
    descendants(record, name)
      .map(node => textOf(node).replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  const title = catalogueTitle(all('title')[0] ?? '');
  const size = all('format').join(' ; ');
  if (!title || NOT_A_BOOK.test(size)) return null;
  const people = [...all('creator'), ...all('contributor')].map(personIn);
  const named = (role: RegExp) => [
    ...new Set(people.filter(p => role.test(p.role)).map(p => p.name)),
  ];
  const identifiers = all('identifier');
  const isbn =
    identifiers
      .flatMap(said => said.match(/97[89][\d-]{10,14}/g) ?? [])
      .map(toIsbn13)
      .find(one => one !== null) ?? undefined;
  const place = all('publisher')[0] ?? '';
  const publisher =
    (source === 'dnb'
      ? place.split(' : ').pop()!
      : place.replace(/\s*\([^)]*\)/g, '')
    )
      .replace(/[[\]]/g, '')
      .trim() || null;
  const pages = /(\d{1,5})\]?\s*(?:S\.|Seiten|p\.|pages)/.exec(size)?.[1];
  const year = yearIn(all('date')[0]);
  const language = all('language')[0] ?? '';
  const printed = size
    .split(';')
    .map(part => parseSize(part))
    .find(one => one !== null);
  return {
    title,
    author: named(WROTE).slice(0, 3).join(', '),
    totalPages: pages ? Number(pages) : null,
    coverId: null,
    workId: null,
    year,
    ...(isbn ? { isbn } : {}),
    source,
    facts: {
      publisher,
      year,
      language: /^[a-z]{3}$/.test(language) ? language : null,
      format:
        identifiers
          .map(said =>
            /festeinband|gebunden|broschiert|taschenbuch|pappbilderbuch/i.exec(
              said,
            ),
          )
          .map(found => (found ? formatOf(found[0]) : null))
          .find(one => one !== null) ?? null,
      size: printed ?? null,
      translator: named(TRANSLATED).slice(0, 2).join(' and ') || null,
      originalTitle: null,
      source,
    },
  };
}

export function parseCatalogue(
  xml: string,
  source: 'dnb' | 'bnf',
): LibraryHit[] {
  return descendants(parseXml(xml), 'dc')
    .map(record => bookOf(record, source))
    .filter((book): book is LibraryHit => book !== null)
    .slice(0, MOST);
}

/** The first book of each library in turn, then the second: none of them fills the list alone. */
export function takeTurns<T>(lists: readonly (readonly T[])[]): T[] {
  const longest = Math.max(0, ...lists.map(list => list.length));
  return Array.from({ length: longest }, (_, i) =>
    lists.flatMap(list => (i < list.length ? [list[i]!] : [])),
  ).flat();
}

/** Whether a book found came from one of these rather than Open Library. */
export const sourceOf = (book: FoundBook): LibrarySource | null =>
  (book as Partial<LibraryHit>).source ?? null;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * "Details from the National Library of France, 30 December 2026.": BnF's licence asks for the
 * source and the day it was read; the others are thanked the same way.
 */
export function sourceLine(source: LibrarySource, date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const name = LIBRARY_NAMES[source];
  return `Details from ${
    source === 'inventaire' ? '' : 'the '
  }${name}, ${day} ${MONTHS[(month ?? 1) - 1]} ${year}.`;
}
