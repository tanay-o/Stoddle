// SPDX-License-Identifier: AGPL-3.0-or-later
/** Paste a list inside setup (1.2): the app's own page, with Back, then setup's next page. */
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { BackBar } from '../../ui/BackButton';
import { makeStyles } from '../../ui/theme';
import { PasteList } from '../log/PasteListScreen';
import { useSetupNext } from './useSetupNext';

export function SetupPasteList() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const goOn = useSetupNext(null);
  return (
    <View style={styles.page}>
      <BackBar top={insets.top} onPress={() => navigation.goBack()} />
      <PasteList
        onAdded={() => {
          useOnboardingDraft.getState().brought();
          goOn();
        }}
      />
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  page: { flex: 1, backgroundColor: colors.paper },
}));
