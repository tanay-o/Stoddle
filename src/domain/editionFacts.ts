// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is known about the reader's own edition (2026-12-30): who published it and when, its
 * language, format and printed size, its translator and original title, and the series it is in.
 * Read from Open Library's record of one ISBN. Catalogues are uneven, so each part stands alone and
 * what can't be read is left out.
 */
import { isObject } from './docJson';

/** A book's printed size in centimetres. */
export interface PrintedSize {
  height: number;
  /** Null where a library gives the height only. */
  width: number | null;
  thickness: number | null;
}

/** The libraries asked after Open Library (`domain/otherLibraries.ts`). */
export type LibrarySource = 'inventaire' | 'dnb' | 'bnf';
const SOURCES: readonly LibrarySource[] = ['inventaire', 'dnb', 'bnf'];

export interface EditionFacts {
  publisher: string | null;
  year: string | null;
  /** An Open Library language code, like `eng`. */
  language: string | null;
  /** "Paperback", as the catalogue says it. */
  format: string | null;
  size: PrintedSize | null;
  translator: string | null;
  originalTitle: string | null;
  /** The library it came from, when that isn't Open Library. */
  source?: LibrarySource;
}

export interface Series {
  name: string;
  /** "3", or "2.5" for a story in between. Null when only the series is known. */
  number: string | null;
}

export const NO_FACTS: EditionFacts = {
  publisher: null,
  year: null,
  language: null,
  format: null,
  size: null,
  translator: null,
  originalTitle: null,
};

const LONGEST = 200;

function text(value: unknown, longest = LONGEST): string | null {
  if (typeof value !== 'string') return null;
  const t = value.replace(/\s+/g, ' ').trim();
  return t === '' ? null : t.slice(0, longest);
}
const texts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.map(v => text(v)).filter((v): v is string => v !== null)
    : [];

const CM: [RegExp, number][] = [
  [/\b(mm|millimet(?:er|re)s?)\b/i, 0.1],
  [/\b(cm|centimet(?:er|re)s?)\b/i, 1],
  [/\b(in|inch|inches)\b|["”]/i, 2.54],
];
/** No book is smaller or larger than this, in centimetres. */
const SMALLEST = 4;
const LARGEST = 60;

/**
 * "17.5 x 10.6 x 2.9 centimeters", "7.8 x 5.1 x 0.8 inches" or a library's "28 cm". The order
 * varies between catalogues, so the longest side is taken as the height and the shortest as the
 * thickness.
 */
export function parseSize(value: unknown): PrintedSize | null {
  const said = text(value);
  if (!said) return null;
  const unit = CM.find(([name]) => name.test(said));
  if (!unit) return null;
  const sides = (said.match(/\d+(?:[.,]\d+)?/g) ?? [])
    .slice(0, 3)
    .map(n => Math.round(Number(n.replace(',', '.')) * unit[1] * 10) / 10)
    .sort((a, b) => b - a);
  const [height, width = null, thickness = null] = sides;
  if (height === undefined || height < SMALLEST || height > LARGEST)
    return null;
  if (width !== null && width < SMALLEST)
    return { height, width: null, thickness: null };
  return {
    height,
    width,
    thickness: thickness !== null && thickness > 0 ? thickness : null,
  };
}

/** The year in "May 15, 1987", "1987" or "c1987". */
export function yearIn(value: unknown): string | null {
  const said = typeof value === 'number' ? String(value) : text(value);
  return /(?<!\d)(1[4-9]\d\d|20\d\d)(?!\d)/.exec(said ?? '')?.[1] ?? null;
}

/** "Richard Zenith (Editor, Translator)" and `{ role: 'Translator', name }`. */
function translatorOf(record: Record<string, unknown>): string | null {
  const names: string[] = [];
  for (const one of Array.isArray(record.contributors)
    ? record.contributors
    : [])
    if (isObject(one) && /translat/i.test(String(one.role ?? ''))) {
      const name = text(one.name);
      if (name) names.push(name);
    }
  if (names.length === 0)
    for (const said of texts(record.contributions)) {
      const m = /^(.*?)[\s,]*\([^)]*translat[^)]*\)/i.exec(said);
      if (m?.[1]) names.push(m[1].trim());
    }
  if (names.length === 0) {
    const by = /translated (?:from [^;.]*? )?by ([^;.,[\]()]+)/i.exec(
      text(record.by_statement, 400) ?? '',
    );
    if (by) names.push(by[1]!.trim());
  }
  return names.length > 0
    ? [...new Set(names)].slice(0, 2).join(' and ')
    : null;
}

/** "Dune (3)", "Earthsea Cycle: Book 1", "Discworld ; 12". Without a number it is often only a publisher's line. */
export function seriesIn(value: unknown): Series | null {
  for (const said of texts(value)) {
    const m =
      /^(.*?)[\s,;:(#–—-]+(?:(?:book|bk|vol|volume|no|number|part)\b\.?\s*#?\s*)?(\d{1,3}(?:\.\d)?)\)?$/i.exec(
        said,
      );
    const name = m?.[1]?.trim();
    if (m && name) return { name, number: String(Number(m[2])) };
  }
  return null;
}

const FORMATS_SAID: [RegExp, string][] = [
  [/mass.?market/i, 'Paperback, pocket size'],
  [
    /trade paper|paper\s?back|softcover|soft cover|taschenbuch|broch|brosch/i,
    'Paperback',
  ],
  [/hard\s?(cover|back)|gebunden|festeinband|reli/i, 'Hardcover'],
  [/library binding/i, 'Hardcover, library binding'],
  [/board|pappbilderbuch/i, 'Board book'],
  [/spiral/i, 'Spiral bound'],
];

/** The format in the reader's words; one not known here as the catalogue has it. */
export function formatOf(value: unknown): string | null {
  const said = text(value, 40);
  if (!said || /^(unknown( binding)?|other|book|print)$/i.test(said))
    return null;
  const known = FORMATS_SAID.find(([is]) => is.test(said));
  return known
    ? known[1]
    : said.charAt(0).toUpperCase() + said.slice(1).toLowerCase();
}

/** The one record Open Library has for an ISBN. */
export function openLibraryEditionUrl(isbn: string | null): string | null {
  const digits = isbn?.replace(/[^0-9X]/gi, '').toUpperCase() ?? '';
  return /^(\d{9}[\dX]|\d{13})$/.test(digits)
    ? `https://openlibrary.org/isbn/${digits}.json`
    : null;
}

/** What that record says, and whether it says the book is a translation. */
export function parseEdition(
  json: unknown,
): { facts: EditionFacts; series: Series | null; translated: boolean } | null {
  if (!isObject(json)) return null;
  const languages = Array.isArray(json.languages) ? json.languages : [];
  const only: unknown = languages.length === 1 ? languages[0] : null;
  const translator = translatorOf(json);
  const originalTitle = text(json.translation_of);
  return {
    facts: {
      publisher: texts(json.publishers)[0] ?? null,
      year: yearIn(json.publish_date),
      language:
        isObject(only) && typeof only.key === 'string'
          ? /^\/languages\/([a-z]{3})$/.exec(only.key)?.[1] ?? null
          : null,
      format: formatOf(json.physical_format),
      size: parseSize(json.physical_dimensions),
      translator,
      originalTitle,
    },
    series: seriesIn(json.series),
    translated:
      translator !== null ||
      originalTitle !== null ||
      (Array.isArray(json.translated_from) && json.translated_from.length > 0),
  };
}

/** The series a search answer names. */
export function seriesOfDoc(doc: Record<string, unknown>): Series | null {
  const name = texts(doc.series_name)[0];
  if (!name) return null;
  const number = /^\d{1,3}(\.\d)?$/.exec(texts(doc.series_position)[0] ?? '');
  return { name, number: number ? number[0] : null };
}

export const hasFacts = (facts: EditionFacts | null | undefined): boolean =>
  facts != null && Object.values(facts).some(v => v !== null);

const cm = (n: number) => String(Math.round(n * 10) / 10);

/** "17.5 × 10.6 cm", or "28 cm tall" when only the height is known. */
export function sizeLine(size: PrintedSize | null): string | null {
  if (!size) return null;
  return size.width === null
    ? `${cm(size.height)} cm tall`
    : `${cm(size.height)} × ${cm(size.width)} cm`;
}

/** The shape of the 3D book: its width and thickness for each part of its height; 0 where not known. */
export interface BookShape {
  wide: number;
  thick: number;
}
export const NO_SHAPE: BookShape = { wide: 0, thick: 0 };

/** Shapes past these are taken for a mistake in the catalogue, or a book the pages can't be drawn on. */
const NARROWEST = 0.54;
const WIDEST = 0.88;
const THICKEST = 0.4;

export function shapeOf(size: PrintedSize | null | undefined): BookShape {
  if (!size || size.width === null) return NO_SHAPE;
  const wide = size.width / size.height;
  if (wide < NARROWEST || wide > WIDEST) return NO_SHAPE;
  const thick = (size.thickness ?? 0) / size.height;
  return { wide, thick: thick <= THICKEST ? thick : 0 };
}

const str = (v: unknown) => text(v);
const side = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= LARGEST
    ? v
    : null;

/** Facts read back from the phone's database or an export file; undefined when they were never asked for. */
export function readFacts(value: unknown): EditionFacts | undefined {
  if (!isObject(value)) return undefined;
  const size = isObject(value.size) ? value.size : null;
  const height = size ? side(size.height) : null;
  const source = SOURCES.find(one => one === value.source);
  return {
    publisher: str(value.publisher),
    year: yearIn(value.year),
    language:
      typeof value.language === 'string' && /^[a-z]{3}$/.test(value.language)
        ? value.language
        : null,
    format: str(value.format),
    size:
      size && height !== null
        ? { height, width: side(size.width), thickness: side(size.thickness) }
        : null,
    translator: str(value.translator),
    originalTitle: str(value.originalTitle),
    ...(source ? { source } : {}),
  };
}

export function readSeries(value: unknown): Series | null {
  if (!isObject(value)) return null;
  const name = str(value.name);
  return name ? { name, number: str(value.number) } : null;
}
