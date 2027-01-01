// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { isEmulatorSync } from 'react-native-device-info';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LAUNCH_COVER_CAP_MS, launchReady } from './domain/launchGate';
import { openDb } from './data/db';
import { saveIncomingChat } from './data/messages';
import { listCircleIds } from './data/circles';
import { useStartTab } from './features/useStartTab';
import { TopFade } from './ui/TopFade';
import { MainTabs } from './features/MainTabs';
import { currentRouteName, navigationRef } from './features/navigationRef';
import { attachNotificationTaps } from './features/notificationTaps';
import { Ending } from './features/onboarding/Ending';
import { OnboardingNavigator } from './features/onboarding/OnboardingNavigator';
import { FakeMeshNetwork } from './mesh/FakeMeshService';
import type {
  IncomingChat,
  IncomingDirect,
  MeshService,
} from './mesh/MeshService';
import { OfflineMeshService } from './mesh/OfflineMeshService';
import { mirrored } from './stores/mirroredMesh';
import { NotifyKitNotifier } from './notify/NotifyKitNotifier';
import { attachBloom } from './stores/bloom';
import { attachChat } from './stores/chat';
import { attachDirect } from './stores/direct';
import { attachFriends, persistIncomingDirect } from './stores/friends';
import { attachCatchingUp } from './stores/catchingUp';
import { attachLoans } from './stores/loans';
import { attachHello, takeHello } from './stores/hello';
import { attachNotices } from './stores/notices';
import { attachNotifyAsk } from './stores/notifyPermission';
import { attachNotify } from './stores/notify';
import { useNotificationPrefs } from './stores/notificationPrefs';
import { configureDebug } from './stores/debug';
import { attachEvents } from './stores/events';
import { attachSuggestions } from './stores/suggestions';
import { attachGems, useGems } from './stores/gems';
import { attachPastedList } from './stores/pastedList';
import {
  attachLibrary,
  attachMissingCovers,
  useLibrary,
} from './stores/library';
import { useLaunch } from './stores/launch';
import { attachListening } from './stores/listening';
import { attachSyncHealth } from './stores/syncHealth';
import { useAppearance } from './stores/appearance';
import { useArrivals } from './stores/arrivals';
import { useIdentity } from './stores/identity';
import { attachLog, useLog } from './stores/log';
import { attachLogDraft, useLogDraft } from './stores/logDraft';
import { attachNearby } from './stores/nearby';
import { attachLists } from './stores/lists';
import { attachPeople } from './stores/people';
import { attachCircle, attachCircleCovers } from './stores/circle';
import { attachCircles } from './stores/circles';
import { useCrashReport } from './stores/crashReport';
import { useSetupAgain } from './stores/setupAgain';
import { othersAllowed, useOtherLibraries } from './stores/otherLibraries';
import { useSyncAsk } from './stores/syncAsk';
import { setOtherLibraries } from './data/otherLibraries';
import { asJpeg } from './ui/bookPhoto';
import { useGoalsPage } from './stores/goalsPage';
import { configureServices } from './stores/services';
import { attachStats } from './stores/stats';
import { deviceTimeZone } from './stores/device';
import { useWalkthroughs } from './stores/walkthroughs';
import { haptics, setHapticsEnabled } from './ui/haptics';
import { Celebrations } from './features/Celebrations';
import { LaunchReveal } from './ui/LaunchReveal';
import { useNavigationStyles } from './ui/navigation';
import { ThemeChoiceProvider, useColors } from './ui/theme';

const db = openDb();
const persistChat = async (chat: IncomingChat) =>
  saveIncomingChat(await db, chat);
// Hellos (Visible nearby) and friend signals are handled on the way in and never stored as chat.
const persistDirect = async (direct: IncomingDirect) =>
  (await takeHello(direct)) ? false : persistIncomingDirect(direct);

function createMesh(): MeshService {
  // Simulators have no Bluetooth, so they run the in-memory fake.
  if (isEmulatorSync()) {
    const fake = new FakeMeshNetwork().createDevice('off1simulator');
    fake.setChatSink(persistChat);
    fake.setDirectSink(persistDirect);
    return fake;
  }
  return new OfflineMeshService({
    circleIds: async () => listCircleIds(await db),
    saveIncomingChat: persistChat,
    saveIncomingDirect: persistDirect,
  });
}

const mesh = createMesh();

// Every store listens before the mesh starts, so no event is missed.
const notifier = new NotifyKitNotifier();
// Circles keep their last copy for while the mesh is off (2026-12-15).
configureServices({ mesh: mirrored(mesh, db), db, notifier });
if (__DEV__) configureDebug(mesh);
attachCircles();
attachCircle();
attachChat();
attachDirect();
attachFriends();
attachLoans();
attachCatchingUp();
attachHello();
attachNotices();
attachNotifyAsk();
attachStats();
attachNearby();
attachPeople();
attachLists();
attachEvents();
attachSuggestions();
attachLibrary();
attachMissingCovers();
attachCircleCovers();
attachLog();
attachGems();
attachPastedList();
attachBloom();
attachNotify({
  focusedRoute: () => currentRouteName(),
});
attachNotificationTaps(notifier);
attachListening();
// Keeps nearby sync up while the app is open, and knows what stands in its way.
attachSyncHealth();
// The Haptics switch in Settings reaches every haptic, wherever it plays.
useAppearance.subscribe(state => setHapticsEnabled(state.haptics));
useArrivals.subscribe(() => haptics.arrived());
useAppearance
  .getState()
  .restore()
  .catch(error => console.warn('[appearance]', error));
// What walkthroughs this phone has seen, and today counted for the hold tip (spec F10).
useWalkthroughs
  .getState()
  .load(Date.now(), deviceTimeZone())
  .catch(error => console.warn('[walkthroughs]', error));
// A report saved when the app last crashed waits for MainTabs to ask about it (spec F17).
useCrashReport
  .getState()
  .load()
  .catch(error => console.warn('[crash]', error));
// Whether the goals questions have opened this year (F22).
useGoalsPage
  .getState()
  .load()
  .catch(error => console.warn('[goals]', error));
// Whether this phone has taken the new setup, or said no to it (1.2).
useSetupAgain
  .getState()
  .load()
  .catch(error => console.warn('[setup]', error));
// Whether the reader was told of the libraries asked after Open Library (2026-12-30).
setOtherLibraries(othersAllowed, asJpeg);
useOtherLibraries
  .getState()
  .load()
  .catch(error => console.warn('[libraries]', error));
// Whether the note about sync has been shown (1.2).
useSyncAsk
  .getState()
  .load()
  .catch(error => console.warn('[sync]', error));
useNotificationPrefs
  .getState()
  .load()
  .catch(error => console.warn('[notifications]', error));
useLog
  .getState()
  .restoreTimer()
  .catch(error => console.warn('[log]', error));
// A Log reading session left open comes back waiting behind the dial (1.0.0).
attachLogDraft();
useLogDraft
  .getState()
  .restoreDraft()
  .catch(error => console.warn('[logDraft]', error));

function Root() {
  const phase = useIdentity(state => state.phase);
  const bootstrap = useIdentity(state => state.bootstrap);
  // The logo stays up until the app has loaded and knows its light or dark choice, then reveals.
  const themed = useAppearance(state => state.restored);
  const gemsReady = useGems(state => state.restored);
  // Then, on a phone that has set up, until the library and Log's first covers are drawn (8 s
  // at most, the logo turning slowly meanwhile), so no cover pops in behind the reveal.
  const base = phase !== 'loading' && themed && gemsReady;
  const libraryLoaded = useLibrary(state => state.loaded);
  const coversReady = useLaunch(state => state.coversReady);
  // Only Log draws those covers, so opening on another tab has none to wait for.
  const opensOnLog = useStartTab() === 'Log';
  const [capped, setCapped] = useState(false);
  useEffect(() => {
    if (!base) return;
    const timer = setTimeout(() => setCapped(true), LAUNCH_COVER_CAP_MS);
    return () => clearTimeout(timer);
  }, [base]);
  const ready =
    phase === 'onboarding' || phase === 'failed'
      ? base
      : launchReady({
          base,
          libraryLoaded,
          coversWanted: opensOnLog ? 1 : 0,
          coversLoaded: opensOnLog && coversReady ? 1 : 0,
          waitedMs: capped ? LAUNCH_COVER_CAP_MS : 0,
        });

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <LaunchReveal
      ready={ready}
      // On a first launch Welcome takes the logo over and moves it into place, instead of the zoom.
      handoff={phase === 'onboarding'}
      message={
        phase === 'failed'
          ? "Stoddle couldn't open your books. Close it and open it again."
          : null
      }
    >
      {/* Not before the saved choices are in: the tabs read the opening tab only as they mount. */}
      <Content phase={base ? phase : 'loading'} />
      {/* Setup's end, over the app it opens onto (1.2). */}
      <Ending />
    </LaunchReveal>
  );
}

/** Refused Bluetooth no longer takes over the app: the sync line and Settings lead back to it. */
function Content({ phase }: { phase: string }) {
  const again = useSetupAgain(state => state.taking !== null);
  if (phase === 'loading' || phase === 'failed') return null;
  return phase === 'onboarding' || again ? (
    <OnboardingNavigator />
  ) : (
    <MainTabs />
  );
}

const rootStyle = { flex: 1 };

/**
 * The theme reaches every screen through the theme context. Each theme has its own accent; Old
 * book's is buckram. A profile's colour is only its picture's.
 */
export default function App() {
  const theme = useAppearance(state => state.theme);
  const choice = useMemo(
    () => ({ theme, accent: 'buckram' as const }),
    [theme],
  );
  return (
    <ThemeChoiceProvider value={choice}>
      <Shell />
    </ThemeChoiceProvider>
  );
}

function Shell() {
  const colors = useColors();
  const { theme } = useNavigationStyles();
  // The dial's hold-and-turn runs on the UI thread through Gesture Handler, which needs this root.
  return (
    <GestureHandlerRootView style={rootStyle}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <StatusBar barStyle={colors.statusBar} />
          <NavigationContainer ref={navigationRef} theme={theme}>
            <Root />
          </NavigationContainer>
          <TopFade />
          <Celebrations />
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
