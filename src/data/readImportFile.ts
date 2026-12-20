// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A picked file's bytes as something import can read (2026-12-15): its text (UTF-8, Windows-1252,
 * or UTF-16 with a byte-order mark, as Excel's "Unicode text" saves), each sheet of an Excel `.xlsx`
 * workbook as rows, or unreadable (a PDF, a Numbers file, a picture). Everything happens on the
 * phone; nothing is sent.
 */
import { strFromU8, unzipSync } from 'fflate';

import type { ImportFile } from '../domain/importAny';
import { isUtf8, windows1252 } from '../domain/textEncoding';
import { sharedStrings, sheetRows } from '../domain/xlsxRows';

const SHEET = /^xl\/worksheets\/sheet(\d+)\.xml$/;

function utf16(bytes: Uint8Array, littleEndian: boolean): string {
  let text = '';
  for (let i = 2; i + 1 < bytes.length; i += 2)
    text += String.fromCharCode(
      littleEndian
        ? bytes[i] + bytes[i + 1] * 256
        : bytes[i] * 256 + bytes[i + 1],
    );
  return text;
}

/** Each sheet of a workbook, in order, or null when the zip isn't one. */
function workbook(name: string, bytes: Uint8Array): ImportFile[] | null {
  const files = unzipSync(bytes, {
    filter: file =>
      file.name === 'xl/sharedStrings.xml' || SHEET.test(file.name),
  });
  const sheets = Object.keys(files)
    .filter(path => SHEET.test(path))
    .sort((a, b) => Number(SHEET.exec(a)![1]) - Number(SHEET.exec(b)![1]));
  if (sheets.length === 0) return null;
  const strings = files['xl/sharedStrings.xml']
    ? sharedStrings(strFromU8(files['xl/sharedStrings.xml']))
    : [];
  return sheets.map(path => ({
    name,
    rows: sheetRows(strFromU8(files[path]), strings),
  }));
}

/** The file as one or more importable files (an Excel workbook gives one per sheet). */
export function importFileFromBytes(
  name: string,
  bytes: Uint8Array,
): ImportFile[] {
  const unreadable = [{ name, unreadable: true as const }];
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return [{ name, text: utf16(bytes, true) }];
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return [{ name, text: utf16(bytes, false) }];
  // A zip: an Excel workbook, or something else zipped (Numbers, Word, an ebook).
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      return workbook(name, bytes) ?? unreadable;
    } catch {
      return unreadable;
    }
  }
  // A text file has no zero bytes; a PDF or a picture does, or starts with its own mark.
  const head = bytes.subarray(0, 4096);
  if (head.includes(0) || strFromU8(head.subarray(0, 5), true) === '%PDF-')
    return unreadable;
  // Accents from an older Windows program (1.1).
  return [{ name, text: isUtf8(bytes) ? strFromU8(bytes) : windows1252(bytes) }];
}
