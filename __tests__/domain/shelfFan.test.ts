// SPDX-License-Identifier: AGPL-3.0-or-later
import { FAN_COVERS, fanPose } from '../../src/domain/shelfFan';

test('the front cover lies straight; each behind it sits right, turned and smaller', () => {
  expect(FAN_COVERS).toBe(3);
  expect(fanPose(0)).toEqual({ translateX: 0, rotate: 0, scale: 1 });
  expect(fanPose(1)).toEqual({ translateX: 10, rotate: 6, scale: 0.94 });
  const back = fanPose(2);
  expect(back.translateX).toBe(20);
  expect(back.rotate).toBe(12);
  expect(back.scale).toBeCloseTo(0.88);
});
