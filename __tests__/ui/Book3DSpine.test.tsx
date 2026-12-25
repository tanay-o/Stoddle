// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A spine photographed while the 3D book is on the page under the camera (1.2, F27). Its new
 * thickness changes how many points its pages have. Skia refuses a drawing whose points and picture
 * places differ in number, and an error on the UI thread closes the app.
 */
import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Book3D } from '../../src/ui/Book3D';

const mockDrawn: { points: number; places: number }[] = [];
const mockCanvas = { drawVertices: () => {} };

jest.mock('@shopify/react-native-skia', () => {
  const { View } = require('react-native');
  return {
    Canvas: View,
    Picture: View,
    BlendMode: {},
    FilterMode: {},
    MipmapMode: {},
    TileMode: {},
    VertexMode: {},
    // Drawn at once, on a canvas that only counts.
    createPicture: (draw: (canvas: unknown) => void) => draw(mockCanvas),
    Skia: {
      Paint: () => ({ setAntiAlias: () => {}, setShader: () => {} }),
      MakeVertices: (_: unknown, points: unknown[], places: unknown[]) => {
        mockDrawn.push({ points: points.length, places: places.length });
      },
    },
  };
});
jest.mock('../../src/ui/bookSkin', () => {
  const image = { makeShaderOptions: () => null };
  return {
    SKIN_SCALE: 1,
    makeSkin: () => ({ strip: image, inside: image, edges: image, page: image }),
  };
});
jest.mock('../../src/ui/bookPhoto', () => ({
  sizeOf: (uri: string | null) => (uri ? { width: 40, height: 900 } : null),
}));

const book = (spine: string | null) => (
  <GestureHandlerRootView>
    <Book3D
      title="Dune"
      author="Frank Herbert"
      front="data:front"
      spine={spine}
      back={null}
      pages={544}
      condition={null}
      seed="b1"
      onCover={() => {}}
    >
      <Text>flat</Text>
    </Book3D>
  </GestureHandlerRootView>
);

test('a new spine never draws the new shape with the old one’s picture', async () => {
  const view = await render(book(null));
  await act(async () => {});
  await view.rerender(book('data:spine'));
  await act(async () => {});
  expect(new Set(mockDrawn.map(d => d.points)).size).toBeGreaterThan(2);
  expect(mockDrawn.filter(d => d.points !== d.places)).toEqual([]);
});
