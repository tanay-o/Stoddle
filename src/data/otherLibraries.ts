// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Asking Inventaire, the German National Library and the National Library of France (2026-12-30).
 * Only `bookLookup.ts` uses this, and only once Open Library has answered that it doesn't know a
 * book, or the reader taps Look in other libraries. Each gets an ISBN, or a title and author, or
 * the words typed in Search, and nothing else. Nothing goes before the reader was told
 * (`setOtherLibraries`). One that is slow, busy or down is passed over.
 */
import { ISBN_BATCH_SIZE, matchesBook } from '../domain/bookLookup';
import { toIsbn13 } from '../domain/isbn';
import {
  LIBRARY_HOSTS,
  LIBRARY_PACE_MS,
  LIBRARY_REST_MS,
  catalogueUrl,
  inventaireBooksUrl,
  inventaireCoverUrl,
  inventaireSearchUrl,
  librariesFor,
  parseCatalogue,
  parseInventaireBooks,
  parseInventaireSearch,
  takeTurns,
} from '../domain/otherLibraries';
import type { LibraryHit, LibrarySource } from '../domain/otherLibraries';
import { USER_AGENT, dataUri } from './lookupHttp';

const TIMEOUT_MS = 10_000;
/** Far more than any answer asked for here, so a wrong one can't fill the memory. */
const MOST_LETTERS = 2_000_000;
const MAX_COVER_BYTES = 400_000;

let allowed: () => boolean = () => false;
let toJpeg: (image: string) => string | null = () => null;

/** Whether they may be asked now, and how a WebP picture becomes a JPEG, which circles and loans take. */
export function setOtherLibraries(
  may: () => boolean,
  convert: (image: string) => string | null = () => null,
): void {
  allowed = may;
  toJpeg = convert;
}
export const mayAskOthers = (): boolean => allowed();

let paceMs = LIBRARY_PACE_MS;
const nextAt: Record<LibrarySource, number> = { inventaire: 0, dnb: 0, bnf: 0 };
const restUntil: Record<LibrarySource, number> = {
  inventaire: 0,
  dnb: 0,
  bnf: 0,
};

/** Tests only: the time between requests; it also forgets every rest and answer. */
export function setLibraryPace(ms: number): void {
  paceMs = ms;
  for (const one of ['inventaire', 'dnb', 'bnf'] as const) {
    nextAt[one] = 0;
    restUntil[one] = 0;
  }
  lately.clear();
}

/** One request, in its turn. Throws when there is no answer from that library. */
async function get<T>(
  library: LibrarySource,
  url: string,
  accept: string,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  const now = Date.now();
  if (now < restUntil[library]) throw new Error(`${library} is resting`);
  const at = Math.max(now, nextAt[library]);
  nextAt[library] = at + paceMs;
  if (at > now) await new Promise<void>(go => setTimeout(go, at - now));
  if (!allowed()) throw new Error('not allowed');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: accept, 'User-Agent': USER_AGENT },
      credentials: 'omit',
      signal: controller.signal,
    });
    if ([403, 429, 503].includes(response.status))
      restUntil[library] = Date.now() + LIBRARY_REST_MS;
    if (!response.ok) throw new Error(`${library} answered ${response.status}`);
    if (response.url && !response.url.startsWith(LIBRARY_HOSTS[library]))
      throw new Error(`${library}'s answer came from elsewhere`);
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}

async function textOf(response: Response): Promise<string> {
  const text = await response.text();
  if (text.length > MOST_LETTERS) throw new Error('far too long an answer');
  return text;
}
const jsonOf = async (response: Response): Promise<unknown> =>
  JSON.parse(await textOf(response));

async function inventaireBooks(
  uris: readonly string[],
): Promise<Record<string, LibraryHit>> {
  const url = inventaireBooksUrl(uris);
  return url
    ? get('inventaire', url, 'application/json', async response =>
        parseInventaireBooks(await jsonOf(response), uris),
      )
    : {};
}

async function inventaireWords(words: string): Promise<LibraryHit[]> {
  const url = inventaireSearchUrl(words);
  if (!url) return [];
  const works = await get('inventaire', url, 'application/json', async answer =>
    parseInventaireSearch(await jsonOf(answer)),
  );
  const books = await inventaireBooks(works);
  return works.flatMap(uri => (books[uri] ? [books[uri]] : []));
}

function catalogue(
  library: 'dnb' | 'bnf',
  ask: { isbn: string } | { words: string },
): Promise<LibraryHit[]> {
  const url = catalogueUrl(library, ask);
  return url
    ? get(library, url, 'application/xml', async response =>
        parseCatalogue(await textOf(response), library),
      )
    : Promise.resolve([]);
}

/** What was asked lately, so a scan and the details after it send one request, not two. */
const lately = new Map<string, LibraryHit | null>();
const KEPT = 40;
function keep(key: string, hit: LibraryHit | null): LibraryHit | null {
  lately.delete(key);
  lately.set(key, hit);
  if (lately.size > KEPT) lately.delete(lately.keys().next().value!);
  return hit;
}

/** The book with this ISBN, from the first library that knows it, or null. */
export async function libraryBookByIsbn(
  isbn: string,
): Promise<LibraryHit | null> {
  const digits = toIsbn13(isbn);
  if (!digits || !allowed()) return null;
  const kept = lately.get(digits);
  if (kept !== undefined) return kept;
  let all = true;
  for (const library of librariesFor(digits)) {
    try {
      const hit =
        library === 'inventaire'
          ? (await inventaireBooks([`isbn:${digits}`]))[`isbn:${digits}`]
          : (await catalogue(library, { isbn: digits }))[0];
      if (hit) return keep(digits, hit);
    } catch (error) {
      all = false;
      console.warn('[libraries]', error);
    }
  }
  // Only a real "not known" is remembered.
  return all ? keep(digits, null) : null;
}

/** Inventaire's books for many ISBNs, by the ISBN as given: imports, in the background. */
export async function libraryBooksByIsbn(
  isbns: readonly string[],
): Promise<Record<string, LibraryHit>> {
  const found: Record<string, LibraryHit> = {};
  if (!allowed()) return found;
  const known = isbns.flatMap(isbn => {
    const digits = toIsbn13(isbn);
    return digits ? [{ isbn, uri: `isbn:${digits}` }] : [];
  });
  for (let i = 0; i < known.length; i += ISBN_BATCH_SIZE) {
    const batch = known.slice(i, i + ISBN_BATCH_SIZE);
    try {
      const books = await inventaireBooks(batch.map(one => one.uri));
      for (const { isbn, uri } of batch)
        if (books[uri]) found[isbn] = books[uri];
    } catch (error) {
      console.warn('[libraries]', error);
      break;
    }
  }
  return found;
}

/**
 * The books that are this one, by its title and author: the first library with any. In the
 * background only Inventaire is asked.
 */
export async function libraryBooksByTitle(
  title: string,
  author: string,
  background = false,
): Promise<LibraryHit[]> {
  if (!allowed() || !title.trim()) return [];
  const words = `${title} ${author}`;
  const asks = [
    () => inventaireWords(words),
    ...(background
      ? []
      : [() => catalogue('dnb', { words }), () => catalogue('bnf', { words })]),
  ];
  for (const ask of asks) {
    try {
      const right = (await ask()).filter(hit =>
        matchesBook(hit, title, author),
      );
      if (right.length > 0) return right;
    } catch (error) {
      console.warn('[libraries]', error);
    }
  }
  return [];
}

/** Search in all three at once. Throws only when none of them answered. */
export async function searchLibraries(words: string): Promise<LibraryHit[]> {
  if (!allowed()) return [];
  const isbn = toIsbn13(words);
  if (isbn) {
    const hit = await libraryBookByIsbn(isbn);
    return hit ? [hit] : [];
  }
  const answers = await Promise.allSettled([
    catalogue('dnb', { words }),
    catalogue('bnf', { words }),
    inventaireWords(words),
  ]);
  if (answers.every(one => one.status === 'rejected'))
    throw (answers[0] as PromiseRejectedResult).reason;
  return takeTurns(
    answers.map(one => (one.status === 'fulfilled' ? one.value : [])),
  );
}

/**
 * A cover from Inventaire, as a JPEG or PNG `data:` URI (user's decision 2026-12-30), or null. Its
 * bytes say what it is: it calls every picture WebP.
 */
export async function libraryCover(hash: string): Promise<string | null> {
  const url = inventaireCoverUrl(hash);
  if (!url || !allowed()) return null;
  return get('inventaire', url, 'image/*', async response => {
    const blob = await response.blob();
    if (blob.size === 0 || blob.size > MAX_COVER_BYTES) return null;
    const uri = await dataUri(blob);
    const body = uri.slice(uri.indexOf(';base64,') + ';base64,'.length);
    if (body.startsWith('/9j/')) return `data:image/jpeg;base64,${body}`;
    if (body.startsWith('iVBOR')) return `data:image/png;base64,${body}`;
    return body.startsWith('UklGR')
      ? toJpeg(`data:image/webp;base64,${body}`)
      : null;
  });
}

/** The cover of this very book there, by its ISBN, else by its title and author; null for none. */
export async function libraryCoverFor(
  book: { isbn: string | null; title: string; author: string },
  background = false,
): Promise<string | null> {
  if (!allowed()) return null;
  try {
    const byIsbn = book.isbn
      ? (await libraryBooksByIsbn([book.isbn]))[book.isbn]
      : undefined;
    const hashes = byIsbn?.coverHash
      ? [byIsbn.coverHash]
      : (
          await libraryBooksByTitle(book.title, book.author, background)
        ).flatMap(hit => hit.coverHash ?? []);
    return hashes[0] ? await libraryCover(hashes[0]) : null;
  } catch (error) {
    console.warn('[libraries]', error);
    return null;
  }
}
