// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Bloom pages' routes and headers. Bloom opens in the Me stack from Me and Settings, and in
 * the Log stack from a book and from Notifications, so back returns to where you were.
 */
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

export type BloomListKind = 'history' | 'earn';

export type BloomParams = {
  Bloom: undefined;
  BloomList: { list: BloomListKind };
};

export const BLOOM_LIST_TITLES: Record<BloomListKind, string> = {
  history: 'History',
  earn: 'Ways to earn',
};

/**
 * The pages draw their own header: a Back button on the sky (`BloomPage`). The title still names
 * the page to the system.
 */
const OWN_HEADER = {
  headerShown: false,
} as const satisfies NativeStackNavigationOptions;

export const BLOOM_OPTIONS = { ...OWN_HEADER, title: 'Bloom' };

export const bloomListOptions = ({
  route,
}: {
  route: { params: BloomParams['BloomList'] };
}) => ({ ...OWN_HEADER, title: BLOOM_LIST_TITLES[route.params.list] });

/**
 * In Log's stack Bloom can open over the book view, so it opens the way the book view does
 * (`BOOK_VIEW_OPTIONS`): full screen inside the stack, with the dial still drawn over it. Left to
 * itself, a screen pushed after a modal becomes an iPhone sheet that covers the dial.
 */
export const OVER_THE_BOOK = {
  presentation: 'containedTransparentModal',
  animation: 'fade',
} as const satisfies NativeStackNavigationOptions;
