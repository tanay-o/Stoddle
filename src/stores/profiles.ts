// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your profiles (0.10.0): up to five, one of them active. The active one is what Me shows and what
 * a new circle or friend sees. This store only keeps them on the phone; `profileSync` sends changes
 * to the circles and friends that see a profile.
 */
import { ulid } from 'ulid';
import { create } from 'zustand';

import {
  activeProfileId,
  addVersion,
  circleProfile,
  circlesWithProfile,
  deleteProfile,
  insertProfile,
  listProfiles,
  listVersions,
  moveProfileUses,
  reorderProfiles,
  setActiveProfileId,
  setCircleProfile,
  setMainProfile,
  setVersionShown,
  updateProfile,
} from '../data/profiles';
import type { StoredProfile } from '../data/profiles';
import { kvGet, kvSet } from '../data/kv';
import type { BindingName } from '../domain/bindings';
import {
  DEFAULT_SHARES,
  canAddProfile,
  cleanHandle,
  freeColour,
  suggestHandle,
} from '../domain/profiles';
import type { ReaderProfile } from '../domain/profiles';
import type { PastVersion } from '../domain/shareCard';
import { services } from './services';

export const KV_SUGGEST_DISMISSED = 'profile_suggest_dismissed';

export type ProfilePatch = Partial<Omit<ReaderProfile, 'id' | 'createdAt'>> & {
  photo?: string | null;
};

interface ProfilesState {
  profiles: ReaderProfile[];
  activeId: string | null;
  photos: Record<string, string | null>;
  versions: Record<string, PastVersion[]>;
  loaded: boolean;
  /** Interests whose suggested profile was dismissed on Me. */
  dismissed: string[];
  load(): Promise<void>;
  dismissSuggestion(label: string): Promise<void>;
  active(): ReaderProfile | null;
  setActive(id: string): Promise<void>;
  /** Inserts a whole profile (onboarding); it becomes active when it's the first. */
  create(profile: ReaderProfile, photo: string | null): Promise<void>;
  /** A new profile copying the active one's name, with a free colour and handle; null at five. */
  add(label: string): Promise<string | null>;
  /** A new name or colour keeps the old one as a past version. */
  update(id: string, patch: ProfilePatch): Promise<void>;
  /** Puts a profile first, where it can't be deleted, and switches to it. */
  setMain(id: string): Promise<void>;
  /** Refuses the first profile; the rest move their circles and friends to it. */
  remove(id: string): Promise<boolean>;
  reorder(ids: string[]): Promise<void>;
  setVersionShown(id: string, until: number, shown: boolean): Promise<void>;
  /** The profile a circle sees: its own choice, else the first. */
  forCircle(circleId: string): Promise<ReaderProfile | null>;
  setCircle(circleId: string, profileId: string): Promise<void>;
  reset(): void;
}

const EMPTY = {
  profiles: [] as ReaderProfile[],
  activeId: null as string | null,
  photos: {} as Record<string, string | null>,
  versions: {} as Record<string, PastVersion[]>,
  loaded: false,
  dismissed: [] as string[],
};

function strip(stored: StoredProfile): ReaderProfile {
  const profile: ReaderProfile & { photo?: string | null } = { ...stored };
  delete profile.photo;
  return profile;
}

export const useProfiles = create<ProfilesState>()((set, get) => ({
  ...EMPTY,

  async load() {
    const db = await services().db;
    const stored = await listProfiles(db);
    const photos: Record<string, string | null> = {};
    const versions: Record<string, PastVersion[]> = {};
    for (const p of stored) {
      photos[p.id] = p.photo;
      versions[p.id] = await listVersions(db, p.id);
    }
    const saved = await activeProfileId(db);
    const activeId = stored.some(p => p.id === saved)
      ? saved
      : stored[0]?.id ?? null;
    let dismissed: string[] = [];
    try {
      const text = await kvGet(db, KV_SUGGEST_DISMISSED);
      const parsed: unknown = text ? JSON.parse(text) : [];
      if (Array.isArray(parsed))
        dismissed = parsed.filter(x => typeof x === 'string');
    } catch {
      dismissed = [];
    }
    set({
      profiles: stored.map(strip),
      photos,
      versions,
      activeId,
      dismissed,
      loaded: true,
    });
  },

  async dismissSuggestion(label) {
    const dismissed = [...get().dismissed, label];
    set({ dismissed });
    await kvSet(
      await services().db,
      KV_SUGGEST_DISMISSED,
      JSON.stringify(dismissed),
    );
  },

  active() {
    const { profiles, activeId } = get();
    return profiles.find(p => p.id === activeId) ?? profiles[0] ?? null;
  },

  async setActive(id) {
    if (!get().profiles.some(p => p.id === id)) return;
    await setActiveProfileId(await services().db, id);
    set({ activeId: id });
  },

  async create(profile, photo) {
    const db = await services().db;
    await insertProfile(db, profile, photo);
    if (get().profiles.length === 0) await setActiveProfileId(db, profile.id);
    await get().load();
  },

  async add(label) {
    const { profiles } = get();
    const base = get().active();
    if (!base || !canAddProfile(profiles.length)) return null;
    const colour =
      freeColour(
        profiles.map(p => p.colour),
        label,
      ) ?? base.colour;
    const handles = profiles.map(p => p.handle);
    const profile: ReaderProfile = {
      ...base,
      id: ulid(Date.now(), Math.random),
      label: label.trim() || 'Profile',
      handle: suggestHandle(`${base.handle}_${cleanHandle(label)}`, handles),
      colour,
      shares: { ...DEFAULT_SHARES },
      createdAt: Date.now(),
    };
    await insertProfile(await services().db, profile, null);
    await get().load();
    return profile.id;
  },

  async update(id, patch) {
    const current = get().profiles.find(p => p.id === id);
    if (!current) return;
    const db = await services().db;
    const { photo, ...fields } = patch;
    const next: ReaderProfile = { ...current, ...fields, id };
    if (next.colour !== current.colour) {
      const taken = get()
        .profiles.filter(p => p.id !== id)
        .map(p => p.colour);
      if (taken.includes(next.colour)) next.colour = current.colour;
    }
    if (next.name !== current.name || next.colour !== current.colour)
      await addVersion(db, id, {
        name: current.name,
        colour: current.colour as BindingName,
        until: Date.now(),
        shown: false,
      });
    await updateProfile(db, next, photo);
    const versions = await listVersions(db, id);
    set(state => ({
      profiles: state.profiles.map(p => (p.id === id ? next : p)),
      photos:
        photo !== undefined ? { ...state.photos, [id]: photo } : state.photos,
      versions: { ...state.versions, [id]: versions },
    }));
  },

  async setMain(id) {
    const db = await services().db;
    if (!get().profiles.some(p => p.id === id)) return;
    await db.execute('BEGIN');
    try {
      await setMainProfile(db, id);
      await db.execute('COMMIT');
    } catch (error) {
      await db.execute('ROLLBACK');
      throw error;
    }
    await get().load();
  },

  async remove(id) {
    const { profiles } = get();
    const first = profiles[0];
    if (!first || first.id === id || !profiles.some(p => p.id === id))
      return false;
    const db = await services().db;
    await moveProfileUses(db, id, first.id);
    await deleteProfile(db, id);
    if (get().activeId === id) await setActiveProfileId(db, first.id);
    await get().load();
    return true;
  },

  async reorder(ids) {
    const first = get().profiles[0]?.id;
    // The main profile stays first; only `setMain` changes it.
    const rest = ids.filter(id => id !== first);
    await reorderProfiles(await services().db, first ? [first, ...rest] : rest);
    await get().load();
  },

  async setVersionShown(id, until, shown) {
    const db = await services().db;
    await setVersionShown(db, id, until, shown);
    const versions = await listVersions(db, id);
    set(state => ({ versions: { ...state.versions, [id]: versions } }));
  },

  async forCircle(circleId) {
    const chosen = await circleProfile(await services().db, circleId);
    const { profiles } = get();
    return profiles.find(p => p.id === chosen) ?? profiles[0] ?? null;
  },

  async setCircle(circleId, profileId) {
    if (!get().profiles.some(p => p.id === profileId)) return;
    await setCircleProfile(await services().db, circleId, profileId);
  },

  reset() {
    set({ ...EMPTY });
  },
}));

/** The circles that see a profile; for the delete confirm and "Used by". */
export async function circlesUsing(profileId: string): Promise<string[]> {
  const first = useProfiles.getState().profiles[0]?.id;
  return circlesWithProfile(
    await services().db,
    profileId,
    profileId === first,
  );
}
