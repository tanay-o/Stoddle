// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { duration } from '../../ui/motion';

import { DoneScreen } from './DoneScreen';
import { GenresScreen } from './GenresScreen';
import { GoalsScreen } from './GoalsScreen';
import { InterestsScreen } from './InterestsScreen';
import { InternetScreen } from './InternetScreen';
import { LookScreen } from './LookScreen';
import { NameScreen } from './NameScreen';
import { PermissionsScreen } from './PermissionsScreen';
import { PicksScreen } from './PicksScreen';
import { ReadStyleScreen } from './ReadStyleScreen';
import { RestoreScreen } from './RestoreScreen';
import { ShareScreen } from './ShareScreen';
import { ThemeScreen } from './ThemeScreen';
import { WelcomeScreen } from './WelcomeScreen';

export type OnboardingParams = {
  Welcome: undefined;
  /** Brings back profiles and books from a Stoddle export, then skips the profile builder. */
  Restore: undefined;
  Name: undefined;
  Look: undefined;
  /** restored: came from Restore, so it goes straight on to Internet. */
  Theme: { restored?: boolean } | undefined;
  Genres: undefined;
  ReadStyle: undefined;
  Interests: undefined;
  /** The reading goals (1.2). */
  Goals: undefined;
  Share: undefined;
  /** May Stoddle look books up online (1.2). */
  Internet: undefined;
  Permissions: undefined;
  /** The Stoddle picks, and where they go (1.2). */
  Picks: undefined;
  Done: undefined;
};

const Stack = createNativeStackNavigator<OnboardingParams>();

export function OnboardingNavigator() {
  const reduced = useReducedMotion();
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: reduced ? 'fade' : 'slide_from_right',
        animationDuration: duration.standard,
      }}
    >
      <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ animation: 'fade' }} />
      <Stack.Screen name="Restore" component={RestoreScreen} />
      <Stack.Screen name="Name" component={NameScreen} />
      <Stack.Screen name="Look" component={LookScreen} />
      <Stack.Screen name="Theme" component={ThemeScreen} />
      <Stack.Screen name="Genres" component={GenresScreen} />
      <Stack.Screen name="ReadStyle" component={ReadStyleScreen} />
      <Stack.Screen name="Interests" component={InterestsScreen} />
      <Stack.Screen name="Goals" component={GoalsScreen} />
      <Stack.Screen name="Share" component={ShareScreen} />
      <Stack.Screen name="Internet" component={InternetScreen} />
      <Stack.Screen name="Permissions" component={PermissionsScreen} />
      <Stack.Screen name="Picks" component={PicksScreen} />
      <Stack.Screen
        name="Done"
        component={DoneScreen}
        options={{ animation: 'fade', gestureEnabled: false }}
      />
    </Stack.Navigator>
  );
}
