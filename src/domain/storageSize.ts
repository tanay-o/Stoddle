// SPDX-License-Identifier: AGPL-3.0-or-later

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

/** A size as people say it: whole KB, then MB and GB to one decimal. */
export function formatBytes(bytes: number): string {
  if (bytes >= GB) return `${(bytes / GB).toFixed(1)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${Math.ceil(bytes / KB)} KB`;
}
