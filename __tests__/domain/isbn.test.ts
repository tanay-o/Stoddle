// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  isbnFromBarcode,
  isValidIsbn10,
  isValidIsbn13,
  toIsbn13,
  pickIsbn,
} from '../../src/domain/isbn';

describe('isbn', () => {
  it('checks ISBN-13 check digits', () => {
    expect(isValidIsbn13('9780441172719')).toBe(true); // Dune
    expect(isValidIsbn13('9780441172710')).toBe(false);
    expect(isValidIsbn13('978044117271')).toBe(false);
    expect(isValidIsbn13('97804411727X9')).toBe(false);
  });

  it('checks ISBN-10 check digits, with X for ten', () => {
    expect(isValidIsbn10('0441172717')).toBe(true);
    expect(isValidIsbn10('080442957X')).toBe(true);
    expect(isValidIsbn10('0441172718')).toBe(false);
    expect(isValidIsbn10('04411727')).toBe(false);
  });

  it('turns an ISBN-10 into its ISBN-13', () => {
    expect(toIsbn13('0441172717')).toBe('9780441172719');
    expect(toIsbn13('080442957X')).toBe('9780804429573');
    expect(toIsbn13('9780441172719')).toBe('9780441172719');
    expect(toIsbn13('0441172718')).toBeNull();
  });

  it('reads a book barcode: EAN-13 starting 978 or 979, with a valid check digit', () => {
    expect(isbnFromBarcode('9780441172719')).toBe('9780441172719');
    expect(isbnFromBarcode(' 978-0-441-17271-9 ')).toBe('9780441172719');
    expect(isbnFromBarcode('9791032305690')).toBe('9791032305690');
    // A grocery barcode: valid EAN-13 but not a book.
    expect(isbnFromBarcode('4006381333931')).toBeNull();
    expect(isbnFromBarcode('9780441172710')).toBeNull();
    expect(isbnFromBarcode('stoddle:off1abc')).toBeNull();
    expect(isbnFromBarcode('')).toBeNull();
  });
});

describe('pickIsbn', () => {
  const DUNE = '9780441172719';

  test('finds the ISBN among other barcodes, wherever it is', () => {
    expect(pickIsbn(['4006381333931', DUNE, '5012345678900'])).toBe(DUNE);
  });

  test('a bad check digit or no book at all is nothing', () => {
    expect(pickIsbn(['9780441172718'])).toBeNull();
    expect(pickIsbn(['4006381333931'])).toBeNull();
    expect(pickIsbn([])).toBeNull();
  });
});
