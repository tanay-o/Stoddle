// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Books members suggest, on the circle's page (F18, user-approved pictures 2026-12-30). Everyone sees
 * what waits, and can take back their own. Admins add it, change it first, or decline it. One that
 * was declined shows only to whoever suggested it, until they clear it.
 */
import React, { useState } from 'react';
import {
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { bindingForTitle } from '../../domain/bindings';
import type { BookSuggestion } from '../../domain/bookSuggestions';
import { shortAddress } from '../../domain/docs';
import { useCircle } from '../../stores/circle';
import { useCirclePhotos } from '../../stores/circlePhotos';
import { useIdentity } from '../../stores/identity';
import {
  addSuggestion,
  declineSuggestion,
  takeSuggestionBack,
} from '../../stores/suggestions';
import { BookCover } from '../../ui/BookCover';
import { Button } from '../../ui/Button';
import { formatDate } from '../../ui/format';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import { MIN_TAP, makeStyles, spacing } from '../../ui/theme';
import { meshErrorText } from '../meshErrorText';
import { PersonAvatar } from '../PersonAvatar';

/** From this text size on, the answers stand under each other. */
const LARGE_TEXT = 1.3;
const FACE = 24;

export function SuggestedBooks({
  onChange,
  onCopy,
}: {
  /** An admin changes it first. */
  onChange: (suggestionId: string) => void;
  /** Opens the suggester's own copy, in 3D. */
  onCopy: (suggestionId: string) => void;
}) {
  const circle = useCircle(state => state.circleId);
  const suggestions = useCircle(state => state.suggestions);
  const isAdmin = useCircle(state => state.myRole === 'admin');
  const [error, setError] = useState<string | null>(null);
  if (!circle || !suggestions?.length) return null;
  return (
    <Group
      header="Suggested books"
      footer={
        error ??
        (isAdmin ? null : 'An admin decides which books join the circle.')
      }
      footerTone={error ? 'danger' : 'muted'}
    >
      {suggestions.map(suggestion => (
        <Suggestion
          key={suggestion.id}
          circle={circle}
          suggestion={suggestion}
          isAdmin={isAdmin}
          onChange={() => onChange(suggestion.id)}
          onCopy={() => onCopy(suggestion.id)}
          onError={setError}
        />
      ))}
    </Group>
  );
}

function Suggestion({
  circle,
  suggestion: { id, by, name, book, state },
  isAdmin,
  onChange,
  onCopy,
  onError,
}: {
  circle: string;
  suggestion: BookSuggestion;
  isAdmin: boolean;
  onChange: () => void;
  onCopy: () => void;
  onError: (text: string | null) => void;
}) {
  const styles = useStyles();
  const stacked = useWindowDimensions().fontScale >= LARGE_TEXT;
  const me = useIdentity(s => s.address);
  const cover = useCircle(s => s.covers[id]);
  const copy = useCirclePhotos(s =>
    s.circle === circle ? s.copies[id] : undefined,
  );
  const [busy, setBusy] = useState<'add' | 'other' | null>(null);
  const mine = by === me;
  const who = name || shortAddress(by);
  const declined = state === 'declined';
  const said = declined
    ? 'Not added this time'
    : `Suggested by ${mine ? 'you' : who}`;

  async function run(which: 'add' | 'other', act: () => Promise<unknown>) {
    haptics.choose();
    onError(null);
    setBusy(which);
    try {
      await act();
    } catch (e) {
      onError(meshErrorText(e));
    } finally {
      setBusy(null);
    }
  }

  const button = (
    title: string,
    onPress: () => void,
    primary: boolean = false,
  ) => (
    <Button
      key={title}
      title={title}
      accessibilityLabel={`${title}, ${book.title}`}
      variant={primary ? 'primary' : 'plain'}
      compact
      busy={primary && busy === 'add'}
      disabled={busy !== null}
      onPress={onPress}
    />
  );
  const answers =
    mine || declined
      ? [
          button(declined ? 'Remove' : 'Withdraw', () =>
            run('other', () => takeSuggestionBack(circle, id)),
          ),
        ]
      : isAdmin
      ? [
          button('Decline', () =>
            run('other', () => declineSuggestion(circle, id)),
          ),
          button('Change first', onChange),
          button('Add', () => run('add', () => addSuggestion(circle, id)), true),
        ]
      : [];

  return (
    <View style={styles.row} testID={`suggestion-${state}`}>
      <View style={styles.head}>
        <BookCover
          size="list"
          binding={bindingForTitle(book.title)}
          title={book.title}
          image={cover}
        />
        <View style={styles.text}>
          <Text style={styles.title}>{book.title}</Text>
          {book.author ? <Text style={styles.quiet}>{book.author}</Text> : null}
          <Text style={styles.quiet}>
            {formatDate(book.startDate, false)} to{' '}
            {formatDate(book.targetFinish, false)}, {book.totalPages}{' '}
            {book.totalPages === 1 ? 'page' : 'pages'}
          </Text>
          <View style={styles.by}>
            <PersonAvatar address={by} name={who} size={FACE} />
            <Text style={styles.said}>{said}</Text>
          </View>
          {copy && !declined ? (
            <Pressable
              accessibilityRole="button"
              onPress={onCopy}
              style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
            >
              <Text style={styles.link}>
                {mine ? 'Your copy in 3D' : `See ${who}'s copy in 3D`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {answers.length > 0 ? (
        <View style={stacked ? styles.stack : styles.answers}>
          {stacked ? answers.reverse() : answers}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  row: { padding: spacing.md, gap: spacing.row },
  head: { flexDirection: 'row', gap: spacing.md },
  text: { flex: 1 },
  title: { ...type.headline, color: colors.ink },
  quiet: { ...type.subhead, color: colors.faded },
  by: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  said: { ...type.subhead, color: colors.ink, flex: 1 },
  copy: { minHeight: MIN_TAP, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  link: { ...type.subhead, color: colors.buckram },
  answers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  stack: { gap: spacing.sm },
}));
