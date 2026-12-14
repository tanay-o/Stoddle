// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import {
  DialPageGemsProvider,
  useCurrentPageGems,
  useCurrentPageOwner,
  usePageGemsByRoute,
  useSetPageGems,
} from '../../src/features/dialPageGems';
import type { PageGems } from '../../src/features/dialPageGems';
import { PlusIcon } from '../../src/ui/icons';

const gems = (key: string): PageGems => ({
  gems: [{ key, label: key, Icon: PlusIcon, onPress: () => {} }],
});

let set: ReturnType<typeof useSetPageGems>;
let owner: object | null = null;
let byRoute: ReturnType<typeof usePageGemsByRoute> = {};
function Probe() {
  set = useSetPageGems();
  owner = useCurrentPageOwner();
  byRoute = usePageGemsByRoute();
  const page = useCurrentPageGems();
  return <Text>{page?.gems.map(g => g.key).join(',') ?? 'none'}</Text>;
}

test('an overlay puts its gems over a screen and hands them back when it goes', async () => {
  await render(
    <DialPageGemsProvider>
      <Probe />
    </DialPageGemsProvider>,
  );
  const screenOwner = {};
  const overlay = {};
  await act(() => set(screenOwner, gems('book')));
  expect(screen.getByText('book')).toBeTruthy();
  await act(() => set(overlay, gems('log')));
  expect(screen.getByText('log')).toBeTruthy();
  // The screen updating its gems underneath stays under.
  await act(() => set(screenOwner, gems('book2')));
  expect(screen.getByText('log')).toBeTruthy();
  await act(() => set(overlay, null));
  expect(screen.getByText('book2')).toBeTruthy();
  await act(() => set(screenOwner, null));
  expect(screen.getByText('none')).toBeTruthy();
});

test('a screen out of focus keeps its gems under its route, and takes the dial back when it returns', async () => {
  await render(
    <DialPageGemsProvider>
      <Probe />
    </DialPageGemsProvider>,
  );
  const log = {};
  const circles = {};
  await act(() => set(log, gems('scan'), { routeKey: 'log' }));
  expect(owner).toBe(log);
  // Log loses focus, Circles gains it.
  await act(() => set(log, gems('scan'), { routeKey: 'log', focused: false }));
  await act(() => set(circles, gems('join'), { routeKey: 'circles' }));
  expect(screen.getByText('join')).toBeTruthy();
  expect(owner).toBe(circles);
  expect(byRoute.log.gems[0].key).toBe('scan');
  expect(byRoute.circles.gems[0].key).toBe('join');
  // Back to Log.
  await act(() =>
    set(circles, gems('join'), { routeKey: 'circles', focused: false }),
  );
  await act(() => set(log, gems('scan'), { routeKey: 'log' }));
  expect(screen.getByText('scan')).toBeTruthy();
  expect(owner).toBe(log);
  // A new count on the same screen keeps its owner.
  await act(() => set(log, gems('scan2'), { routeKey: 'log' }));
  expect(owner).toBe(log);
  // Gone on unmount.
  await act(() => set(circles, null));
  expect(byRoute.circles).toBeUndefined();
});
