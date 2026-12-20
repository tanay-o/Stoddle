// SPDX-License-Identifier: AGPL-3.0-or-later
import { strToU8, zipSync } from 'fflate';

import { importFileFromBytes } from '../../src/data/readImportFile';
import { readImportFiles } from '../../src/domain/importAny';
import {
  columnIndex,
  sharedStrings,
  sheetRows,
} from '../../src/domain/xlsxRows';
import { decodeEntities, parseXml, textOf } from '../../src/domain/xmlTree';

const SHARED = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">
<si><t>Title</t></si><si><t>ISBN</t></si>
<si><r><t>Du</t></r><r><t>ne</t></r><rPh><t>x</t></rPh></si><si><t>श्यामची आई</t></si>
</sst>`;
const SHEET = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>
<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>9.780441172719E+12</v></c></row>
<row r="3"><c r="A3" t="s"><v>3</v></c></row>
<row r="4"><c r="A4" t="inlineStr"><is><t>Kindred</t></is></c><c r="C4" t="str"><v>978-0-8070-8369-7</v></c></row>
</sheetData></worksheet>`;

const workbook = () =>
  zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'xl/workbook.xml': strToU8('<workbook/>'),
    'xl/sharedStrings.xml': strToU8(SHARED),
    'xl/worksheets/sheet1.xml': strToU8(SHEET),
  });

test('Excel cells: shared strings in runs, columns by letter, numbers written out', () => {
  expect(columnIndex('C12')).toBe(2);
  expect(columnIndex('AA1')).toBe(26);
  const strings = sharedStrings(SHARED);
  expect(strings).toEqual(['Title', 'ISBN', 'Dune', 'श्यामची आई']);
  expect(sheetRows(SHEET, strings)).toEqual([
    ['Title', '', 'ISBN'],
    ['Dune', '', '9780441172719'],
    ['श्यामची आई'],
    ['Kindred', '', '978-0-8070-8369-7'],
  ]);
});

test('an .xlsx file is read sheet by sheet and imported', () => {
  const files = importFileFromBytes('books.xlsx', workbook());
  expect(files).toHaveLength(1);
  const read = readImportFiles(files, 'Europe/London', 0);
  expect(read.ok && read.books.map(b => [b.title, b.isbn])).toEqual([
    ['Dune', '9780441172719'],
    ['श्यामची आई', null],
    ['Kindred', '9780807083697'],
  ]);
});

test('text in UTF-8 or UTF-16; a PDF, a picture or another zip is unreadable', () => {
  expect(importFileFromBytes('a.txt', strToU8('Dune ✓'))).toEqual([
    { name: 'a.txt', text: 'Dune ✓' },
  ]);
  const utf16 = new Uint8Array([
    0xff, 0xfe, 0x44, 0, 0x75, 0, 0x6e, 0, 0x65, 0,
  ]);
  expect(importFileFromBytes('a.txt', utf16)).toEqual([
    { name: 'a.txt', text: 'Dune' },
  ]);
  const unreadable = (name: string) => [{ name, unreadable: true }];
  expect(importFileFromBytes('a.pdf', strToU8('%PDF-1.7\n...'))).toEqual(
    unreadable('a.pdf'),
  );
  expect(
    importFileFromBytes(
      'a.png',
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]),
    ),
  ).toEqual(unreadable('a.png'));
  expect(
    importFileFromBytes(
      'a.numbers',
      zipSync({ 'Index/Document.iwa': strToU8('x') }),
    ),
  ).toEqual(unreadable('a.numbers'));
});

test('the XML reader: entities, CDATA, stray tags, scripts skipped', () => {
  expect(decodeEntities('a &amp; b &#39;c&#x27; &nbsp;&bogus;')).toBe(
    "a & b 'c'  &bogus;",
  );
  const root = parseXml(
    '<a><b>one <i>two</i> three</b></x><c><![CDATA[<raw>]]></c><script>if (a<b) {}</script></a>',
  );
  const a = root.children[0];
  expect(textOf(a.children[0])).toBe('one two three');
  expect(textOf(a.children[1])).toBe('<raw>');
  expect(a.children.map(c => c.name)).toEqual(['b', 'c', 'script']);
  expect(textOf(a.children[2])).toBe('');
});

test('a CSV from an older Windows program keeps its accents (1.1)', () => {
  // `true`: one byte a letter, as those programs save it.
  const csv = strToU8('Title,Author\nVillette,Charlotte Bront\xeb\n', true);
  const read = readImportFiles(
    importFileFromBytes('old.csv', csv),
    'Europe/London',
    0,
  );
  expect(read.ok && read.books.map(b => b.author)).toEqual(['Charlotte Brontë']);
});
