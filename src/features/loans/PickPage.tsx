// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A page over the loan forms to choose what goes with a book (1.2): pages as small pictures of
 * themselves, or a list of quotes or words. Everything starts unticked.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  Modal,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Canvas, Image } from '@shopify/react-native-skia';

import { placeName } from '../../domain/pagePlace';
import { LEAF } from '../../domain/book3d';
import type { OwnPage } from '../../domain/bookPages';
import { ownPage } from '../../domain/copyPages';
import { MOST_PAGES } from '../../domain/loanFiles';
import { paintPage, pastOf } from '../../ui/bookPages';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { loadPageTypefaces } from '../../ui/pageTypefaces';
import { coverShadow, makeStyles, spacing } from '../../ui/theme';
import { Tick, TickRow } from '../../ui/TickRow';
import { CopyBar } from '../log/CopyBar';

/** `ids` with one put in or taken out. */
const toggled = (ids: readonly string[], id: string) =>
  ids.includes(id) ? ids.filter(each => each !== id) : [...ids, id];

export function PickPage({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.page} onAccessibilityEscape={onClose}>
        <CopyBar title={title} onBack={onClose} />
        {children}
      </View>
    </Modal>
  );
}

export function PickPages({
  visible,
  pages,
  chosen,
  onChange,
  onClose,
}: {
  visible: boolean;
  pages: readonly OwnPage[];
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!visible) return;
    loadPageTypefaces()
      .catch(() => {})
      .then(() => setReady(true));
  }, [visible]);
  const wide = (width - spacing.md * 2 - spacing.lg) / 2;
  const full = chosen.length >= MOST_PAGES;
  return (
    <PickPage visible={visible} title="Pages to send" onClose={onClose}>
      <FlatList
        data={pages}
        keyExtractor={page => page.id}
        numColumns={2}
        initialNumToRender={6}
        windowSize={5}
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.pair}
        ListHeaderComponent={
          <Text style={styles.why} accessibilityLiveRegion="polite">
            {full
              ? `That's ${MOST_PAGES}, the most that go with one book.`
              : `Drawings, notes and tabs go with their page. Up to ${MOST_PAGES} pages.`}
          </Text>
        }
        renderItem={({ item: page }) => {
          const on = chosen.includes(page.id);
          const name =
            page.kind === 'photo'
              ? `${placeName(page.page)}, a photo`
              : placeName(page.page);
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`${name}. ${ownPage(page).spoken}`}
              accessibilityState={{ checked: on, disabled: full && !on }}
              disabled={full && !on}
              onPress={() => {
                haptics.choose();
                onChange(toggled(chosen, page.id));
              }}
              style={[styles.tile, { width: wide }, full && !on && styles.off]}
            >
              {ready ? <Leaf page={page} width={wide} /> : null}
              <View style={styles.tick}>
                <Tick on={on} />
              </View>
              <Text style={styles.name}>{name}</Text>
            </Pressable>
          );
        }}
      />
    </PickPage>
  );
}

/** The page as it is in the book, with what sticks out of it. */
export function Leaf({ page, width }: { page: OwnPage; width: number }) {
  const styles = useStyles();
  const { image, past } = useMemo(() => {
    const each = ownPage(page);
    return { image: paintPage(each, page.bookId), past: pastOf(each) };
  }, [page]);
  const scale = width / LEAF.width;
  return (
    <View
      style={[styles.leaf, { width, height: LEAF.height * scale }]}
      pointerEvents="none"
    >
      <Canvas
        style={{
          width: (LEAF.width + past) * scale,
          height: (LEAF.height + past * 2) * scale,
          marginTop: -past * scale,
        }}
      >
        <Image
          image={image}
          x={0}
          y={0}
          width={(LEAF.width + past) * scale}
          height={(LEAF.height + past * 2) * scale}
        />
      </Canvas>
    </View>
  );
}

/** Quotes or words, each with a tick. */
export function PickLines({
  visible,
  title,
  lines,
  chosen,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  lines: readonly { ref: string; title: string; subtitle: string }[];
  chosen: readonly string[];
  onChange: (refs: string[]) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <PickPage visible={visible} title={title} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.list}>
        <Group>
          {lines.map(line => (
            <TickRow
              key={line.ref}
              title={line.title}
              subtitle={line.subtitle}
              ticked={chosen.includes(line.ref)}
              onChange={() => {
                haptics.choose();
                onChange(toggled(chosen, line.ref));
              }}
            />
          ))}
        </Group>
      </ScrollView>
    </PickPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  list: { padding: spacing.md, paddingBottom: spacing.xl },
  why: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  pair: { gap: spacing.lg, marginBottom: spacing.lg },
  tile: { gap: spacing.sm },
  off: { opacity: 0.4 },
  leaf: { ...coverShadow, backgroundColor: colors.none },
  tick: { position: 'absolute', top: spacing.sm, left: spacing.sm },
  name: { ...type.footnote, color: colors.ink, textAlign: 'center' },
}));
