// SPDX-License-Identifier: AGPL-3.0-or-later
/** ISBN checks for the barcode scanner, and for the ISBN an admin types for a circle book. */

const digitsOf = (value: string) => value.replace(/[\s-]/g, '');

export function isValidIsbn13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(value[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10 === Number(value[12]);
}

export function isValidIsbn10(value: string): boolean {
  if (!/^\d{9}[\dX]$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const digit = value[i] === 'X' ? 10 : Number(value[i]);
    sum += digit * (10 - i);
  }
  return sum % 11 === 0;
}

/** The ISBN-13 for an ISBN-10 or ISBN-13, or null if it isn't a valid ISBN. */
export function toIsbn13(value: string): string | null {
  const isbn = digitsOf(value).toUpperCase();
  if (isValidIsbn13(isbn)) return isbn;
  if (!isValidIsbn10(isbn)) return null;
  const body = `978${isbn.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

/** The ISBN a scanned barcode carries: an EAN-13 starting 978 or 979 with a valid check digit. */
export function isbnFromBarcode(code: string): string | null {
  const value = digitsOf(code.trim());
  if (!/^97[89]\d{10}$/.test(value)) return null;
  return isValidIsbn13(value) ? value : null;
}

/** The book's ISBN among every barcode in view, or null. Price and shop barcodes are ignored. */
export function pickIsbn(codes: string[]): string | null {
  for (const code of codes) {
    const isbn = isbnFromBarcode(code);
    if (isbn) return isbn;
  }
  return null;
}
