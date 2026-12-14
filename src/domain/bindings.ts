// SPDX-License-Identifier: AGPL-3.0-or-later

/** The eight cloth bindings, in a fixed order: hashes index this list, so never reorder it. */
export const BINDING_NAMES = [
  'oxblood',
  'bottleGreen',
  'buckram',
  'ochre',
  'plum',
  'marbledTeal',
  'madder',
  'moss',
] as const;

export type BindingName = (typeof BINDING_NAMES)[number];

export function isBindingName(value: unknown): value is BindingName {
  return (
    typeof value === 'string' &&
    (BINDING_NAMES as readonly string[]).includes(value)
  );
}

/** The same binding for the same text on every phone. */
export function bindingForSeed(seed: string): BindingName {
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 2147483647;
  }
  return BINDING_NAMES[hash % BINDING_NAMES.length];
}

/** The binding a circle wears until an admin picks one: chosen by its book title. */
export function bindingForTitle(title: string): BindingName {
  return bindingForSeed(title.trim().toLowerCase());
}

/**
 * A circle's binding: the admin's pick in `meta.palette`, or the title's own
 * when the key is missing or holds a name this version doesn't know.
 */
export function resolveBinding(
  palette: unknown,
  title: string | null | undefined,
): BindingName {
  return isBindingName(palette) ? palette : bindingForTitle(title ?? '');
}
