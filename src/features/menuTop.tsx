// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a menu is about, at its top (1.2): the picture that stands out of the box, and a quiet line
 * under the title. Every menu takes its picture from here, so they all look the same.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { BindingName } from '../domain/bindings';
import { bindingForTitle } from '../domain/bindings';
import type { LibraryBook } from '../domain/library';
import { FAN_COVERS } from '../domain/shelfFan';
import { useLibrary } from '../stores/library';
import { printedSizeOf } from '../stores/printedSizes';
import type { SheetTop } from '../ui/ActionSheet';
import { Avatar } from '../ui/Avatar';
import { BookCover } from '../ui/BookCover';
import { coverBox } from '../ui/coverBox';
import { CameraIcon, PlusIcon } from '../ui/icons';
import { coverSizes, makeStyles, radius, sizes, useColors } from '../ui/theme';
import { MyCover } from './MyCover';
import { PersonAvatar } from './PersonAvatar';

/** As large as the picture is: the words beside it start where it ends. */
const menuSize = (bookId: string, image: string | null | undefined) =>
  coverBox('menu', image, printedSizeOf(bookId));

type TopBook = Pick<LibraryBook, 'id' | 'title' | 'binding'>;

function LibraryCover({
  book,
  size,
}: {
  book: TopBook;
  size: 'menu' | 'title';
}) {
  const image = useLibrary(state => state.covers[book.id]);
  return (
    <MyCover
      bookId={book.id}
      size={size}
      fits
      binding={book.binding ?? bindingForTitle(book.title)}
      title={book.title}
      image={image}
    />
  );
}

/** A book on your shelf, in the cover it wears. */
export const bookTop = (
  book: TopBook,
  line: string = book.title,
): SheetTop => ({
  picture: (
    <View testID="menu-cover">
      <LibraryCover book={book} size="menu" />
    </View>
  ),
  size: menuSize(book.id, useLibrary.getState().covers[book.id]),
  line: line || undefined,
});

/** Your copy of a book, by its front, whether the book wears it or not. */
export const copyTop = (
  book: TopBook,
  front: string | null | undefined,
): SheetTop =>
  front
    ? {
        picture: (
          <View testID="menu-cover">
            <MyCover
              bookId={book.id}
              size="menu"
              binding={book.binding ?? bindingForTitle(book.title)}
              title={book.title}
              image={front}
            />
          </View>
        ),
        size: menuSize(book.id, front),
        line: book.title,
      }
    : imageTop(null, book.title);

/** One picture of a book: a cover not saved yet, a match, or a side of your copy. */
export const imageTop = (
  image: string | null | undefined,
  line: string,
  binding?: BindingName,
): SheetTop => ({
  picture:
    image || binding ? (
      <View testID="menu-cover">
        <BookCover
          size="menu"
          binding={binding ?? bindingForTitle(line)}
          title={line}
          image={image ?? undefined}
        />
      </View>
    ) : (
      <NoCover photo />
    ),
  size: coverBox('menu', image),
  line: line || undefined,
});

/** A book that isn't here yet: a dashed cover with a plus. */
export const newBookTop = (line: string): SheetTop => ({
  picture: <NoCover plus />,
  size: coverSizes.menu,
  line,
});

/** A dashed place for a cover there isn't yet. */
function NoCover({
  photo = false,
  plus = false,
}: {
  photo?: boolean;
  plus?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View testID="menu-no-cover" style={[styles.none, coverSizes.menu]}>
      {photo ? (
        <CameraIcon size={sizes.menuCircle} color={colors.faded} />
      ) : plus ? (
        <PlusIcon size={sizes.menuCircle} color={colors.faded} />
      ) : null}
    </View>
  );
}

const person = { width: sizes.menuPerson, height: sizes.menuPerson };

export const personTop = (
  address: string,
  name: string,
  line?: string,
): SheetTop => ({
  picture: <PersonAvatar address={address} name={name} size={person.width} />,
  size: person,
  line,
});

/** A circle's picture: a rounded square in its cloth, as in Messages. */
export const circlePicture = (
  id: string,
  name: string,
  binding: BindingName | undefined,
  size: number,
) => (
  <Avatar
    name={name}
    seed={id}
    size={size}
    shape="rounded"
    look={binding ? { symbol: null, colour: binding } : undefined}
  />
);

export const circleTop = (
  id: string,
  name: string,
  binding?: BindingName,
): SheetTop => ({
  picture: circlePicture(id, name, binding, person.width),
  size: person,
});

const FAN = { width: 128, height: 112 };
const LEAN = 9;
const SPREAD = 28;

/** A list's first books, fanned out: up to three. */
export const fanTop = (books: readonly TopBook[], line: string): SheetTop => {
  const shown = books.slice(0, FAN_COVERS);
  if (shown.length === 0)
    return { picture: <NoCover />, size: coverSizes.menu, line };
  // One in front, then one to each side behind it.
  const sides = shown.length === 2 ? [0.5, -0.5] : [0, -1, 1];
  return {
    picture: (
      <View testID="menu-fan" style={FAN}>
        {shown
          .map((book, i) => (
            <View
              key={book.id}
              style={[
                fanned.cover,
                {
                  transform: [
                    { translateX: sides[i]! * SPREAD },
                    { rotate: `${sides[i]! * LEAN}deg` },
                  ],
                },
              ]}
            >
              <LibraryCover book={book} size="title" />
            </View>
          ))
          .reverse()}
      </View>
    ),
    size: FAN,
    line,
  };
};

const fanned = StyleSheet.create({
  cover: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
});

const useStyles = makeStyles(colors => ({
  none: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.faded,
    borderRadius: radius.fore,
    backgroundColor: colors.leaf,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
