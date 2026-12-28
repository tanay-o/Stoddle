// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * See all: every book on one pile, or (0.10.0) on one of your lists, with a search box. Tapping a
 * book opens the book view. A list's header has Rename and Delete; deleting a list keeps its books.
 */
import React, { useLayoutEffect, useMemo, useState } from 'react';
import { TextInput } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { picksShelf, pileOf } from '../../domain/library';
import { LIST_NAME_MAX, cleanListName } from '../../domain/lists';
import { useLibrary, useShownBooks } from '../../stores/library';
import { useShelfBooks } from '../../stores/loans';
import { useLists } from '../../stores/lists';
import { PageScroll } from '../../ui/PageScroll';
import { ActionSheet } from '../../ui/ActionSheet';
import { MoreIcon, PencilIcon, TrashIcon } from '../../ui/icons';
import { useDialPageGems, useDialScroll } from '../dialPageGems';
import { TextPrompt } from '../../ui/TextPrompt';
import { Group } from '../../ui/Group';
import { insets, makeStyles, radius, spacing, useColors } from '../../ui/theme';
import type { LogParams } from './LogNavigator';
import { PileRow } from './piles';
import { useDialInset } from '../../ui/dialInset';
import { useConfirm } from '../../ui/useConfirm';
import { fanTop } from '../menuTop';

type Props = NativeStackScreenProps<LogParams, 'Pile'>;

const matches = (query: string, ...fields: string[]) => {
  const q = query.trim().toLocaleLowerCase();
  return q === '' || fields.some(f => f.toLocaleLowerCase().includes(q));
};

export function PileScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const { ask, sheet } = useConfirm();
  // The dial floats over the screen: the content ends above it.
  const dialPad = useDialInset();
  const colors = useColors();
  const params = route.params;
  const status = 'status' in params ? params.status : null;
  const picks = 'picks' in params;
  const listId = 'listId' in params ? params.listId : null;
  const books = useShownBooks();
  const shelved = useShelfBooks();
  const covers = useLibrary(state => state.covers);
  const list = useLists(state => state.lists.find(l => l.id === listId));
  const members = useLists(state => (listId ? state.members[listId] : null));
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const pile = useMemo(() => {
    if (status) return pileOf(shelved, status);
    if (picks) return picksShelf(shelved);
    const byId = new Map(books.map(b => [b.id, b]));
    return (members ?? []).flatMap(id => byId.get(id) ?? []);
  }, [books, shelved, status, picks, members]);

  // A list's name as the title once renamed; its menu is the screen's gem (0.12.0).
  useLayoutEffect(() => {
    if (list) navigation.setOptions({ title: list.name });
  }, [list, navigation]);
  const dialScroll = useDialScroll();
  useDialPageGems(
    navigation,
    list
      ? [
          {
            key: 'options',
            label: 'List options',
            Icon: MoreIcon,
            onPress: () => setMenu(true),
          },
        ]
      : [],
  );
  const shown = pile.filter(b => matches(query, b.title, b.author));

  return (
    <PageScroll
      onScroll={dialScroll}
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: dialPad }]}
      keyboardShouldPersistTaps="handled"
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search by title or author"
        placeholderTextColor={colors.faint}
        selectionColor={colors.buckram}
        accessibilityLabel={listId ? 'Search this list' : 'Search this shelf'}
        clearButtonMode="while-editing"
        autoCorrect={false}
        style={styles.search}
      />
      <Group
        inset={insets.cover}
        footer={
          shown.length === 0
            ? query
              ? 'No book here matches.'
              : listId
              ? "Nothing on this list yet. Add a book under Lists, on its Edit book page."
              : 'Nothing here yet.'
            : pile.length === 1
            ? '1 book'
            : `${pile.length} books`
        }
      >
        {shown.map(book => (
          <PileRow
            key={book.id}
            book={book}
            cover={covers[book.id]}
            onPress={() => navigation.navigate('Book', { id: book.id })}
          />
        ))}
      </Group>
      {list && (
        <>
          <ActionSheet
            visible={menu}
            title={list.name}
            top={fanTop(
              pile,
              pile.length === 1 ? '1 book' : `${pile.length} books`,
            )}
            actions={[
              {
                title: 'Rename list',
                Icon: PencilIcon,
                onPress: () => setTimeout(() => setRenaming(true), 350),
              },
              {
                title: 'Delete list',
                Icon: TrashIcon,
                startsGroup: true,
                destructive: true,
                onPress: () =>
                  setTimeout(
                    () =>
                      ask({
                        title: `Delete ${list.name}?`,
                        message: 'Its books stay on your shelf.',
                        action: {
                          title: 'Delete list',
                          destructive: true,
                          onPress: () => {
                            navigation.goBack();
                            useLists
                              .getState()
                              .remove(list.id)
                              .catch(() => {});
                          },
                        },
                      }),
                    350,
                  ),
              },
            ]}
            onClose={() => setMenu(false)}
          />
          {sheet}
          <TextPrompt
            visible={renaming}
            heading="Rename list"
            message="A new name for this list."
            label="Name"
            action="Rename"
            invalid={`Give the list a name, up to ${LIST_NAME_MAX} characters.`}
            initial={list.name}
            parse={cleanListName}
            onCancel={() => setRenaming(false)}
            onSave={async name => {
              await useLists.getState().rename(list.id, name);
              setRenaming(false);
            }}
          />
        </>
      )}
    </PageScroll>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl },
  search: {
    ...type.body,
    color: colors.ink,
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
}));
