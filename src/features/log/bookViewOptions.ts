// SPDX-License-Identifier: AGPL-3.0-or-later
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

/**
 * The book view draws its own way in: the cover grows out of the shelf over Log.
 *
 * It is a contained transparent modal, so it opens inside Log's stack and the nav dial (with the
 * book's gems round it) stays drawn over it. A plain `transparentModal` is a full-screen native
 * modal on iOS (`UIModalPresentationOverFullScreen`), presented above the whole window and so above
 * the tab navigator's dial: on iPhone the gems were there but hidden under the page. On Android
 * both stay inside the stack.
 */
export const BOOK_VIEW_OPTIONS = {
  presentation: 'containedTransparentModal',
  // Every other page of the stack has paper behind it. Here that would hide Shelf at once, and leave
  // a blank page until the book lifts off it.
  contentStyle: { backgroundColor: 'transparent' },
  animation: 'none',
  headerShown: false,
} as const satisfies NativeStackNavigationOptions;

/**
 * Edit book opens as the book view does, from the book view and from Log alike: full screen inside
 * the stack, with the dial still drawn over it. Left to native-stack, a screen pushed after the book
 * view is a modal too: on iPhone a sheet that covered the dial and came up blank, with no way back.
 * So it draws its own title and Back (`EditBookScreen`). Your copy (1.2) opens the same way.
 */
export const EDIT_BOOK_OPTIONS = {
  title: 'Edit book',
  headerShown: false,
  presentation: 'containedTransparentModal',
  animation: 'fade',
} as const satisfies NativeStackNavigationOptions;

export const COPY_OPTIONS = {
  ...EDIT_BOOK_OPTIONS,
  title: 'Your copy',
} as const satisfies NativeStackNavigationOptions;

export const COPY_EDIT_OPTIONS = {
  ...EDIT_BOOK_OPTIONS,
  title: 'Edit your copy',
} as const satisfies NativeStackNavigationOptions;

export const COPY_PICKS_OPTIONS = {
  ...EDIT_BOOK_OPTIONS,
  title: 'Quotes and words',
} as const satisfies NativeStackNavigationOptions;

export const LENT_COPY_OPTIONS = {
  ...EDIT_BOOK_OPTIONS,
  title: 'Lent copy',
} as const satisfies NativeStackNavigationOptions;
