// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { sizes } from '../../src/ui/theme';
import { WaitingRing, ringSize } from '../../src/ui/WaitingRing';

// A phone cuts a drawing's canvas down to whole points, and the ring's edges with it.
test.each([sizes.noticeFace, sizes.avatarInbox, sizes.avatarLarge])(
  'the ring round a %i pt picture has whole points and room on every side',
  async picture => {
    const size = ringSize(picture);
    expect(Number.isInteger(size)).toBe(true);
    expect(size).toBeGreaterThan(picture);
    await render(
      <WaitingRing picture={picture} kinds={['book']} nearby>
        <View />
      </WaitingRing>,
    );
    const { width, height, style } = screen.getByTestId('ring-canvas').props;
    const { left, top } = StyleSheet.flatten(style);
    expect(left).toBeLessThan(0);
    expect(top).toBe(left);
    expect(Number(width)).toBe(size - 2 * left);
    expect(Number(height)).toBe(size - 2 * top);
  },
);
