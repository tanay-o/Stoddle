// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Anyone's picture, by address: the symbol and colour from the open circle's members, else from
 * People, else initials. Only this phone's own user can show a photo, and only here, so the
 * photo never leaves the phone and nobody else's is ever drawn.
 */
import React from 'react';

import type { ProfileLook } from '../domain/profile';
import { useCircle } from '../stores/circle';
import { useIdentity } from '../stores/identity';
import { usePeople } from '../stores/people';
import { Avatar } from '../ui/Avatar';

/** The look and (for yourself only) the photo to draw for an address. */
export function useLookOf(address: string): {
  look: ProfileLook | undefined;
  photo: string | null;
} {
  const me = useIdentity(state => state.address);
  const symbol = useIdentity(state => state.symbol);
  const colour = useIdentity(state => state.colour);
  const picture = useIdentity(state => state.picture);
  const photo = useIdentity(state => state.photo);
  const memberLook = useCircle(
    state => state.members.find(m => m.address === address)?.look,
  );
  const personLook = usePeople(
    state => state.people.find(p => p.address === address)?.look,
  );
  if (address === me)
    return {
      look: { symbol, colour },
      photo: picture === 'photo' ? photo : null,
    };
  return { look: memberLook ?? personLook, photo: null };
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
  const { look, photo } = useLookOf(address);
  return (
    <Avatar name={name} seed={address} size={size} look={look} photo={photo} />
  );
}
