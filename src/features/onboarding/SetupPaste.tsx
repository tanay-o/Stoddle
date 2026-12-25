// SPDX-License-Identifier: AGPL-3.0-or-later
/** Paste a list inside setup (1.2): the app's own two pages, with Back and setup's next page. */
import React from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { BackBar } from '../../ui/BackButton';
import { makeStyles } from '../../ui/theme';
import { PastedBooksScreen } from '../log/PastedBooksScreen';
import { PasteListScreen } from '../log/PasteListScreen';
import type { OnboardingParams } from './OnboardingNavigator';
import { useSetupNext } from './useSetupNext';

type Navigation = NativeStackNavigationProp<OnboardingParams>;

function WithBack({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Navigation>();
  return (
    <View style={styles.page}>
      <BackBar top={insets.top} onPress={() => navigation.goBack()} />
      <View style={styles.rest}>{children}</View>
    </View>
  );
}

export function SetupPasteList() {
  const navigation = useNavigation<Navigation>();
  return (
    <WithBack>
      <PasteListScreen onFound={() => navigation.navigate('PastedBooks')} />
    </WithBack>
  );
}

export function SetupPastedBooks() {
  const goOn = useSetupNext(null);
  return (
    <WithBack>
      <PastedBooksScreen
        onAdded={() => {
          useOnboardingDraft.getState().brought();
          goOn();
        }}
      />
    </WithBack>
  );
}

const useStyles = makeStyles(colors => ({
  page: { flex: 1, backgroundColor: colors.paper },
  rest: { flex: 1 },
}));
