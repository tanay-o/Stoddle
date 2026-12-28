// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Everything one person is waiting for (F28), opened from their ring on Messages: books offered or
 * coming back, requests, and unread messages. Each is answered with its buttons or a swipe, by the
 * same code as everywhere else; the page stays when all is answered, with the way to the chat.
 */
import React, { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { bindingForTitle } from '../../domain/bindings';
import { shortAddress } from '../../domain/docs';
import { waitingByPerson, waitingOf } from '../../domain/friendsBar';
import type { WaitingKind } from '../../domain/friendsBar';
import { pagesOnTheWay } from '../../domain/loanFiles';
import { dueLabel, waitsForMe } from '../../domain/loans';
import type { Loan } from '../../domain/loans';
import type { Notice } from '../../domain/notices';
import { knownName } from '../../domain/people';
import { deviceTimeZone } from '../../stores/device';
import { useDirect } from '../../stores/direct';
import { useLibrary } from '../../stores/library';
import { useLoanFiles } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { useNearby } from '../../stores/nearby';
import { acceptNotice, declineNotice, useNotices } from '../../stores/notices';
import { usePeople } from '../../stores/people';
import { AnswerSwipe } from '../../ui/AnswerSwipe';
import { Button } from '../../ui/Button';
import { haptics } from '../../ui/haptics';
import {
  ChatIcon,
  ChevronRightIcon,
  CircleIcon,
  LendIcon,
  PersonAddIcon,
} from '../../ui/icons';
import type { IconProps } from '../../ui/icons';
import { PageScroll } from '../../ui/PageScroll';
import {
  makeStyles,
  radius,
  sizes,
  spacing,
  useColors,
  waitingColours,
} from '../../ui/theme';
import { WaitingRing } from '../../ui/WaitingRing';
import { answerLoan } from '../loans/answerLoan';
import { OfferSheet, comesWith } from '../loans/OfferSheet';
import { MyCover } from '../MyCover';
import { FriendRequestSheet } from '../me/FriendRequestSheet';
import { PersonAvatar } from '../PersonAvatar';
import type { MessagesParams } from './MessagesNavigator';
import { HeldCover } from '../HeldCover';
import { ensureNearby } from '../nearbyGate';

type Props = NativeStackScreenProps<MessagesParams, 'Waiting'>;

/** From this text size the two buttons stand one over the other, and the last one scrolls too. */
const STACK_FROM = 1.5;

const warn = (error: unknown) => console.warn('[waiting]', error);

export function WaitingScreen({ navigation, route }: Props) {
  const { address } = route.params;
  const styles = useStyles();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const notices = useNotices();
  const blocked = useDirect(state => state.blocked);
  const near = useNearby(state => state.present.includes(address));
  const person = usePeople(state =>
    state.people.find(p => p.address === address),
  );
  const theirs = useMemo(
    () => waitingByPerson(notices, blocked).get(address),
    [notices, blocked, address],
  );
  const allLoans = useLoans(state => state.loans);
  const loans = theirs?.kinds.includes('book')
    ? allLoans.filter(l => waitsForMe(l) && l.peer.address === address)
    : [];
  const requests = (theirs?.notices ?? []).filter(
    n => waitingOf(n)?.kind === 'request',
  );
  const chat = useDirect(state =>
    state.inbox.find(row => row.kind === 'direct' && row.id === address),
  );
  // Kept once known: when all is answered, no notice names them any more.
  const [firstName] = useState(theirs?.name);
  const name =
    knownName(person) || theirs?.name || firstName || shortAddress(address);
  const [asked, setAsked] = useState(false);
  const [offer, setOffer] = useState<string | null>(null);
  const openChat = () => navigation.navigate('Direct', { address });
  const big = useWindowDimensions().fontScale >= STACK_FROM;
  const message = (
    <Button
      variant="plain"
      title={`Message ${name}`}
      icon={<ChatIcon color={colors.buckram} size={sizes.menuIcon} />}
      onPress={openChat}
    />
  );

  return (
    <View style={styles.page}>
      <PageScroll style={styles.page} contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${
            near ? 'nearby' : 'not nearby'
          }. Show profile`}
          onPress={() => navigation.navigate('Person', { address })}
          style={styles.top}
        >
          <WaitingRing
            picture={sizes.avatarLarge}
            kinds={theirs?.kinds ?? []}
            nearby={near}
          >
            <PersonAvatar
              name={name}
              address={address}
              size={sizes.avatarLarge}
            />
          </WaitingRing>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.near}>{near ? 'Nearby' : 'Not nearby'}</Text>
        </Pressable>
        {loans.map(loan => (
          <LoanRow
            key={loan.id}
            loan={loan}
            onOpen={
              loan.state === 'offered' ? () => setOffer(loan.id) : undefined
            }
          />
        ))}
        {requests.map(notice => (
          <RequestRow
            key={notice.id}
            notice={notice}
            onOpen={
              notice.ref.type === 'person' ? () => setAsked(true) : undefined
            }
          />
        ))}
        {theirs?.kinds.includes('message') && chat ? (
          <Pressable
            testID="waiting-message"
            accessibilityRole="button"
            onPress={openChat}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.main}>
              <Mark kind="message" Icon={ChatIcon} />
              <Words
                title={
                  chat.unread > 1
                    ? `${chat.unread} new messages`
                    : '1 new message'
                }
                line={chat.spoiler ? 'Spoiler' : chat.last ?? ''}
                lines={2}
              />
              <ChevronRightIcon color={colors.faint} size={sizes.searchIcon} />
            </View>
          </Pressable>
        ) : null}
        {theirs ? null : (
          <Text style={styles.none}>Nothing is waiting from {name}.</Text>
        )}
        {big ? message : null}
      </PageScroll>
      <OfferSheet
        loan={
          allLoans.find(l => l.id === offer && l.state === 'offered') ?? null
        }
        onClose={() => setOffer(null)}
      />
      <FriendRequestSheet
        address={asked ? address : null}
        name={name}
        onClose={() => setAsked(false)}
      />
      {big ? null : (
        <View style={[styles.foot, { paddingBottom: bottom + spacing.sm }]}>
          {message}
        </View>
      )}
    </View>
  );
}

function LoanRow({
  loan,
  onOpen,
}: {
  loan: Loan;
  /** An offer opens to what comes with it. */
  onOpen?: () => void;
}) {
  const book = useLibrary(s => s.books.find(b => b.id === loan.bookId));
  const cover = useLibrary(s => s.covers[loan.bookId]);
  const files = useLoanFiles(s => s.files[loan.id]);
  const now = Date.now();
  const { title } = loan.edition;
  const back = loan.state === 'giving_back';
  const late = pagesOnTheWay(loan, files ?? [], now);
  const due = back ? null : dueLabel(loan.returnBy, now, deviceTimeZone());
  return (
    <Row
      testID={`waiting-${loan.id}`}
      // Their cover comes only once the book is accepted.
      picture={
        back ? (
          <HeldCover bookId={book?.id} label={title}>
            <MyCover
              bookId={loan.bookId}
              binding={book?.binding ?? bindingForTitle(title)}
              size="row"
              title={title}
              image={cover}
            />
          </HeldCover>
        ) : (
          <Mark kind="book" Icon={LendIcon} />
        )
      }
      title={title}
      line={[
        back ? 'Is giving this back to you' : 'Would like to lend you this',
        due,
        back ? null : comesWith(loan),
        late
          ? `${late.there} of ${late.all} pages are here. Keep both phones close.`
          : null,
      ]
        .filter(Boolean)
        .join('\n')}
      yes={back ? 'I have it back' : 'Accept'}
      no={back ? 'Not yet' : 'Decline'}
      onAnswer={yes => answerLoan(loan, yes)}
      onOpen={onOpen}
    />
  );
}

function RequestRow({
  notice,
  onOpen,
}: {
  notice: Notice;
  /** A friend request opens to their card. */
  onOpen?: () => void;
}) {
  const { ref } = notice;
  const [title, line] =
    ref.type === 'invite'
      ? [ref.circleName || 'A circle', 'Invites you to this circle']
      : ref.type === 'join'
      ? [ref.circleName, 'Would like to join your circle']
      : ['Friend request', notice.line];
  return (
    <Row
      testID={`waiting-${notice.kind}`}
      picture={
        <Mark
          kind="request"
          Icon={ref.type === 'person' ? PersonAddIcon : CircleIcon}
        />
      }
      title={title}
      line={line}
      yes="Accept"
      no="Decline"
      onAnswer={yes => {
        if (yes) ensureNearby({ queued: true }).catch(() => {});
        return (yes ? acceptNotice : declineNotice)(notice);
      }}
      onOpen={onOpen}
    />
  );
}

/** One thing to answer. The buttons and the swipe run the same answer, once. */
function Row({
  testID,
  picture,
  title,
  line,
  yes,
  no,
  onAnswer,
  onOpen,
}: {
  testID: string;
  picture: ReactNode;
  title: string;
  line: string;
  yes: string;
  no: string;
  onAnswer: (yes: boolean) => Promise<void>;
  /** A tap on what it says, for more of it. */
  onOpen?: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);

  /** A tap and a swipe together still answer once. */
  const running = useRef(false);

  async function answer(which: boolean): Promise<void> {
    if (running.current) return;
    running.current = true;
    setBusy(which ? 'yes' : 'no');
    await onAnswer(which).catch(warn);
    running.current = false;
    setBusy(null);
  }
  const press = (which: boolean) => {
    haptics.choose();
    answer(which).catch(warn);
  };

  return (
    <AnswerSwipe yes={yes} no={no} disabled={busy !== null} onAnswer={answer}>
      <View style={styles.card} testID={testID}>
        <Pressable
          disabled={!onOpen}
          accessible={onOpen !== undefined}
          accessibilityRole={onOpen ? 'button' : undefined}
          accessibilityLabel={onOpen ? `${title}. ${line}` : undefined}
          onPress={onOpen}
          style={styles.main}
        >
          {picture}
          <Words title={title} line={line} />
          {onOpen ? (
            <ChevronRightIcon color={colors.faint} size={sizes.searchIcon} />
          ) : null}
        </Pressable>
        <View style={fontScale >= STACK_FROM ? styles.stacked : styles.actions}>
          <Button
            compact
            variant="plain"
            title={no}
            accessibilityLabel={`${no}, ${title}`}
            busy={busy === 'no'}
            disabled={busy !== null}
            onPress={() => press(false)}
          />
          <Button
            compact
            title={yes}
            accessibilityLabel={`${yes}, ${title}`}
            busy={busy === 'yes'}
            disabled={busy !== null}
            onPress={() => press(true)}
          />
        </View>
      </View>
    </AnswerSwipe>
  );
}

function Words({
  title,
  line,
  lines,
}: {
  title: string;
  line: string;
  /** The most lines a message's own words take. */
  lines?: number;
}) {
  const styles = useStyles();
  return (
    <View style={styles.words}>
      <Text style={styles.title}>{title}</Text>
      {line ? (
        <Text style={styles.line} numberOfLines={lines}>
          {line}
        </Text>
      ) : null}
    </View>
  );
}

/** What it is about, ringed in its kind's colour as on the person's ring. */
function Mark({
  kind,
  Icon,
}: {
  kind: WaitingKind;
  Icon: (p: IconProps) => React.ReactElement;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.mark, { borderColor: waitingColours[kind] }]}>
      <Icon color={colors.ink} size={sizes.menuIcon} />
    </View>
  );
}

const useStyles = makeStyles((colors, type) => ({
  page: { flex: 1, backgroundColor: colors.paper },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  top: { alignItems: 'center', paddingBottom: spacing.row },
  name: {
    ...type.title2,
    color: colors.ink,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  near: { ...type.subhead, color: colors.faded },
  card: {
    backgroundColor: colors.leaf,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.row,
    gap: spacing.sm,
  },
  pressed: { backgroundColor: colors.pressed },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.row },
  mark: {
    width: sizes.waitingIcon,
    height: sizes.waitingIcon,
    borderRadius: sizes.waitingIcon / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 2 },
  title: { ...type.headline, color: colors.ink },
  line: { ...type.subhead, color: colors.faded },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  // Accept comes first when they stand one over the other.
  stacked: { flexDirection: 'column-reverse', gap: spacing.sm },
  none: {
    ...type.subhead,
    color: colors.faded,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  foot: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
}));
