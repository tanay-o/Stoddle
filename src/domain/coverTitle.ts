// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The title and author on a photographed front cover (2026-12-30), for a book whose barcode Open
 * Library doesn't know. Works on the lines the phone read (`native/pageText.ts`). A guess the
 * reader checks: some covers print the author bigger than the title.
 */
import { thickness } from './pageText';
import type { PageLine } from './pageText';

/** Lines read with less than this say nothing. */
const LEAST_SURE = 0.4;
/** Below this a line counts for less than its size. */
const SURE = 0.7;
const UNSURE_WEIGHT = 0.7;
/** The title's other lines are at least this big beside its biggest; its small words may be less. */
const TITLE_SIZE = 0.5;
const SMALL_WORD_SIZE = 0.3;
/** How far apart two lines of one title are at most, in the size of the bigger. */
const TITLE_GAP = 1.3;
/** A name's parts are closer in size than a title's lines. */
const AUTHOR_SIZE = 0.65;

const SMALL_WORDS =
  /^(a|an|the|of|and|in|on|to|for|or|by|from|with|at|la|le|de|der|die|das)$/i;
/** What covers say about a book, or sell it with. */
const ABOUT =
  /\b(edition|bestsell\w*|novel|stories|introduction|foreword|afterword|translated|classics?|winner|prize|author of|prelude|copy|press|publishe\w*|verlag|note|series|book \d+)\b|["“”‘]|\.\.\./i;

const letters = (text: string) => text.replace(/[^\p{L}]/gu, '');
const loud = (text: string) =>
  /[A-Z]{2}/.test(text) && text === text.toUpperCase();
const bottom = (l: PageLine) => l.y + l.height;

/** Whether two lines are set alike: both in capitals, or neither. A small word goes with any. */
const alike = (a: PageLine, b: PageLine) =>
  loud(a.text) === loud(b.text) || [a, b].some(l => SMALL_WORDS.test(l.text));

/** A person's name: a few words, each with a capital, or in a script that has none. */
function nameLike(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return (
    words.length <= 4 &&
    !/\d/.test(text) &&
    words.every(w => /^[\p{Lu}\p{Lo}]/u.test(w) || SMALL_WORDS.test(w)) &&
    !words.every(w => SMALL_WORDS.test(w))
  );
}

/** The places in `lines` of the title's lines and the author's, from the top down. */
export function coverWords(lines: readonly PageLine[]): {
  title: number[];
  author: number[];
} {
  const usable = lines
    .map((line, at) => ({ line, at }))
    .filter(
      ({ line }) =>
        line.confidence >= LEAST_SURE &&
        letters(line.text).length > 1 &&
        !ABOUT.test(line.text),
    )
    .sort((a, b) => a.line.y - b.line.y);
  const weight = (l: PageLine) =>
    thickness(l) * (l.confidence < SURE ? UNSURE_WEIGHT : 1);
  if (usable.length === 0) return { title: [], author: [] };

  /** The biggest of `from`, with the lines next to it that `goes` says are part of it. */
  const group = (
    from: typeof usable,
    goes: (line: PageLine, main: PageLine) => boolean,
  ) => {
    const main = from.reduce((a, b) =>
      weight(b.line) > weight(a.line) ? b : a,
    );
    const near = (a: PageLine, b: PageLine) =>
      b.y - bottom(a) <= TITLE_GAP * Math.max(thickness(a), thickness(b));
    let first = from.indexOf(main);
    let last = first;
    while (
      first > 0 &&
      near(from[first - 1]!.line, from[first]!.line) &&
      goes(from[first - 1]!.line, main.line)
    )
      first--;
    while (
      last < from.length - 1 &&
      near(from[last]!.line, from[last + 1]!.line) &&
      goes(from[last + 1]!.line, main.line)
    )
      last++;
    return from.slice(first, last + 1);
  };
  const title = group(
    usable,
    (line, main) =>
      alike(line, main) &&
      thickness(line) >=
        thickness(main) *
          (SMALL_WORDS.test(line.text.trim()) ? SMALL_WORD_SIZE : TITLE_SIZE),
  );
  const rest = usable.filter(
    part => !title.includes(part) && nameLike(tidy(part.line.text)),
  );
  const author =
    rest.length === 0
      ? []
      : group(
          rest,
          (line, main) =>
            alike(line, main) &&
            thickness(line) >= thickness(main) * AUTHOR_SIZE,
        );
  return { title: title.map(p => p.at), author: author.map(p => p.at) };
}

/** No stray marks round the words. */
const tidy = (text: string) =>
  text
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[\s:;,|/–—-]+$/u, '')
    .replace(/\s+/g, ' ');

/** "THE HOBBIT" as it is written, not as it is printed: "The Hobbit". */
function calm(text: string): string {
  if (!loud(text) || letters(text).length < 3) return text;
  return text
    .toLowerCase()
    .split(' ')
    .map((word, i) =>
      i > 0 && SMALL_WORDS.test(word)
        ? word
        : word.replace(/(^|[.\-(])(\p{L})/gu, (_, before, letter) =>
            `${before}${letter.toUpperCase()}`,
          ),
    )
    .join(' ');
}

/** The words of these lines, from the top down, in ordinary letters. */
export function wordsAt(
  lines: readonly PageLine[],
  at: readonly number[],
): string {
  return calm(
    [...at]
      .sort((a, b) => lines[a]!.y - lines[b]!.y || lines[a]!.x - lines[b]!.x)
      .map(i => tidy(lines[i]!.text))
      .filter(Boolean)
      .join(' '),
  );
}
