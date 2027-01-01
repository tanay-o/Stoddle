// SPDX-License-Identifier: AGPL-3.0-or-later
import { coverWords, wordsAt } from '../../src/domain/coverTitle';
import type { PageLine } from '../../src/domain/pageText';

/** Lines as Apple's reader gave them for real covers: height, top edge, sureness, words. */
const cover = (...lines: [number, number, number, string][]): PageLine[] =>
  lines.map(([height, y, confidence, text]) => ({
    text,
    x: 0.1,
    y,
    width: 0.8,
    height,
    confidence,
  }));
const read = (lines: PageLine[]) => {
  const { title, author } = coverWords(lines);
  return [wordsAt(lines, title), wordsAt(lines, author)];
};

describe('coverWords: the title and author on a front cover', () => {
  it('takes the biggest words as the title, and a name as the author', () => {
    expect(
      read(
        cover(
          [0.258, 0.19, 1, 'DUNE'],
          [0.024, 0.83, 1, 'Unique among SF novels... I know nothing'],
          [0.028, 0.88, 1, 'ARTHUR C. CLARKE'],
          [0.056, 0.91, 1, 'FRANK HERBERT'],
        ),
      ),
    ).toEqual(['Dune', 'Frank Herbert']);
  });

  it('joins a title over several lines, with its small words', () => {
    expect(
      read(
        cover(
          [0.024, 0.06, 1, 'THE AUTHORIZED EDITION'],
          [0.052, 0.09, 1, 'THE'],
          [0.146, 0.142, 1, 'HOBBIT'],
          [0.032, 0.32, 1, 'THE ENCHANTING PRELUDE TO'],
          [0.064, 0.4, 1, 'J.R.R. TOLKIEN'],
        ),
      ),
    ).toEqual(['The Hobbit', 'J.R.R. Tolkien']);
    expect(
      read(
        cover(
          [0.042, 0.06, 1, 'lonely planet walking guide'],
          [0.059, 0.13, 1, 'Trekking in the'],
          [0.08, 0.2, 1, 'Indian'],
          [0.093, 0.29, 1, 'Himalaya'],
        ),
      )[0],
    ).toBe('Trekking in the Indian Himalaya');
  });

  it('trusts words read badly less, and leaves out what is said about the book', () => {
    expect(
      read(
        cover(
          [0.028, 0.4, 1, 'THE GOD'],
          [0.024, 0.46, 1, 'OF'],
          [0.028, 0.51, 1, 'SMALL THINGS'],
          [0.026, 0.57, 1, 'A NOVEL'],
          [0.037, 0.71, 0.5, 'ARUNDHATI'],
          [0.028, 0.77, 1, 'ROY'],
        ),
      ),
    ).toEqual(['The God of Small Things', 'Arundhati Roy']);
  });

  it('keeps an author printed close by in other letters out of the title', () => {
    expect(
      read(
        cover(
          [0.024, 0.76, 1, 'PUFFIN CLASSICS'],
          [0.04, 0.8, 1, 'SANE GURUJI'],
          [0.048, 0.85, 1, 'Shyamchi Aai'],
          [0.02, 0.9, 1, 'TRANSLATED FROM THE MARATHI BY SHANTA GOKHALE'],
        ),
      ),
    ).toEqual(['Shyamchi Aai', 'Sane Guruji']);
  });

  it('reads Devanagari', () => {
    expect(
      read(
        cover(
          [0.06, 0.07, 1, ': धर्मवीर भारती'],
          [0.15, 0.14, 1, 'गुनाहों का देवता'],
        ),
      ),
    ).toEqual(['गुनाहों का देवता', 'धर्मवीर भारती']);
  });

  it('finds nothing on a cover with no words it is sure of', () => {
    expect(read([])).toEqual(['', '']);
    expect(read(cover([0.3, 0.1, 0.3, 'ФНТЕ'], [0.02, 0.5, 1, '85¢']))).toEqual(
      ['', ''],
    );
  });
});

it('wordsAt: the lines tapped, from the top down', () => {
  const lines = cover([0.1, 0.5, 1, 'Children'], [0.1, 0.3, 1, "Midnight's"]);
  expect(wordsAt(lines, [0, 1])).toBe("Midnight's Children");
});
