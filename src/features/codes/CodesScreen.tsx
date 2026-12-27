// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Codes (1.2, user-approved pictures 2026-12-27): your own on one side, the camera for a friend's or
 * a circle's on the other, with the switch between them at the foot. Opened from Me on your code,
 * and from Messages on the camera, which runs only while its side shows.
 */
import React, { useState } from 'react';

import { CodeSwitch } from './CodeSwitch';
import type { CodeSide } from './CodeSwitch';
import { MineSide } from './MineSide';
import { ScanSide } from './ScanSide';

export function CodesScreen({
  first,
  onTitle,
  onMessage,
}: {
  first: CodeSide;
  onTitle: (title: string) => void;
  onMessage: (address: string) => void;
}) {
  const [side, setSide] = useState(first);
  const foot = (
    <CodeSwitch
      side={side}
      onChange={next => {
        setSide(next);
        onTitle(next === 'mine' ? 'My code' : 'Scan');
      }}
    />
  );
  return side === 'mine' ? (
    <MineSide foot={foot} />
  ) : (
    <ScanSide foot={foot} onMessage={onMessage} />
  );
}
