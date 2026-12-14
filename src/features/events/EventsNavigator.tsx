// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useNavigationStyles } from '../../ui/navigation';

import { EventDetailScreen } from './EventDetailScreen';
import { EventFormScreen } from './EventFormScreen';
import { EventsListScreen } from './EventsListScreen';

export type EventsParams = {
  EventsList: undefined;
  EventDetail: { circleId: string; eventId: string; n: number };
  /** No event id plans a new meetup; a circle id preselects the circle. */
  EventForm: { circleId?: string; eventId?: string };
};

const Stack = createNativeStackNavigator<EventsParams>();

export function EventsNavigator() {
  const { stackScreenOptions, solidHeader } = useNavigationStyles();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen
        name="EventsList"
        component={EventsListScreen}
        options={{ title: 'Events' }}
      />
      <Stack.Screen
        name="EventDetail"
        component={EventDetailScreen}
        options={{ title: 'Meetup' }}
      />
      <Stack.Screen
        name="EventForm"
        component={EventFormScreen}
        options={({ route }) => ({
          ...solidHeader,
          title: route.params.eventId ? 'Edit meetup' : 'Plan a meetup',
        })}
      />
    </Stack.Navigator>
  );
}
