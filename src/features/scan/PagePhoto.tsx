// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The photo of a scanned page, on its way into your copy (1.2, F24): the app looks for the page's
 * corners, the reader checks them, and only what is inside, laid flat, is kept.
 */
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { frameFor } from '../../domain/bookCorners';
import type { Quad } from '../../domain/bookCorners';
import { PAGE_PHOTO } from '../../domain/bookPages';
import { EdgeBack } from '../../ui/EdgeSwipe';
import { BackButton } from '../../ui/BackButton';
import { findBook, openPhoto, straighten } from '../../ui/bookPhoto';
import type { BookPhoto } from '../../ui/bookPhoto';
import { Button } from '../../ui/Button';
import { makeStyles, sizes, spacing } from '../../ui/theme';
import { CornerStage } from './CornerStage';

export interface PageShot {
  photo: BookPhoto;
  quad: Quad;
  found: boolean;
}

/** Opens the photo with the corners on the page, or on a frame when they can't be found. */
export function pageShot(bytes: ArrayBuffer): PageShot {
  const photo = openPhoto(bytes);
  const frame = frameFor('front', 0, photo.width, photo.height);
  const found = findBook(photo, frame);
  return { photo, quad: found ?? frame, found: found !== null };
}

export function PagePhoto({
  shot,
  onKeep,
  onBack,
}: {
  shot: PageShot;
  /** The page, laid flat, as a `data:` URI. */
  onKeep: (image: string) => Promise<void>;
  onBack: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const quad = useSharedValue<Quad>(shot.quad);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const working = useRef(false);

  const backNow = useRef(onBack);
  backNow.current = onBack;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backNow.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  async function keep() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setWrong(false);
    try {
      await onKeep(straighten(shot.photo, quad.value, PAGE_PHOTO));
    } catch (error) {
      console.warn('[pagePhoto]', error);
      setWrong(true);
      setBusy(false);
      working.current = false;
    }
  }

  return (
    <EdgeBack
      onBack={onBack}
      style={[
        StyleSheet.absoluteFill,
        styles.page,
        { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.md },
      ]}
      accessibilityViewIsModal
      onAccessibilityEscape={onBack}
      testID="page-photo"
    >
      <View style={styles.bar}>
        <BackButton onPress={onBack} />
        <Text
          style={styles.title}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          Page corners
        </Text>
        <View style={styles.end} />
      </View>
      <View style={styles.body}>
        <CornerStage photo={shot.photo} quad={quad} onMoved={() => {}} />
        <Text style={styles.hint} accessibilityLiveRegion="polite">
          {wrong
            ? "That didn't save. Move the corners and try again."
            : shot.found
            ? 'Check the corners. Drag any that are off.'
            : "Drag each corner onto the page's own."}
        </Text>
        <Button
          title="Add to your copy"
          busy={busy}
          onPress={() => {
            keep().catch(() => {});
          }}
        />
      </View>
    </EdgeBack>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { backgroundColor: colors.paper, zIndex: 1 },
  bar: {
    minHeight: sizes.minTap,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  title: { ...type.headline, color: colors.ink, flex: 1, textAlign: 'center' },
  end: { width: sizes.minTap },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  hint: { ...type.subhead, color: colors.faded, textAlign: 'center' },
}));
