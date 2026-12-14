// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { render } from '@testing-library/react-native';

import {
  EventsTabIcon,
  LogTabIcon,
  MeTabIcon,
  CircleTabIcon,
} from '../../src/ui/TabIcons';

const icons = [
  CircleTabIcon,
  LogTabIcon,
  EventsTabIcon,
  MeTabIcon,
];

test.each(icons)(
  '%p draws, then plays when chosen and when tapped again',
  async Icon => {
    const props = { color: '#23395B', size: 25 };
    const view = await render(<Icon {...props} focused play={0} />);
    await view.rerender(<Icon {...props} focused play={1} />);
    await view.rerender(<Icon {...props} focused play={2} />);
    await view.rerender(<Icon {...props} focused={false} play={3} />);
    expect(view.toJSON()).toBeTruthy();
  },
);

/** Every transform in a style, flattened. */
function scales(json: unknown): string[] {
  const found: string[] = [];
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const styles = [node.props?.style].flat(Infinity).filter(Boolean);
    for (const style of styles)
      for (const t of style.transform ?? [])
        for (const key of Object.keys(t))
          if (key.startsWith('scale')) found.push(key);
    walk(node.children);
  };
  walk(json);
  return found;
}

test.each(icons)(
  '%p never scales a drawn layer, so it stays crisp',
  async Icon => {
    const props = { color: '#23395B', size: 25 };
    const view = await render(<Icon {...props} focused play={0} />);
    await view.rerender(<Icon {...props} focused play={1} />);
    expect(scales(view.toJSON())).toEqual([]);
  },
);
