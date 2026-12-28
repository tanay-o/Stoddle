// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from 'zustand';

import type { Presence } from '../domain/presence';
import { services } from './services';

interface NearbyState extends Presence {
  /** Addresses linked to this phone right now, over any transport. */
  present: string[];
  lostAt: Record<string, number>;
}

const EMPTY: NearbyState = { present: [], lostAt: {} };

export const useNearby = create<NearbyState>()(() => EMPTY);

/**
 * Registers listeners. Call once, before the mesh starts. The SDK announces a phone once when
 * its link comes up and again only after it was lost, so this keeps the links that are up.
 */
export function attachNearby(): void {
  const { mesh } = services();
  mesh.on('neighbor_seen', ({ address }) => {
    useNearby.setState(state =>
      state.present.includes(address)
        ? state
        : { present: [...state.present, address] },
    );
  });
  mesh.on('neighbor_lost', ({ address }) => {
    useNearby.setState(state => ({
      present: state.present.filter(peer => peer !== address),
      lostAt: { ...state.lostAt, [address]: Date.now() },
    }));
  });
  const nobody = () => {
    useNearby.setState(state => {
      const now = Date.now();
      const lostAt = { ...state.lostAt };
      for (const address of state.present) lostAt[address] = now;
      return { present: [], lostAt };
    });
  };
  mesh.on('mesh_stopped', nobody);
  mesh.on('sync_stopped', nobody);
}
