// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The rows of an Excel sheet (2026-12-15), from the XML inside an `.xlsx` file: its shared
 * strings and one worksheet. `data/readSpreadsheet.ts` unzips the file; this only reads the XML,
 * so it is pure and tested here. Each cell is text, as a CSV would give it.
 */
import { descendants, parseXml, textOf } from './xmlTree';
import type { XmlNode } from './xmlTree';

/** The workbook's shared strings (`xl/sharedStrings.xml`), in order. */
export function sharedStrings(xml: string): string[] {
  return descendants(parseXml(xml), 'si').map(item =>
    // A string in runs keeps each run's text; phonetic guides (`rPh`) are left out.
    descendants(item, 't')
      .filter(t => !insidePhonetic(item, t))
      .map(textOf)
      .join(''),
  );
}

function insidePhonetic(item: XmlNode, t: XmlNode): boolean {
  return descendants(item, 'rph').some(rph =>
    descendants(rph, 't').includes(t),
  );
}

/** `C12` → 2 (column C, counted from 0); null without letters. */
export function columnIndex(ref: string): number | null {
  const letters = /^[A-Za-z]+/.exec(ref)?.[0];
  if (!letters) return null;
  let index = 0;
  for (const letter of letters.toUpperCase())
    index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

/** A number Excel wrote as `9.780441172719E+12`, written out in full when it is whole. */
function plainNumber(value: string): string {
  if (!/^-?\d+(\.\d+)?E[+-]?\d+$/i.test(value)) return value;
  const n = Number(value);
  return Number.isSafeInteger(n) ? String(n) : value;
}

function cellText(cell: XmlNode, strings: string[]): string {
  const type = cell.attrs.t;
  const value = descendants(cell, 'v')[0];
  if (type === 'inlinestr' || type === 'inlineStr')
    return descendants(cell, 't').map(textOf).join('');
  if (!value) return '';
  const raw = textOf(value).trim();
  if (type === 's') return strings[Number(raw)] ?? '';
  if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE';
  if (type === 'str' || type === 'e') return raw;
  return plainNumber(raw);
}

/** A worksheet's rows (`xl/worksheets/sheetN.xml`), each cell in its column; empty rows dropped. */
export function sheetRows(sheetXml: string, strings: string[]): string[][] {
  const rows: string[][] = [];
  for (const row of descendants(parseXml(sheetXml), 'row')) {
    const cells: string[] = [];
    let next = 0;
    for (const cell of row.children.filter(c => c.name === 'c')) {
      const at = columnIndex(cell.attrs.r ?? '') ?? next;
      while (cells.length < at) cells.push('');
      cells[at] = cellText(cell, strings);
      next = at + 1;
    }
    if (cells.some(cell => cell.trim() !== '')) rows.push(cells);
  }
  return rows;
}
