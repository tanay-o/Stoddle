// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup's pages. Which ones a reader sees, and in which order, is `domain/setupFlow`; each page goes
 * on through `useSetupNext`. The page that photographs a book is here too: the tabs have the other
 * one, and the two are never on screen together.
 */
import React, { useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useSetupAgain } from '../../stores/setupAgain';
import { useStartOver } from '../../stores/startOver';
import { duration } from '../../ui/motion';
import { PhotographBookHost } from '../scan/PhotographBook';
import { BringBackScreen } from './BringBackScreen';
import { BringScreen } from './BringScreen';
import { ClosingScreen } from './ClosingScreen';
import { FirstBookScreen } from './FirstBookScreen';
import { GenresScreen } from './GenresScreen';
import { InterestsScreen } from './InterestsScreen';
import { InternetScreen } from './InternetScreen';
import { LanguagesScreen } from './LanguagesScreen';
import { LookColourScreen } from './LookColourScreen';
import { LookPickScreen } from './LookPickScreen';
import { LookScreen } from './LookScreen';
import { NameScreen } from './NameScreen';
import { NearbyScreen } from './NearbyScreen';
import { PicksScreen } from './PicksScreen';
import { ReadStyleScreen } from './ReadStyleScreen';
import { SetupPasteList } from './SetupPaste';
import { ShareScreen } from './ShareScreen';
import { ThemeScreen } from './ThemeScreen';
import { WelcomeScreen } from './WelcomeScreen';

export type OnboardingParams = {
  Welcome: undefined;
  /** Goodreads, StoryGraph, a Stoddle export, any other file, or a pasted list. */
  Bring: undefined;
  PasteList: undefined;
  /** After Start over: the copy saved a moment ago. */
  BringBack: undefined;
  Name: undefined;
  Look: undefined;
  /** Which letters, or which emoji. */
  LookPick: { kind: 'text' | 'emoji' };
  LookColour: undefined;
  Theme: undefined;
  Genres: undefined;
  /** Format and pace. */
  ReadStyle: undefined;
  Languages: undefined;
  Interests: undefined;
  Internet: undefined;
  Nearby: undefined;
  /** Which answers go on the card others see. */
  Share: undefined;
  FirstBook: undefined;
  Picks: undefined;
  Closing: undefined;
};

const Stack = createNativeStackNavigator<OnboardingParams>();

export function OnboardingNavigator() {
  const reduced = useReducedMotion();
  const [first] = useState<keyof OnboardingParams>(() =>
    useStartOver.getState().copy !== null
      ? 'BringBack'
      : useSetupAgain.getState().taking !== null
      ? 'Name'
      : 'Welcome',
  );
  return (
    <>
      <Stack.Navigator
        initialRouteName={first}
        screenOptions={{
          headerShown: false,
          animation: reduced ? 'fade' : 'slide_from_right',
          animationDuration: duration.standard,
        }}
      >
        <Stack.Screen
          name="Welcome"
          component={WelcomeScreen}
          options={{ animation: 'fade' }}
        />
        <Stack.Screen name="Bring" component={BringScreen} />
        <Stack.Screen name="PasteList" component={SetupPasteList} />
        <Stack.Screen name="BringBack" component={BringBackScreen} />
        <Stack.Screen name="Name" component={NameScreen} />
        {/* A swipe picks something on these three, so only the left edge goes back. */}
        <Stack.Screen
          name="Look"
          component={LookScreen}
          options={{ fullScreenGestureEnabled: false }}
        />
        <Stack.Screen
          name="LookPick"
          component={LookPickScreen}
          options={{ fullScreenGestureEnabled: false }}
        />
        <Stack.Screen
          name="LookColour"
          component={LookColourScreen}
          options={{ fullScreenGestureEnabled: false }}
        />
        <Stack.Screen name="Theme" component={ThemeScreen} />
        <Stack.Screen name="Genres" component={GenresScreen} />
        <Stack.Screen name="ReadStyle" component={ReadStyleScreen} />
        <Stack.Screen name="Languages" component={LanguagesScreen} />
        <Stack.Screen name="Interests" component={InterestsScreen} />
        <Stack.Screen name="Internet" component={InternetScreen} />
        <Stack.Screen name="Nearby" component={NearbyScreen} />
        <Stack.Screen name="Share" component={ShareScreen} />
        <Stack.Screen name="FirstBook" component={FirstBookScreen} />
        <Stack.Screen name="Picks" component={PicksScreen} />
        <Stack.Screen
          name="Closing"
          component={ClosingScreen}
          options={{ gestureEnabled: false }}
        />
      </Stack.Navigator>
      <PhotographBookHost />
    </>
  );
}
