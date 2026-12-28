// SPDX-License-Identifier: AGPL-3.0-or-later
/** What the waiting screen and the small ring say (1.2, user-approved pictures 2026-12-27). */
import { movedLabel, timeLabel } from '../../domain/loanTransfer';
import type { Transfer } from '../../domain/loanTransfer';
import type { Loan } from '../../domain/loans';

export interface TransferWords {
  title: string;
  line: string;
  /** Under the bar; null when there is no bar. */
  bar: { left: string; right: string } | null;
  /** The two ends of it, each with a tick once it is so. */
  ends: { text: string; done: boolean }[];
}

/** "27 January". */
export const dayAndMonth = (at: number): string =>
  new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1);

export function transferWords(
  loan: Loan,
  transfer: (Transfer & { speed: number }) | null,
  near: boolean,
  /** "27 January", or null with no date. */
  due: string | null,
): TransferWords {
  const name = loan.peer.name || 'your friend';
  const Name = capital(name);
  const { title } = loan.edition;
  const none = { bar: null, ends: [] };
  if (loan.state === 'declined')
    return {
      title: `${Name} said no thanks`,
      line: `${title} stays with you.`,
      ...none,
    };
  if (loan.state === 'withdrawn')
    return {
      title: 'The offer was taken back',
      line: 'Nothing was sent.',
      ...none,
    };
  if (loan.state === 'offered' && loan.role === 'lender')
    return {
      title: `Waiting for ${name}`,
      line: near
        ? `Stay near each other. ${title} goes across once they say yes.`
        : `They can say yes when you're near each other.`,
      ...none,
    };
  // A friend on 1.1, or a book with nothing to send: no phone says how far it is.
  if (!transfer)
    return {
      title: `${Name} said yes`,
      line: `${title} is on Lent until ${due ?? 'it is back'}.`,
      ...none,
    };

  const { way, back, there, agreed, moved, bytes, speed } = transfer;
  if (there) {
    if (back)
      return way === 'out'
        ? {
            title: `${Name} has your pages`,
            line: `They say when ${title} is back with them.`,
            ...none,
          }
        : {
            title: 'Everything is here',
            line: `What ${name} left waits for your yes, once you have ${title} back.`,
            ...none,
          };
    return way === 'out'
      ? {
          title: `${Name} has it`,
          line: `Both phones agree. Your copy is on Lent until ${
            due ?? 'it is back'
          }.`,
          bar: null,
          ends: [
            { text: 'You lent it', done: true },
            { text: `${Name}'s phone has all of it`, done: true },
          ],
        }
      : {
          title: `${title} is yours to read`,
          line: due
            ? `It is on Borrowed. ${Name} gets it back by ${due}.`
            : `It is on Borrowed, until you give it back to ${name}.`,
          bar: null,
          ends: [
            { text: 'You said yes', done: true },
            agreed
              ? { text: `${Name}'s phone knows you have it`, done: true }
              : {
                  text: `${Name}'s phone hears of it when you're near`,
                  done: false,
                },
          ],
        };
  }
  const left = movedLabel(moved, bytes);
  if (!near)
    return {
      title: `${Name} is out of reach`,
      line: "Nothing is lost. The rest goes when you're near each other again, with sync on for both.",
      bar: { left, right: 'Waiting' },
      ends: [],
    };
  return {
    title: `Stay near ${name}`,
    line: back
      ? way === 'out'
        ? `Your pages are going back with ${title}.`
        : `The pages ${name} added are on their way to your phone.`
      : `${title} is on its way to ${way === 'out' ? 'their' : 'your'} phone.`,
    bar: { left, right: `${capital(timeLabel(bytes - moved, speed))} left` },
    ends: [],
  };
}
