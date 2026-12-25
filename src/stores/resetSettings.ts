// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → General → Reset: every choice about how the app looks, feels and shares goes back to
 * how a new phone has it. Your reading, circles, messages, profiles (with their colours), reading
 * goals, blocked people, earned gems and Bloom all stay, and so do the walkthroughs already seen.
 */
import { DEFAULT_LOOK } from '../domain/look';
import { useAppearance } from './appearance';
import { useGems } from './gems';
import { useHello } from './hello';
import { useNotificationPrefs } from './notificationPrefs';
import { usePeople } from './people';
import { useWalkthroughs } from './walkthroughs';

export async function resetSettings(): Promise<void> {
  // What others can see goes first, so it is off even if a later write fails.
  await useHello.getState().setVisible(false);
  await useHello.getState().followActiveProfile();
  const look = useAppearance.getState();
  await look.setInternet(DEFAULT_LOOK.internet);
  await look.choose('system');
  await look.chooseTheme(DEFAULT_LOOK.theme);
  await look.setDialIntro(DEFAULT_LOOK.dialIntro);
  await look.setHaptics(DEFAULT_LOOK.haptics);
  await look.setCelebrations(DEFAULT_LOOK.celebrations);
  await look.setOpeningTab('Log');
  await useGems.getState().resetPrefs();
  await useNotificationPrefs.getState().restoreDefaults();
  await usePeople.getState().setRememberNearby(true);
  // Tips come back on; the walkthroughs already seen stay seen.
  await useWalkthroughs.getState().setShowTips(true);
}
