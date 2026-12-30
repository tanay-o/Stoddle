// SPDX-License-Identifier: AGPL-3.0-or-later
import { ulid } from 'ulid';
import { create } from 'zustand';

import { KV_DISPLAY_NAME, kvGet, kvSet } from '../data/kv';
import { migrateKvProfile } from '../data/profiles';
import { wipeDb } from '../data/schema';
import type { PictureKind, ProfileLook } from '../domain/profile';
import { cleanAbout, isPictureKind, parseLook } from '../domain/profile';
import { emptyDraft, profileFromDraft } from '../domain/profiles';
import type { OnboardingDraft } from '../domain/profiles';
import type { SyncStatus } from '../domain/syncHealth';
import { validateDisplayName } from '../domain/validate';
import { toMeshError } from '../mesh/MeshError';
import { useAppearance } from './appearance';
import { useWalkthroughs } from './walkthroughs';
import { useNotificationPrefs } from './notificationPrefs';
import { useBloom } from './bloom';
import { useCrashReport } from './crashReport';
import { useGoalsPage } from './goalsPage';
import { useSetupAgain } from './setupAgain';
import { useOtherLibraries } from './otherLibraries';
import { useSyncAsk } from './syncAsk';
import { useOwnEmoji } from './ownEmoji';
import { useProfiles } from './profiles';
import { services } from './services';

export const KV_PROFILE_PICTURE = 'profile_picture';
export const KV_PROFILE_SYMBOL = 'profile_symbol';
export const KV_PROFILE_COLOUR = 'profile_colour';
export const KV_PROFILE_ABOUT = 'profile_about';

export type IdentityPhase = 'loading' | 'onboarding' | 'ready' | 'failed';
/** The mesh itself, open from launch with its radios off. */
export type MeshStatus = 'idle' | 'starting' | 'running' | 'failed';

interface IdentityState {
  phase: IdentityPhase;
  name: string | null;
  pendingName: string | null;
  pendingDraft: OnboardingDraft | null;
  /** One line About, up to 80 characters; '' when none. */
  about: string;
  picture: PictureKind;
  symbol: ProfileLook['symbol'];
  colour: ProfileLook['colour'];
  address: string | null;
  meshStatus: MeshStatus;
  /** The radios (2026-12-28): off at every launch, and on only once the reader taps Start sync. */
  sync: SyncStatus;
  error: string | null;
  /** Onboarding finished in this launch: the dial shows itself off only then. */
  onboardedThisLaunch: boolean;
  bootstrap(): Promise<void>;
  /** A name alone makes a plain Personal profile; onboarding passes everything it gathered. */
  completeOnboarding(input: string | OnboardingDraft): Promise<boolean>;
  /**
   * Saves what setup gathered and stays in setup, so its last page can wait for the books. The
   * phone counts as set up from here: closing the app loses nothing.
   */
  saveSetup(input: string | OnboardingDraft): Promise<boolean>;
  /** Leaves setup for the app. */
  enterApp(): void;
  /** Saves a new display name on this phone. Circles hear of it through `changeMyName`. */
  rename(name: string): Promise<boolean>;
  /** Saves the profile parts on this phone. Circles hear of it through `changeMyProfile`. */
  saveProfile(patch: {
    about?: string;
    picture?: PictureKind;
    look?: ProfileLook;
  }): Promise<void>;
  /** Opens the mesh with its radios off. Asks for nothing and sends nothing. */
  startMesh(): Promise<boolean>;
  /** Start sync: turns the radios on. Resolves true when they are. Only for a reader who asked. */
  startSync(): Promise<boolean>;
  /** Stop sync: the mesh stays open, so circles and waiting messages are still there. */
  stopSync(): Promise<void>;
  reset(): Promise<void>;
}

const INITIAL = {
  phase: 'loading' as IdentityPhase,
  name: null,
  pendingName: null,
  pendingDraft: null as OnboardingDraft | null,
  about: '',
  picture: 'initials' as PictureKind,
  symbol: null as ProfileLook['symbol'],
  colour: null as ProfileLook['colour'],
  address: null,
  meshStatus: 'idle' as MeshStatus,
  sync: 'off' as SyncStatus,
  error: null,
  onboardedThisLaunch: false,
};

/** The start of sync under way, so a second tap joins it. */
let startingSync: Promise<boolean> | null = null;

export const useIdentity = create<IdentityState>()((set, get) => ({
  ...INITIAL,

  async bootstrap() {
    // Android may have woken the app and brought sync up before the first screen.
    const { phase, meshStatus } = get();
    if (
      phase === 'ready' &&
      (meshStatus === 'running' || meshStatus === 'starting')
    )
      return;
    try {
      const database = await services().db;
      const name = await kvGet(database, KV_DISPLAY_NAME);
      if (name === null) {
        set({ phase: 'onboarding' });
        return;
      }
      // Home appears at once. The mesh comes up behind it.
      const [about, picture, symbol, colour] = await Promise.all([
        kvGet(database, KV_PROFILE_ABOUT),
        kvGet(database, KV_PROFILE_PICTURE),
        kvGet(database, KV_PROFILE_SYMBOL),
        kvGet(database, KV_PROFILE_COLOUR),
      ]);
      const look = parseLook(symbol, colour);
      // Before 0.10.0 the one profile lived in kv: it becomes Personal, every value kept.
      await migrateKvProfile(database, Date.now());
      await useProfiles.getState().load();
      set({
        phase: 'ready',
        name,
        about: cleanAbout(about),
        picture: isPictureKind(picture) ? picture : 'initials',
        symbol: look.symbol,
        colour: look.colour,
        ...mirrorActive(),
      });
      get().startMesh();
    } catch (error) {
      set({ phase: 'failed', error: String(error) });
    }
  },

  async startMesh() {
    set({ meshStatus: 'starting', error: null });
    try {
      const address = await services().mesh.start();
      set({ meshStatus: 'running', address });
      return true;
    } catch (error) {
      set({ meshStatus: 'failed', error: toMeshError(error).message });
      return false;
    }
  },

  startSync() {
    startingSync ??= (async () => {
      set({ sync: 'starting', error: null });
      await meshReady();
      if (get().meshStatus !== 'running' && !(await get().startMesh())) {
        set({ sync: 'failed' });
        return false;
      }
      try {
        const address = await services().mesh.startSync();
        set({ sync: 'on', address });
        return true;
      } catch (error) {
        const { code, message } = toMeshError(error);
        set({
          sync: code === 'BLUETOOTH_DENIED' ? 'bluetooth_denied' : 'failed',
          error: message,
        });
        return false;
      }
    })().finally(() => {
      startingSync = null;
    });
    return startingSync;
  },

  async stopSync() {
    // A start under way ends first, or it would turn the radios on again after this.
    await startingSync;
    set({ sync: 'off' });
    await services().mesh.stopSync();
  },

  async completeOnboarding(input) {
    if (!(await get().saveSetup(input))) return false;
    get().enterApp();
    return true;
  },

  async saveSetup(input) {
    const draft = typeof input === 'string' ? emptyDraft(input) : input;
    if (!validateDisplayName(draft.name)) return false;
    const name = draft.name.trim();
    set({ pendingName: name, pendingDraft: draft });
    // Radios off: setup never starts sync. A mesh that can't open never holds the reader back.
    if (get().meshStatus !== 'running') await get().startMesh();
    const database = await services().db;
    const profiles = useProfiles.getState();
    if (profiles.profiles.length === 0) {
      const profile = profileFromDraft(
        draft,
        ulid(Date.now(), Math.random),
        Date.now(),
      );
      await profiles.create(profile);
      // Kept in kv too, as before 0.10.0, for anything that still reads it.
      await kvSet(database, KV_PROFILE_ABOUT, profile.about);
      await kvSet(database, KV_PROFILE_PICTURE, profile.picture);
      await kvSet(database, KV_PROFILE_SYMBOL, profile.symbol ?? '');
      await kvSet(database, KV_PROFILE_COLOUR, profile.colour);
    }
    await kvSet(database, KV_DISPLAY_NAME, name);
    // A phone set up here has seen this setup, so it is never invited to take it again.
    await useSetupAgain.getState().handled();
    // Nor told that sync has changed: here it always waited for them.
    await useSyncAsk.getState().noteHandled();
    // The Internet page here names every library.
    await useOtherLibraries.getState().tell();
    set({ name, pendingName: null, pendingDraft: null });
    return true;
  },

  enterApp() {
    set({ phase: 'ready', onboardedThisLaunch: true, ...mirrorActive() });
  },

  async rename(input) {
    if (!validateDisplayName(input)) return false;
    const name = input.trim();
    await kvSet(await services().db, KV_DISPLAY_NAME, name);
    const active = useProfiles.getState().active();
    if (active) await useProfiles.getState().update(active.id, { name });
    set({ name });
    return true;
  },

  async saveProfile(patch) {
    const database = await services().db;
    const next: Partial<IdentityState> = {};
    if (patch.about !== undefined) {
      next.about = cleanAbout(patch.about);
      await kvSet(database, KV_PROFILE_ABOUT, next.about);
    }
    if (patch.picture !== undefined) {
      next.picture = patch.picture;
      await kvSet(database, KV_PROFILE_PICTURE, patch.picture);
    }
    if (patch.look !== undefined) {
      const look = parseLook(patch.look.symbol, patch.look.colour);
      next.symbol = look.symbol;
      next.colour = look.colour;
      await kvSet(database, KV_PROFILE_SYMBOL, look.symbol ?? '');
      await kvSet(database, KV_PROFILE_COLOUR, look.colour ?? '');
    }
    const active = useProfiles.getState().active();
    if (active)
      await useProfiles.getState().update(active.id, {
        ...(next.about !== undefined && { about: next.about }),
        ...(next.picture !== undefined && { picture: next.picture }),
        ...(patch.look !== undefined && {
          symbol: next.symbol ?? null,
          ...(next.colour ? { colour: next.colour } : {}),
        }),
      });
    set(next);
  },

  async reset() {
    const { mesh, db } = services();
    await mesh.wipe();
    await wipeDb(await db);
    useAppearance.getState().forget();
    useWalkthroughs.getState().forget();
    useNotificationPrefs.getState().forget();
    useBloom.getState().reset();
    useProfiles.getState().reset();
    useOwnEmoji.getState().forget();
    useCrashReport.getState().forget();
    useGoalsPage.getState().forget();
    useSetupAgain.getState().forget();
    useSyncAsk.getState().forget();
    useOtherLibraries.getState().forget();
    set({ ...INITIAL, phase: 'onboarding' });
  },
}));

/** The active profile's name and look, for the screens that read them from here. */
function mirrorActive(): Partial<IdentityState> {
  const profiles = useProfiles.getState();
  const active = profiles.active();
  if (!active) return {};
  return {
    name: active.name,
    about: active.about,
    picture: active.picture,
    symbol: active.symbol,
    colour: active.colour,
  };
}

// Switching or editing a profile shows at once wherever the identity is read.
useProfiles.subscribe(() => {
  if (useIdentity.getState().phase === 'ready')
    useIdentity.setState(mirrorActive());
});

/** How long an action waits for sync to come up before it gives up. */
const MESH_WAIT_MS = 20_000;

/**
 * Resolves once sync has stopped starting, so an action tapped during start-up
 * waits for it instead of failing. It never rejects: the action's own check
 * reports a mesh that did not come up.
 */
export function meshReady(): Promise<void> {
  if (useIdentity.getState().meshStatus !== 'starting')
    return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      unsubscribe();
      resolve();
    };
    const timer = setTimeout(done, MESH_WAIT_MS);
    const unsubscribe = useIdentity.subscribe(state => {
      if (state.meshStatus !== 'starting') done();
    });
  });
}
