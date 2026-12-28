// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy, on Edit book (1.2, user-approved picture 2026-12-27): whether you own it, a photo of
 * each of its sides, its condition, and where it came from. Each is kept as it is done, without
 * Save. A tap on a side photographs it again or chooses a photo; Photograph my copy takes the sides
 * that are missing, one after another.
 */
import React, { useRef, useState } from 'react';
import { View } from 'react-native';

import {
  COPY_SIDES,
  SIDE_NAMES,
  missingSides,
  photographed,
} from '../../domain/bookCopy';
import type { CopySide } from '../../domain/bookCopy';
import type { LibraryBook } from '../../domain/library';
import { useBookCopies, useBookCopy } from '../../stores/bookCopies';
import { useLibrary } from '../../stores/library';
import { ActionSheet } from '../../ui/ActionSheet';
import { SwitchRow } from '../../ui/FormRows';
import { Group, Row } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { CameraIcon, PhotoIcon } from '../../ui/icons';
import { makeStyles, sizes, spacing, useColors } from '../../ui/theme';
import { copyTop, imageTop } from '../menuTop';
import type { PhotoSource } from '../scan/openBookPhoto';
import { CameFromSheet } from './CameFromSheet';
import { ConditionSheet, conditionName } from './ConditionSheet';
import { takeSides } from './MissingPhotos';
import { SideTiles } from './SideTiles';

export function EditCopy({ book }: { book: LibraryBook }) {
  const styles = useStyles();
  const colors = useColors();
  const copy = useBookCopy(book.id);
  const [note, setNote] = useState<string | null>(null);
  const [rating, setRating] = useState(false);
  const [writing, setWriting] = useState(false);
  const condition = conditionName(copy);
  /** The side whose photo is being chosen, and what to open once its sheet has gone. */
  const [choosing, setChoosing] = useState<CopySide | null>(null);
  const afterChoose = useRef<(() => void) | null>(null);

  const failed = (error: unknown) => {
    console.warn('[copy]', error);
    setNote("That didn't save. Try again.");
  };
  const saveStory = (
    story: Parameters<ReturnType<typeof useBookCopies.getState>['setStory']>[1],
  ) => {
    setNote(null);
    useBookCopies.getState().setStory(book.id, story).catch(failed);
  };
  /** Photographs or chooses each side in turn. Each is kept as it is done. */
  async function photograph(source: PhotoSource, take: readonly CopySide[]) {
    setNote(null);
    setNote(await takeSides(book, copy, source, take));
  }
  const pick = (source: PhotoSource) => () => {
    const side = choosing;
    if (side)
      afterChoose.current = () => {
        photograph(source, [side]).catch(() => {});
      };
  };

  return (
    <>
      <Group header="Your copy" footer={note}>
        {book.owned ? (
          <View style={styles.sides}>
            <SideTiles
              images={copy ?? {}}
              photo={side => photographed(copy, side)}
              onPress={setChoosing}
            />
          </View>
        ) : null}
        {book.owned ? (
          <Row
            title="Photograph my copy"
            tone="accent"
            left={<CameraIcon color={colors.buckram} size={sizes.rowIcon} />}
            onPress={() => {
              const missing = missingSides(copy);
              photograph(
                'camera',
                missing.length > 0 ? missing : COPY_SIDES,
              ).catch(() => {});
            }}
          />
        ) : null}
        <SwitchRow
          title="I own this copy"
          value={book.owned === true}
          onChange={on => {
            haptics.tick();
            useLibrary.getState().setOwned(book.id, on).catch(failed);
          }}
          trackOn={colors.buckram}
        />
        {book.owned ? (
          <Row
            title="Condition"
            value={condition ?? 'Not set'}
            accessibilityLabel={`Condition, ${condition ?? 'not set'}`}
            chevron
            onPress={() => setRating(true)}
          />
        ) : null}
        {book.owned ? (
          <Row
            title="Where it came from"
            subtitle={copy?.cameFrom || undefined}
            value={copy?.cameFrom ? undefined : 'Not said'}
            chevron
            onPress={() => setWriting(true)}
          />
        ) : null}
      </Group>
      <CameFromSheet
        visible={writing}
        initial={copy?.cameFrom ?? ''}
        onClose={() => setWriting(false)}
        onSave={text => {
          setWriting(false);
          saveStory({ cameFrom: text });
        }}
      />
      <ConditionSheet
        visible={rating}
        book={book}
        copy={copy}
        onChange={value => saveStory({ condition: value })}
        onClose={() => setRating(false)}
      />
      <ActionSheet
        visible={choosing !== null}
        title={choosing ? SIDE_NAMES[choosing] : undefined}
        top={
          !choosing
            ? undefined
            : choosing === 'front'
            ? copyTop(book, copy?.front)
            : imageTop(copy?.[choosing], book.title)
        }
        actions={[
          {
            title: 'Take a photo',
            Icon: CameraIcon,
            onPress: pick('camera'),
          },
          {
            title: 'Choose a photo',
            Icon: PhotoIcon,
            onPress: pick('library'),
          },
        ]}
        onClose={() => setChoosing(null)}
        // The camera and the photo picker open only once this sheet has gone.
        onDismissed={() => {
          const run = afterChoose.current;
          afterChoose.current = null;
          run?.();
        }}
      />
    </>
  );
}

const useStyles = makeStyles(() => ({
  sides: { padding: spacing.sm },
}));
