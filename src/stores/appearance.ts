// SPDX-License-Identifier: AGPL-3.0-or-later
import { Appearance } from 'react-native';
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import {
  DEFAULT_LOOK,
  parseInternet,
  parseSwitch,
  parseTheme,
} from '../domain/look';
import type { InternetChoice, Look, ThemeName } from '../domain/look';
import { parseStartTab } from '../domain/startTab';
import type { StartTab } from '../domain/startTab';
import { services } from './services';

/** Follow the phone, or always light or dark. Kept on this phone only. */
export type AppearanceChoice = 'system' | 'light' | 'dark';

export const KV_APPEARANCE = 'appearance';
export const KV_THEME = 'look_theme';
export const KV_DIAL_INTRO = 'look_dial_intro';
export const KV_HAPTICS = 'look_haptics';
export const KV_CELEBRATIONS = 'look_celebrations';
export const KV_INTERNET = 'internet.lookups';
export const KV_OPENING_TAB = 'opening_tab';
/**
 * Retired (spec F10): the Reading now cover's swipe hint became the firstBook walkthrough.
 * Kept so the row older phones saved is understood; nothing reads or writes it now.
 */
export const KV_SWIPE_HINT = 'log_swipe_hint_seen';

const CHOICES: AppearanceChoice[] = ['system', 'light', 'dark'];

interface AppearanceState extends Look {
  choice: AppearanceChoice;
  /** True once the saved look has been read (or failed to be), so the launch can reveal in it. */
  restored: boolean;
  /** Reads the saved look. Call once at start-up, before the launch layer goes. */
  restore(): Promise<void>;
  choose(choice: AppearanceChoice): Promise<void>;
  chooseTheme(theme: ThemeName): Promise<void>;
  setDialIntro(on: boolean): Promise<void>;
  setHaptics(on: boolean): Promise<void>;
  setCelebrations(on: boolean): Promise<void>;
  setInternet(choice: InternetChoice): Promise<void>;
  /** The tab the app opens on. Read with the look, so it is known before the launch ends. */
  openingTab: StartTab;
  setOpeningTab(tab: StartTab): Promise<void>;
  /** Back to the defaults, without saving: Reset this phone has just wiped storage. */
  forget(): void;
}

/**
 * The override reaches the native side too, so pickers, alerts and the keyboard match the app.
 * `useColors()` reads the result through `useColorScheme()`.
 */
function apply(choice: AppearanceChoice): void {
  Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
}

async function save(key: string, value: string): Promise<void> {
  await kvSet(await services().db, key, value);
}

export const useAppearance = create<AppearanceState>()(set => ({
  choice: 'system',
  ...DEFAULT_LOOK,
  restored: false,
  openingTab: 'Log',

  async restore() {
    try {
      const db = await services().db;
      // 0.9.2 dropped the font choice; a font saved before then is ignored.
      const [
        saved,
        dialIntro,
        haptics,
        internet,
        celebrations,
        openingTab,
        theme,
      ] = await Promise.all(
        [
          KV_APPEARANCE,
          KV_DIAL_INTRO,
          KV_HAPTICS,
          KV_INTERNET,
          KV_CELEBRATIONS,
          KV_OPENING_TAB,
          KV_THEME,
        ].map(key => kvGet(db, key)),
      );
      const choice = CHOICES.find(c => c === saved) ?? 'system';
      // Following the phone needs no override; resetting one here would only re-read a value
      // React Native may not have settled yet.
      if (choice !== 'system') apply(choice);
      set({
        choice,
        theme: parseTheme(theme),
        dialIntro: parseSwitch(dialIntro, DEFAULT_LOOK.dialIntro),
        haptics: parseSwitch(haptics, DEFAULT_LOOK.haptics),
        celebrations: parseSwitch(celebrations, DEFAULT_LOOK.celebrations),
        internet: parseInternet(internet),
        openingTab: parseStartTab(openingTab),
      });
    } finally {
      set({ restored: true });
    }
  },

  async choose(choice) {
    apply(choice);
    set({ choice });
    await save(KV_APPEARANCE, choice);
  },

  async chooseTheme(theme) {
    set({ theme });
    await save(KV_THEME, theme);
  },

  async setDialIntro(on) {
    set({ dialIntro: on });
    await save(KV_DIAL_INTRO, on ? '1' : '0');
  },

  async setHaptics(on) {
    set({ haptics: on });
    await save(KV_HAPTICS, on ? '1' : '0');
  },

  async setCelebrations(on) {
    set({ celebrations: on });
    await save(KV_CELEBRATIONS, on ? '1' : '0');
  },

  async setOpeningTab(openingTab) {
    set({ openingTab });
    await save(KV_OPENING_TAB, openingTab);
  },

  async setInternet(internet) {
    set({ internet });
    await save(KV_INTERNET, internet);
  },

  forget() {
    apply('system');
    set({
      choice: 'system',
      ...DEFAULT_LOOK,
      openingTab: 'Log',
    });
  },
}));
