// SPDX-License-Identifier: AGPL-3.0-or-later
import * as nav from '../../src/features/navigationRef';
import { openNotice } from '../../src/features/notices/openNotice';
import type { Notice } from '../../src/domain/notices';
import { useCircles } from '../../src/stores/circles';

const goTo = jest.spyOn(nav, 'goTo').mockImplementation(() => {});

test('a Bloom notice opens Bloom over Notifications, so back returns there', () => {
  openNotice({ kind: 'bloom', ref: { type: 'bloom' } } as unknown as Notice);
  expect(goTo).toHaveBeenCalledWith('Log', 'Bloom');
});

test('a suggested book opens its circle’s page', () => {
  const openCircle = jest.fn();
  useCircles.setState({ openCircle } as any);
  openNotice({
    kind: 'book_suggestion',
    ref: { type: 'suggestion', from: 'off1ana', circleId: 'c1', id: 's1' },
  });
  expect(openCircle).toHaveBeenCalledWith('c1');
  expect(goTo).toHaveBeenCalledWith('Circles', 'CircleInfo');
});
