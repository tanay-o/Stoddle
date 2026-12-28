// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How far what goes with a lent book has come (1.2, user-approved pictures 2026-12-27), for both
 * phones' waiting screens and the small ring. The SDK tells only the sender how far a file is, so the
 * sender says in its loan signals how much is coming, how far it is, and when it has heard that all
 * of it arrived: only then do both phones say it is done.
 */
import type { Loan } from './loans';

/** What one phone tells the other it is sending. */
export interface Coming {
  files: number;
  bytes: number;
  /** The sender has heard that all of it is there. */
  all?: true;
}

/** More than one loan can hold: 32 files of 3 MB. */
const MOST_COMING = 100_000_000;
const whole = (v: unknown, most: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;

/** What another phone said is coming, checked. */
export function readComing(value: unknown): Coming | null {
  if (typeof value !== 'object' || value === null) return null;
  const { files, bytes, all } = value as Record<string, unknown>;
  if (!whole(files, 32) || files === 0 || !whole(bytes, MOST_COMING))
    return null;
  return { files, bytes, ...(all === true ? { all } : {}) };
}

export const readMoved = (value: unknown): number | null =>
  whole(value, MOST_COMING) ? value : null;

export interface SizedFile {
  name: string;
  label: string;
  way: 'out' | 'in';
  done: boolean;
  size: number;
}

/** What this phone tells the other about its own files; null with none. */
export function comingOf(files: readonly SizedFile[]): Coming | null {
  const mine = files.filter(f => f.way === 'out');
  if (mine.length === 0) return null;
  return {
    files: mine.length,
    bytes: mine.reduce((sum, f) => sum + f.size, 0),
    ...(mine.every(f => f.done) ? { all: true as const } : {}),
  };
}

/** One part of what goes, by its label. */
export interface Part {
  label: string;
  size: number;
  moved: number;
  state: 'there' | 'going' | 'next';
}

export interface Transfer {
  /** From this phone, or to it. */
  way: 'out' | 'in';
  /** The borrower's own pages, going back with the book. */
  back: boolean;
  bytes: number;
  moved: number;
  /** All of it has arrived. */
  there: boolean;
  /** And both phones know it. */
  agreed: boolean;
  /** Each part and how far it is; only the sender knows them by name. */
  parts: Part[];
}

type Going = { name: string; percentage: number } | undefined;

/**
 * What goes across for this loan, or null when nothing does: the lender's side until the book is on
 * its way back, then the borrower's pages. A friend on 1.1 takes and tells nothing.
 */
export function transferOf(
  loan: Loan,
  files: readonly SizedFile[],
  going: Going,
  /** How far the other phone said it is. */
  heard: number,
): Transfer | null {
  if (loan.restored || loan.state === 'declined' || loan.state === 'withdrawn')
    return null;
  const back = loan.state === 'giving_back' || loan.state === 'returned';
  const sends = (loan.role === 'lender') !== back;
  if (sends) {
    const mine = files.filter(f => f.way === 'out');
    if (mine.length === 0 || (loan.state !== 'offered' && !loan.peerFiles))
      return null;
    const parts: Part[] = [];
    for (const file of mine) {
      const now = !file.done && going?.name === file.name;
      const moved = file.done
        ? file.size
        : now
        ? Math.round((file.size * going.percentage) / 100)
        : 0;
      let part = parts.find(p => p.label === file.label);
      if (!part) {
        part = { label: file.label, size: 0, moved: 0, state: 'there' };
        parts.push(part);
      }
      part.size += file.size;
      part.moved += moved;
      if (now) part.state = 'going';
      else if (!file.done && part.state === 'there') part.state = 'next';
    }
    const there = mine.every(f => f.done);
    return {
      way: 'out',
      back,
      bytes: parts.reduce((sum, p) => sum + p.size, 0),
      moved: parts.reduce((sum, p) => sum + p.moved, 0),
      there,
      agreed: there,
      parts,
    };
  }
  const { coming } = loan;
  if (!coming) return null;
  const mine = files.filter(f => f.way === 'in');
  const there = mine.length >= coming.files;
  const saved = mine.reduce((sum, f) => sum + f.size, 0);
  return {
    way: 'in',
    back,
    bytes: coming.bytes,
    moved: there
      ? coming.bytes
      : Math.min(coming.bytes, Math.max(saved, heard)),
    there,
    agreed: there && coming.all === true,
    parts: [],
  };
}

/** Measured on two phones, 27 December 2026: 96 KB took 107 seconds over Bluetooth. */
export const BYTES_A_SECOND = 900;
const SURE_AFTER_MS = 10_000;
const SURE_AFTER_BYTES = 10_000;

/** How fast this one goes, once enough of it has gone to tell. */
export function speedOf(bytes: number, ms: number): number {
  return ms >= SURE_AFTER_MS && bytes >= SURE_AFTER_BYTES
    ? (bytes * 1000) / ms
    : BYTES_A_SECOND;
}

export function sizeLabel(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** "160 of 285 KB", or with both units when they differ. */
export function movedLabel(moved: number, bytes: number): string {
  const all = sizeLabel(bytes);
  if (moved <= 0) return `0 of ${all}`;
  const [n, unit] = sizeLabel(Math.min(moved, bytes)).split(' ');
  return all.endsWith(unit) ? `${n} of ${all}` : `${n} ${unit} of ${all}`;
}

/** "about 5 minutes", for so many bytes at a speed. */
export function timeLabel(bytes: number, speed = BYTES_A_SECOND): string {
  const minutes = Math.round(bytes / speed / 60);
  if (minutes < 1) return 'less than a minute';
  if (minutes >= 90) return `about ${Math.round(minutes / 60)} hours`;
  return minutes === 1 ? 'about a minute' : `about ${minutes} minutes`;
}
