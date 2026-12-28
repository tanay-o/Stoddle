// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useNavigationStyles } from '../../ui/navigation';

import { AboutAppScreen } from './AboutAppScreen';
import { AboutEditScreen } from './AboutEditScreen';
import { AppearanceScreen } from './AppearanceScreen';
import { BlockedScreen } from './BlockedScreen';
import { FeedbackScreen } from './FeedbackScreen';
import { GeneralScreen } from './GeneralScreen';
import { NotificationSettingsScreen } from './NotificationSettingsScreen';
import { OpeningTabScreen } from './OpeningTabScreen';
import { PermissionsScreen } from './PermissionsScreen';
import { ProfileSettingsScreen } from './ProfileSettingsScreen';
import { CoversScreen } from './CoversScreen';
import { ReadingSettingsScreen } from './ReadingSettingsScreen';
import { ResetScreen } from './ResetScreen';
import { StorageScreen } from './StorageScreen';
import { BloomScreen } from './BloomScreen';
import { BloomListScreen } from './bloom/BloomListScreen';
import { BLOOM_OPTIONS, bloomListOptions } from './bloom/bloomOptions';
import type { BloomParams } from './bloom/bloomOptions';
import { CrashReportScreen } from './CrashReportScreen';
import { DebugScreen } from './DebugScreen';
import { DialScreen } from './DialScreen';
import { FriendsScreen } from './FriendsScreen';
import { MeScreen } from './MeScreen';
import { NameEditScreen } from './NameEditScreen';
import { PictureScreen } from './PictureScreen';
import { PrivacyScreen } from './PrivacyScreen';
import { DemoGuideScreen } from './DemoGuideScreen';
import { HelpScreen } from './HelpScreen';
import { ProfileEditScreen } from './ProfileEditScreen';
import { ProfilesScreen } from './ProfilesScreen';
import { ReviewScreen } from './ReviewScreen';
import { SendFeedbackScreen } from './SendFeedbackScreen';
import { SettingsScreen } from './SettingsScreen';
import { WhatOthersSeeScreen } from './WhatOthersSeeScreen';
import { ImportScreen } from '../log/ImportScreen';
import { PasteListScreen } from '../log/PasteListScreen';
import { ExportScreen } from './ExportScreen';
import { CodesScreen } from '../codes/CodesScreen';
import { goTo } from '../navigationRef';

export type MeParams = BloomParams & {
  MeHome: undefined;
  Settings: undefined;
  ProfileSettings: undefined;
  NotificationSettings: undefined;
  Appearance: undefined;
  Feedback: undefined;
  General: undefined;
  AboutApp: undefined;
  Storage: undefined;
  SendFeedback: undefined;
  CrashReport: undefined;
  OpeningTab: undefined;
  Reset: undefined;
  ReadingSettings: undefined;
  Covers: undefined;
  Blocked: undefined;
  Permissions: undefined;
  Picture: undefined;
  Name: undefined;
  About: undefined;
  Privacy: undefined;
  Help: undefined;
  /** What the demo adds, and where to try it (1.2). */
  DemoGuide: undefined;
  Import: undefined;
  /** Import a library's Paste a list (1.1), and the books found for it. */
  PasteList: undefined;
  Export: undefined;
  Dial: undefined;
  Debug: undefined;
  Share: undefined;
  /** My code, and scanning a friend's (1.2). */
  MyCode: undefined;
  Profiles: undefined;
  ProfileEdit: { id: string };
  Friends: undefined;
  Review: undefined;
};

const Stack = createNativeStackNavigator<MeParams>();

export function MeNavigator() {
  const { stackScreenOptions, solidHeader } = useNavigationStyles();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen
        name="MeHome"
        component={MeScreen}
        options={{ title: '' }}
      />
      <Stack.Screen
        name="Share"
        component={WhatOthersSeeScreen}
        options={{ title: 'What others see' }}
      />
      <Stack.Screen
        name="MyCode"
        options={{ ...solidHeader, title: 'My code' }}
      >
        {({ navigation }) => (
          <CodesScreen
            first="mine"
            onTitle={title => navigation.setOptions({ title })}
            onMessage={address => goTo('Messages', 'Direct', { address })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen
        name="Profiles"
        component={ProfilesScreen}
        options={{ title: 'Profiles' }}
      />
      <Stack.Screen
        name="ProfileEdit"
        component={ProfileEditScreen}
        options={{ title: 'Profile' }}
      />
      <Stack.Screen
        name="Friends"
        component={FriendsScreen}
        options={{ title: 'Friends' }}
      />
      <Stack.Screen
        name="Review"
        component={ReviewScreen}
        options={{ title: 'Review friends' }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
      <Stack.Screen
        name="ProfileSettings"
        component={ProfileSettingsScreen}
        options={{ title: 'Profile' }}
      />
      <Stack.Screen
        name="NotificationSettings"
        component={NotificationSettingsScreen}
        options={{ title: 'Notifications' }}
      />
      <Stack.Screen
        name="Appearance"
        component={AppearanceScreen}
        options={{ title: 'Appearance' }}
      />
      <Stack.Screen
        name="Feedback"
        component={FeedbackScreen}
        options={{ title: 'Haptics & celebrations' }}
      />
      <Stack.Screen
        name="General"
        component={GeneralScreen}
        options={{ title: 'General' }}
      />
      <Stack.Screen
        name="AboutApp"
        component={AboutAppScreen}
        options={{ title: 'About' }}
      />
      <Stack.Screen
        name="Storage"
        component={StorageScreen}
        options={{ title: 'Storage' }}
      />
      <Stack.Screen
        name="SendFeedback"
        component={SendFeedbackScreen}
        options={{ title: 'Send feedback' }}
      />
      <Stack.Screen
        name="CrashReport"
        component={CrashReportScreen}
        options={{ title: 'Crash report' }}
      />
      <Stack.Screen
        name="OpeningTab"
        component={OpeningTabScreen}
        options={{ title: 'Opening tab' }}
      />
      <Stack.Screen
        name="Reset"
        component={ResetScreen}
        options={{ title: 'Reset' }}
      />
      <Stack.Screen
        name="ReadingSettings"
        component={ReadingSettingsScreen}
        options={{ title: 'Reading' }}
      />
      <Stack.Screen
        name="Covers"
        component={CoversScreen}
        options={{ title: 'Covers' }}
      />
      <Stack.Screen
        name="Blocked"
        component={BlockedScreen}
        options={{ title: 'Blocked people' }}
      />
      <Stack.Screen
        name="Permissions"
        component={PermissionsScreen}
        options={{ title: 'Permissions & sync' }}
      />
      <Stack.Screen
        name="Picture"
        component={PictureScreen}
        options={{ title: 'Picture' }}
      />
      <Stack.Screen
        name="Name"
        component={NameEditScreen}
        options={{ title: 'Name' }}
      />
      <Stack.Screen
        name="About"
        component={AboutEditScreen}
        options={{ title: 'About' }}
      />
      <Stack.Screen
        name="Privacy"
        component={PrivacyScreen}
        options={{ title: 'Privacy & security' }}
      />
      <Stack.Screen
        name="Help"
        component={HelpScreen}
        options={{ title: 'Help' }}
      />
      <Stack.Screen
        name="DemoGuide"
        component={DemoGuideScreen}
        options={{ title: 'What the demo shows' }}
      />
      <Stack.Screen name="Import" options={{ title: 'Import your books' }}>
        {({ navigation }) => (
          <ImportScreen onPaste={() => navigation.navigate('PasteList')} />
        )}
      </Stack.Screen>
      {/* The bar is solid: the list ends under it, not behind it. */}
      <Stack.Screen
        name="PasteList"
        component={PasteListScreen}
        options={{ ...solidHeader, title: 'Which books?' }}
      />
      <Stack.Screen
        name="Export"
        component={ExportScreen}
        options={{ title: 'Export your data' }}
      />
      <Stack.Screen
        name="Dial"
        component={DialScreen}
        options={{ title: 'Dial' }}
      />
      <Stack.Screen
        name="Bloom"
        component={BloomScreen}
        options={BLOOM_OPTIONS}
      />
      <Stack.Screen
        name="BloomList"
        component={BloomListScreen}
        options={bloomListOptions}
      />
      {__DEV__ && (
        <Stack.Screen
          name="Debug"
          component={DebugScreen}
          options={{ title: 'Debug' }}
        />
      )}
    </Stack.Navigator>
  );
}
