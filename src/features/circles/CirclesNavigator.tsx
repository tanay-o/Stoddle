// SPDX-License-Identifier: AGPL-3.0-or-later
/** The Circles tab: your circles, and each circle's own pages stacked on top. */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useNavigationStyles } from '../../ui/navigation';
import { AddCircleBookScreen } from '../circle/AddCircleBookScreen';
import { CircleCopyScreen } from '../circle/CircleCopyScreen';
import { CircleCodeScreen } from '../circle/CircleCodeScreen';
import { CircleChatScreen } from '../circle/CircleChatScreen';
import { CircleScreen } from '../circle/CircleScreen';
import { InviteScreen } from '../circle/InviteScreen';
import { PickShelfBookScreen } from '../circle/PickShelfBookScreen';
import { MembersScreen } from '../circle/MembersScreen';
import { CreateCircleScreen } from '../home/CreateCircleScreen';
import { HomeScreen } from '../home/HomeScreen';
import { JoinCircleScreen } from '../home/JoinCircleScreen';

export type CirclesParams = {
  CirclesList: undefined;
  /** `shelfBookId`: the book just picked from your shelf (1.1); the form takes it and clears it. */
  CreateCircle: { shelfBookId?: string } | undefined;
  JoinCircle: undefined;
  /** A circle as a group chat. With a `bookId`, it opens on that book and its chat. */
  CircleHome: { bookId?: string } | undefined;
  /** Circle info, as a group's info in Messages: members, code, leaderboard, details, Leave. */
  CircleInfo: undefined;
  /**
   * With a `bookId`, edits that book instead. With `suggest`, a member suggests one; with a
   * `suggestionId`, an admin changes it before adding it (F18).
   */
  AddCircleBook:
    | {
        bookId?: string;
        shelfBookId?: string;
        suggest?: true;
        suggestionId?: string;
      }
    | undefined;
  /** Your library, to pick a circle's book from (1.1), without those `circleId` already reads. */
  PickShelfBook: {
    returnTo: 'CreateCircle' | 'AddCircleBook';
    circleId?: string;
  };
  /** An admin's copy of one of its books, from their photos (2026-12-30). */
  CircleCopy: { bookId: string };
  Members: undefined;
  Invite: undefined;
  CircleCode: undefined;
};

const Stack = createNativeStackNavigator<CirclesParams>();

export function CirclesNavigator() {
  const { stackScreenOptions, solidHeader } = useNavigationStyles();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen
        name="CirclesList"
        component={HomeScreen}
        options={{ title: 'Circles' }}
      />
      <Stack.Screen
        name="CreateCircle"
        component={CreateCircleScreen}
        options={{ ...solidHeader, title: 'New circle' }}
      />
      <Stack.Screen
        name="JoinCircle"
        component={JoinCircleScreen}
        options={{ ...solidHeader, title: 'Join a circle' }}
      />
      <Stack.Screen
        name="CircleHome"
        component={CircleChatScreen}
        options={{ title: 'Circle' }}
      />
      <Stack.Screen
        name="CircleInfo"
        component={CircleScreen}
        options={{ title: 'Circle info' }}
      />
      <Stack.Screen
        name="AddCircleBook"
        component={AddCircleBookScreen}
        options={{ ...solidHeader, title: 'Add a book' }}
      />
      <Stack.Screen
        name="PickShelfBook"
        component={PickShelfBookScreen}
        options={{ ...solidHeader, title: 'From your shelf' }}
      />
      <Stack.Screen
        name="CircleCopy"
        component={CircleCopyScreen}
        options={{ title: '' }}
      />
      <Stack.Screen
        name="Members"
        component={MembersScreen}
        options={{ title: 'Members' }}
      />
      <Stack.Screen
        name="Invite"
        component={InviteScreen}
        options={{ ...solidHeader, title: 'Invite a friend' }}
      />
      <Stack.Screen
        name="CircleCode"
        component={CircleCodeScreen}
        options={{ title: 'Circle code' }}
      />
    </Stack.Navigator>
  );
}
