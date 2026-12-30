// SPDX-License-Identifier: AGPL-3.0-or-later
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { useNavigationStyles } from '../ui/navigation';
import { useColors } from '../ui/theme';
import { EventsNavigator } from './events/EventsNavigator';
import { LogNavigator } from './log/LogNavigator';
import { MeNavigator } from './me/MeNavigator';
import { MessagesNavigator } from './messages/MessagesNavigator';
import { CrashAsk } from './CrashAsk';
import { GoalsHost } from './goals/GoalsHost';
import { InvitationHost } from './onboarding/InvitationHost';
import { LibrariesNoteHost } from './LibrariesNote';
import { FindMeAsk, SyncNoteHost } from './SyncAskHost';
import { useDialYear } from './goals/useDialYear';
import { CirclesNavigator } from './circles/CirclesNavigator';
import { HowWasItCard } from './log/HowWasItCard';
import { TransferPage } from './loans/TransferPage';
import { TransferSign } from './loans/TransferSign';
import { WhatCameBack } from './loans/WhatCameBack';
import { LogPage } from './log/LogPage';
import { ImportingPage } from './log/ImportingPage';
import { PhotographBookHost } from './scan/PhotographBook';
import { ScanPageHost } from './scan/ScanPage';
import { ProfileSheet } from './people/ProfileSheet';
import { NavDial, dialSceneStyle } from './NavDial';
import { DialPageGemsProvider, dialTabLayout } from './dialPageGems';
import { WalkthroughOverlay } from './walkthrough/WalkthroughOverlay';
import { WalkthroughTargetsProvider } from './walkthrough/targets';
import { useWalkthroughMilestones } from './walkthrough/useWalkthroughMilestones';
import {
  WalkthroughWait,
  useIntroWait,
} from './walkthrough/useWalkthroughVisit';
import { useAppearance } from '../stores/appearance';
import { useLoadTabs } from '../stores/bookTabs';
import { useIdentity } from '../stores/identity';
import { useEnding } from '../stores/ending';
import { useImporting } from '../stores/importing';
import { useLaunchHandoff } from '../ui/LaunchReveal';
import { GEMS, newlyEarned } from '../domain/gems';
import type { GemId } from '../domain/gems';
import { useDialGems, useGems } from '../stores/gems';
import { TAB_SCENES } from './tabSwipe';
import { useSlide } from './useSlide';
import { useTabBadges } from './useTabBadges';
import { useStartTab } from './useStartTab';
import type { TabName } from './tabBadges';
import { BookMenuHost } from './log/BookMenuHost';

const routeOf = (id: GemId): TabName =>
  GEMS.find(gem => gem.id === id)?.route ?? 'Log';

const Tab = createBottomTabNavigator();

export function MainTabs() {
  const colors = useColors();
  const { headerTitleStyle } = useNavigationStyles();
  const badges = useTabBadges();
  useSlide();
  // The dial shows itself off once, right after onboarding, unless turned off on Me. Other
  // launches stay still but for Log's cover settling onto its shelf.
  const launched = useLaunchHandoff().revealed;
  // The end of setup plays over the app the same way (1.2).
  const ended = useEnding(state => state.stage === 'off');
  const revealed = launched && ended;
  const dialIntro = useAppearance(state => state.dialIntro);
  const onboarded = useIdentity(state => state.onboardedThisLaunch);
  // The Importing page covers the dial: its intro and the walkthroughs wait until it closes (1.2).
  const inFront = useImporting(state => !state.open);
  const shown = revealed && inFront;
  const intro = shown && dialIntro && onboarded;
  // How many times each tab's icon has played. Choosing a tab, or tapping it again, plays it.
  const [plays, setPlays] = useState<Partial<Record<string, number>>>({});
  const firstFocus = useRef(true);
  const play = useCallback(
    (name: string) =>
      setPlays(current => ({ ...current, [name]: (current[name] ?? 0) + 1 })),
    [],
  );

  const year = useDialYear(shown);
  const opening = useStartTab();
  useWalkthroughMilestones();
  // Covers wear their tabs on every page, whichever opens first.
  useLoadTabs();

  // The dial shows your gems, in your order; gems earned since the last launch arrive last.
  const dialGems = useDialGems();
  const seen = useGems(state => state.seen);
  const earned = useGems(state => state.earned);
  const markSeen = useGems(state => state.markSeen);
  // Walkthroughs wait for the launch reveal and the dial's intro: the basics follows it.
  const { wait: walkthroughWait, introShown } = useIntroWait(shown, intro);
  const onIntroShown = useCallback(() => {
    markSeen();
    introShown();
  }, [markSeen, introShown]);
  const gems = useMemo(() => dialGems.map(routeOf), [dialGems]);
  const fresh = useMemo(
    () => newlyEarned(seen, earned).map(routeOf),
    [seen, earned],
  );

  // The dial stands in for the tab bar: it reads the badges and plays the open tab's icon.
  const renderDial = useCallback(
    (props: BottomTabBarProps) => (
      <>
        {/* The Log reading page sits under the dial, so its gems stay in reach. */}
        <LogPage />
        <WhatCameBack />
        <BookMenuHost />
        <HowWasItCard />
        <NavDial
          {...props}
          signalReady={revealed}
          badges={badges}
          plays={plays}
          intro={intro}
          gems={gems}
          fresh={fresh}
          year={year}
          onIntroShown={onIntroShown}
        />
        {/* Over the dial too: while Shelf's covers come, there is nowhere else to go yet (1.1). */}
        <ImportingPage />
        {/* Over the dial and Log reading: the scanner has a dial of its own (1.1). */}
        <ScanPageHost />
        {/* The same for the camera and corners of a book's own photos (1.2). */}
        <PhotographBookHost />
        {/* What goes across with a lent book: its waiting screen, or a small ring (1.2). */}
        <TransferPage />
        <TransferSign />
        {/* Over the dial, which it opens from: the goals questions have none (1.2). */}
        <GoalsHost />
        {/* The new setup, offered once to a phone that is set up already (1.2). */}
        <InvitationHost wait={walkthroughWait} />
        {/* What is said once about sync (1.2). */}
        <FindMeAsk />
        <SyncNoteHost wait={walkthroughWait} />
        {/* The libraries asked after Open Library, said once (2026-12-30). */}
        <LibrariesNoteHost wait={walkthroughWait} />
        {/* Over the dial, so its dim covers it too, with the hole the only clear spot. */}
        <WalkthroughOverlay />
      </>
    ),
    [
      badges,
      plays,
      revealed,
      intro,
      gems,
      fresh,
      year,
      walkthroughWait,
      onIntroShown,
    ],
  );

  return (
    <DialPageGemsProvider>
      <WalkthroughTargetsProvider>
        <WalkthroughWait.Provider value={walkthroughWait}>
          <Tab.Navigator
            // Log unless Settings → General → Opening tab says otherwise: the app is first a log of
            // what you're reading now. Only read when the tabs first mount.
            initialRouteName={opening}
            tabBar={renderDial}
            screenLayout={dialTabLayout}
            screenOptions={{
              ...TAB_SCENES,
              headerTitleAlign: 'center',
              headerStyle: { backgroundColor: colors.paper },
              headerShadowVisible: false,
              headerTitleStyle,
              // Every tab runs the full height under the floating dial; screens pad their own content.
              // See-through, so the page leaving shows beside the one coming in, each on its own paper.
              sceneStyle: dialSceneStyle('transparent'),
            }}
            screenListeners={({ navigation, route }) => ({
              // A tap on the tab already open plays its icon again; a new tab plays when it gains focus.
              tabPress: () => {
                if (navigation.isFocused()) play(route.name);
              },
              // The first focus is the opening tab under the launch reveal, which stays still.
              focus: () => {
                if (firstFocus.current) firstFocus.current = false;
                else play(route.name);
              },
            })}
          >
            <Tab.Screen
              name="Log"
              component={LogNavigator}
              options={{ headerShown: false }}
            />
            <Tab.Screen
              name="Circles"
              component={CirclesNavigator}
              options={{ headerShown: false }}
            />
            <Tab.Screen
              name="Messages"
              component={MessagesNavigator}
              options={{ headerShown: false }}
            />
            <Tab.Screen
              name="Events"
              component={EventsNavigator}
              options={{ headerShown: false }}
            />
            <Tab.Screen
              name="Me"
              component={MeNavigator}
              options={{ headerShown: false }}
            />
          </Tab.Navigator>
        </WalkthroughWait.Provider>
      </WalkthroughTargetsProvider>
      <ProfileSheet />
      <CrashAsk wait={walkthroughWait} />
    </DialPageGemsProvider>
  );
}
