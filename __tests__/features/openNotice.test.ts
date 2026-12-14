// SPDX-License-Identifier: AGPL-3.0-or-later
import * as nav from '../../src/features/navigationRef';
import { openNotice } from '../../src/features/notices/openNotice';
import type { Notice } from '../../src/domain/notices';

const goTo = jest.spyOn(nav, 'goTo').mockImplementation(() => {});

test('a Bloom notice opens Bloom over Notifications, so back returns there', () => {
  openNotice({ kind: 'bloom', ref: { type: 'bloom' } } as unknown as Notice);
  expect(goTo).toHaveBeenCalledWith('Log', 'Bloom');
});
