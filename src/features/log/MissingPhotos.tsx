// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The mark beside a 3D book that lacks a photo of its front, spine or back (1.2; the user's rule,
 * 2026-12-26). It stays still while the book turns. Its menu names what is missing and takes the
 * photos, or chooses them. With all three it is gone.
 */
import React, { useRef, useState } from 'react';
import { Pressable } from 'react-native';

import { COPY_SIDES, missingSides, sidesLine } from '../../domain/bookCopy';
import type { BookCopy, CopySide } from '../../domain/bookCopy';
import type { LibraryBook } from '../../domain/library';
import { useBookCopies } from '../../stores/bookCopies';
import { ActionSheet } from '../../ui/ActionSheet';
import { CameraIcon, PhotoIcon } from '../../ui/icons';
import {
  copyButton,
  coverShadow,
  makeStyles,
  missingMark,
  opacity,
  radius,
  sizes,
  useColors,
} from '../../ui/theme';
import { copyTop } from '../menuTop';
import { photoErrorCode } from '../photoPicker';
import { photographCopy } from '../scan/openBookPhoto';
import type { PhotoSource } from '../scan/openBookPhoto';

/** Photographs or chooses sides of a copy, each kept as it is done. Resolves with what went wrong. */
export async function takeSides(
  book: Pick<LibraryBook, 'id' | 'totalPages'>,
  copy: BookCopy | null,
  source: PhotoSource,
  take: readonly CopySide[],
  skipFront = false,
): Promise<string | null> {
  const have: Partial<Record<CopySide, string>> = {};
  for (const side of COPY_SIDES) {
    const image = copy?.[side];
    if (image) have[side] = image;
  }
  try {
    await photographCopy({
      source,
      take,
      skipFront,
      have,
      pages: book.totalPages,
      onPhoto: (side, image) =>
        useBookCopies.getState().setSide(book.id, side, image),
    });
    return null;
  } catch (error) {
    return photoErrorCode(error) === 'library'
      ? 'To choose a photo, allow photos in Settings.'
      : "That photo didn't work. Try again.";
  }
}

export function MissingPhotos({
  book,
  copy,
  onNote,
}: {
  book: LibraryBook;
  copy: BookCopy | null;
  /** What went wrong, for the page to say; null clears it. */
  onNote: (note: string | null) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const afterMenu = useRef<(() => void) | null>(null);
  const missing = missingSides(copy);
  if (missing.length === 0) return null;
  const line = `${sidesLine(missing)} missing`;
  const take = (source: PhotoSource) => () => {
    afterMenu.current = () => {
      onNote(null);
      takeSides(book, copy, source, missing, true)
        .then(note => note && onNote(note))
        .catch(() => {});
    };
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={line}
        accessibilityHint="Photograph the rest of your copy"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.mark, pressed && styles.pressed]}
      >
        <CameraIcon size={sizes.menuIcon} color={colors.buckram} />
      </Pressable>
      <ActionSheet
        visible={open}
        title={line}
        top={copyTop(book, copy?.front)}
        actions={[
          {
            title: missing.length > 1 ? 'Take the photos' : 'Take the photo',
            Icon: CameraIcon,
            onPress: take('camera'),
          },
          {
            title: 'Choose a photo',
            Icon: PhotoIcon,
            onPress: take('library'),
          },
        ]}
        onClose={() => setOpen(false)}
        // The camera and the photo picker open only once the menu has gone.
        onDismissed={() => {
          const run = afterMenu.current;
          afterMenu.current = null;
          run?.();
        }}
      />
    </>
  );
}

const useStyles = makeStyles(colors => ({
  mark: {
    ...coverShadow,
    position: 'absolute',
    top: -missingMark.up,
    right: -missingMark.out,
    width: missingMark.size,
    height: missingMark.size,
    borderRadius: radius.capsule,
    borderWidth: copyButton.rim,
    borderColor: colors.gilt,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: opacity.struck },
}));
