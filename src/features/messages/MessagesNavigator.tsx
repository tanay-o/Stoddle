// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useNavigationStyles } from '../../ui/navigation';
import { MessagesScreen } from './MessagesScreen';
import { DirectChatScreen } from './DirectChatScreen';
import { NewMessageScreen } from './NewMessageScreen';
import { WaitingScreen } from './WaitingScreen';
import { PersonScreen } from '../people/PersonScreen';
import { CodesScreen } from '../codes/CodesScreen';
import { LendScreen } from '../loans/LendScreen';
import type { LendParams } from '../loans/LendScreen';

export type MessagesParams = {
  MessagesHome: undefined;
  /** Choose who to message (1.0.0). */
  NewMessage: { show?: 'nearby' } | undefined;
  Person: { address: string };
  /** A conversation with one person (0.10.0). */
  Direct: { address: string };
  /** Everything one person is waiting for, to answer in one place (F28). */
  Waiting: { address: string };
  /** Scan a person's or a circle's code (0.12.0), or show your own (1.2). */
  ScanCode: { side?: 'mine' } | undefined;
  /** Lend a book to the friend in this chat (2026-12-02). */
  Lend: LendParams;
};

const Stack = createNativeStackNavigator<MessagesParams>();

export function MessagesNavigator() {
  const { stackScreenOptions, solidHeader } = useNavigationStyles();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen
        name="MessagesHome"
        component={MessagesScreen}
        // The page draws the large title itself: the system's left a gap over an empty list and
        // hid the search field until a drag, and Android has none (1.0.0).
        options={{ title: '' }}
      />
      <Stack.Screen
        name="NewMessage"
        component={NewMessageScreen}
        options={{ title: 'New message' }}
      />
      <Stack.Screen
        name="Direct"
        component={DirectChatScreen}
        options={{ ...solidHeader, title: '' }}
      />
      <Stack.Screen
        name="Waiting"
        component={WaitingScreen}
        // Rows answer with a swipe, so here only the left edge goes back.
        options={{ title: '', fullScreenGestureEnabled: false }}
      />
      <Stack.Screen
        name="ScanCode"
        options={({ route }) => ({
          ...solidHeader,
          title: route.params?.side === 'mine' ? 'My code' : 'Scan',
        })}
      >
        {({ navigation, route }) => (
          <CodesScreen
            first={route.params?.side ?? 'scan'}
            onTitle={title => navigation.setOptions({ title })}
            onMessage={address => navigation.replace('Direct', { address })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="Lend"
        options={{ ...solidHeader, title: 'Lend a book' }}
      >
        {({ navigation, route }) => (
          <LendScreen
            params={route.params}
            onDone={() => navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="Person"
        component={PersonScreen}
        options={{ title: '' }}
      />
    </Stack.Navigator>
  );
}
