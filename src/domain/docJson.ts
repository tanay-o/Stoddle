// SPDX-License-Identifier: AGPL-3.0-or-later
// Readers for `docJson` output, shared by the member, event and RSVP docs.

type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The SDK documents `docJson` only as "plain JSON", so a value may arrive typed (`{ kind, value }`, as written)
 * or plain. Both are accepted; the debug screen shows the real shape on a phone.
 */
export function unwrap(value: unknown): unknown {
  return isObject(value) && 'kind' in value && 'value' in value
    ? value.value
    : value;
}

export function asNumber(value: unknown): number | null {
  const plain = unwrap(value);
  return typeof plain === 'number' && Number.isFinite(plain) ? plain : null;
}

export function asJson(value: unknown): unknown {
  const plain = unwrap(value);
  if (typeof plain !== 'string') return plain;
  try {
    return JSON.parse(plain);
  } catch {
    return null;
  }
}

/** A collection of a doc, whether the SDK nests collections under `collections` or not. */
export function collection(doc: unknown, name: string): unknown {
  if (!isObject(doc)) return undefined;
  const root = isObject(doc.collections) ? doc.collections : doc;
  return root[name];
}
