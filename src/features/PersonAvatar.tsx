// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Anyone's picture, by address: the symbol and colour from the open circle's members, else from
 * People, else initials.
 */
import React from 'react';

import type { ProfileLook } from '../domain/profile';
import { useCircle } from '../stores/circle';
import { useIdentity } from '../stores/identity';
import { usePeople } from '../stores/people';
import { Avatar } from '../ui/Avatar';

/** The look to draw for an address. */
export function useLookOf(address: string): ProfileLook | undefined {
  const me = useIdentity(state => state.address);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const memberLook = useCircle(
    state => state.members.find(m => m.address === address)?.look,
  );
  const personLook = usePeople(
    state => state.people.find(p => p.address === address)?.look,
  );
  return address === me ? { symbol, colour } : memberLook ?? personLook;
}

export function PersonAvatar({
  address,
  name,
  size,
}: {
  address: string;
  name: string;
  size?: number;
}) {
  const look = useLookOf(address);
  return <Avatar name={name} seed={address} size={size} look={look} />;
}
