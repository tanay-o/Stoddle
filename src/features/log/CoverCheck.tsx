// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The title and author read from a book's front cover (user's design 2026-12-30), for a barcode Open
 * Library doesn't know. What was read is boxed on the cover: a tap on other words puts them in the
 * field chosen, and either can be typed over. The photo is the book's cover from here on.
 */
import React, { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import type { TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { coverWords, wordsAt } from '../../domain/coverTitle';
import type { PageLine } from '../../domain/pageText';
import { readCover } from '../scan/coverText';
import { sizeOf } from '../../ui/bookPhoto';
import { Button } from '../../ui/Button';
import { TextRow } from '../../ui/FormRows';
import { Group } from '../../ui/Group';
import { haptics } from '../../ui/haptics';
import {
  coverShadow,
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
} from '../../ui/theme';

type Field = 'title' | 'author';
type Picked = Record<Field, number[]>;

/** A cover whose own shape can't be told. */
const USUAL_SHAPE = 1.5;
/** Boxes stand this far out from the words, so thin ones can still be tapped. */
const ROUND = 6;

export function CoverCheck({
  image,
  bottom,
  onDone,
  onAgain,
}: {
  /** The front, straightened, as a `data:` URI. */
  image: string;
  /** Room to leave under the buttons, for the dial. */
  bottom: number;
  onDone: (book: { title: string; author: string; totalPages: number }) => void;
  onAgain: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  /** Undefined while reading, null when nothing could be read. */
  const [lines, setLines] = useState<PageLine[] | null | undefined>();
  const [picked, setPicked] = useState<Picked>({ title: [], author: [] });
  const [field, setField] = useState<Field>('title');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [pages, setPages] = useState('');
  const authorRef = useRef<ComponentRef<typeof TextInput>>(null);
  const pagesRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    let here = true;
    readCover(image)
      .catch(() => null)
      .then(read => {
        if (!here) return;
        const guess = read ? coverWords(read) : { title: [], author: [] };
        setLines(read && guess.title.length > 0 ? read : null);
        if (!read) return;
        setPicked(guess);
        // Whatever the reader has typed meanwhile stays.
        setTitle(now => now || wordsAt(read, guess.title));
        setAuthor(now => now || wordsAt(read, guess.author));
      });
    return () => {
      here = false;
    };
  }, [image]);

  /** Puts a line in the chosen field, or takes it out; it is only ever in one. */
  function tap(at: number) {
    if (!lines) return;
    haptics.choose();
    const without = (from: number[]) => from.filter(i => i !== at);
    const next: Picked = {
      title: without(picked.title),
      author: without(picked.author),
    };
    if (!picked[field].includes(at)) next[field] = [...next[field], at];
    setPicked(next);
    if (next.title.length !== picked.title.length)
      setTitle(wordsAt(lines, next.title));
    if (next.author.length !== picked.author.length)
      setAuthor(wordsAt(lines, next.author));
  }

  const size = sizeOf(image);
  const height = sizes.scanCard * 0.75;
  const width = Math.min(
    height,
    size ? (height * size.width) / size.height : height / USUAL_SHAPE,
  );
  const ready = title.trim() !== '';

  function next() {
    if (!ready) return;
    onDone({
      title: title.trim(),
      author: author.trim(),
      totalPages: Number(pages) || 0,
    });
  }

  return (
    <KeyboardAwareScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      <View style={[styles.cover, { width, height }]}>
        <Image
          source={{ uri: image }}
          style={styles.picture}
          accessibilityLabel="The front cover"
        />
        {lines?.map((line, at) => {
          const words = wordsAt(lines, [at]);
          if (!words) return null;
          const inTitle = picked.title.includes(at);
          const inAuthor = picked.author.includes(at);
          return (
            <Pressable
              key={at}
              accessibilityRole="button"
              accessibilityLabel={`Use “${words}”`}
              accessibilityState={{ selected: inTitle || inAuthor }}
              onPress={() => tap(at)}
              style={[
                styles.words,
                (inTitle || inAuthor) && styles.used,
                {
                  left: line.x * width - ROUND,
                  top: line.y * height - ROUND / 2,
                  width: line.width * width + ROUND * 2,
                  height: line.height * height + ROUND,
                },
              ]}
            />
          );
        })}
      </View>

      {lines === undefined ? (
        <View style={styles.reading} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.buckram} />
          <Text style={styles.line}>Reading the cover…</Text>
        </View>
      ) : lines === null ? (
        <Text style={styles.said} accessibilityLiveRegion="polite">
          Stoddle couldn't read this cover. Type the title in, and the photo
          stays as its cover.
        </Text>
      ) : null}

      <Group header={lines ? 'Read from the cover' : undefined}>
        <TextRow
          label="Title"
          placeholder="Title"
          value={title}
          onChangeText={setTitle}
          onFocus={() => setField('title')}
          returnKeyType="next"
          onSubmitEditing={() => authorRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextRow
          ref={authorRef}
          label="Author"
          placeholder="Or its publisher, or none"
          value={author}
          onChangeText={setAuthor}
          onFocus={() => setField('author')}
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => pagesRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextRow
          ref={pagesRef}
          label="Pages"
          placeholder="If you know them"
          value={pages}
          onChangeText={text => setPages(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          returnKeyType="done"
          onSubmitEditing={next}
        />
      </Group>
      {lines ? (
        <Text style={styles.line}>
          Wrong words? Tap Title or Author, then the right words on the cover.
          They were read on your phone, and nothing was sent.
        </Text>
      ) : null}

      <View>
        <Button title="Next" disabled={!ready} onPress={next} />
        <Button title="Take it again" variant="plain" onPress={onAgain} />
      </View>
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((colors, type) => ({
  scroll: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.md, gap: spacing.md },
  cover: { alignSelf: 'center', borderRadius: radius.sm, ...coverShadow },
  picture: { width: '100%', height: '100%', borderRadius: radius.sm },
  words: { position: 'absolute', borderRadius: radius.sm },
  used: { borderWidth: 2, borderColor: colors.giltBright },
  reading: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  said: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
}));
