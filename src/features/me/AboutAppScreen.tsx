// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → General → About: the version, what leaves your phone, the licence with a link to the
 * source code, credits, and "Built with Offline Protocol" at the very bottom.
 */
import React from 'react';
import { Linking, Text } from 'react-native';
import { getBuildNumber, getVersion } from 'react-native-device-info';

import { SOURCE_URL } from '../../config';
import { Card, Group, Row } from '../../ui/Group';
import { OfflineProtocolBadge } from '../../ui/OfflineProtocolBadge';
import { makeStyles } from '../../ui/theme';
import { SettingsPage } from './SettingsPage';

/** The same promises as the project's rules; change both together. */
export const WHAT_LEAVES = [
  'To your circles, nearby: what you share there, such as chat, your pages, meetups, covers and the profile that circle sees.',
  'To people you message or add as friends, nearby: your messages and the card you show them.',
  "While people nearby can find you: phones in range that don't know you get one profile's name, emoji or letters, and colour.",
  "To Open Library, only if you allow lookups: a book's ISBN, or its title and author, and Open Library's own numbers for it. When it doesn't know the book, Inventaire and the national libraries of Germany and France get the ISBN, the title and author, or your search. That brings back its details and covers.",
  "Search the web and Source code hand a word or this app's page to your browser only when you tap them. Export saves a file where you choose.",
  'Send feedback and a crash report open another app, such as your mail, only when you tap them. Nothing goes until you send it there.',
  "Nobody counts what you do here. Your reading stays out of cloud backups, and doesn't move to a new phone by itself.",
];

const PAINTINGS = [
  'Two Men Contemplating the Moon, Caspar David Friedrich',
  'Approaching Thunder Storm, Martin Johnson Heade',
  'Wheat Fields, Jacob van Ruisdael',
  'Delaware Water Gap, George Inness',
  'The Parthenon, Frederic Edwin Church',
  'At the Seaside, William Merritt Chase',
  'Piazza San Marco, Canaletto',
  "The Rocky Mountains, Lander's Peak, Albert Bierstadt",
];

export function AboutAppScreen() {
  const styles = useStyles();
  return (
    <SettingsPage>
      <Group>
        <Row title="Stoddle" subtitle="Offline book club & reading log" />
        <Row title="Version" value={`${getVersion()} (${getBuildNumber()})`} />
      </Group>

      <Group header="What leaves your phone">
        <Card>
          {WHAT_LEAVES.map(line => (
            <Text key={line} style={styles.text}>
              {line}
            </Text>
          ))}
        </Card>
      </Group>

      <Group
        header="Licence"
        footer='Stoddle is free software. The name "Stoddle" and the logo are reserved trademarks.'
      >
        <Row title="Licence" value="AGPL-3.0-or-later" />
        <Row
          title="Source code"
          value="GitHub"
          chevron
          accessibilityLabel="Source code on GitHub, opens in your browser"
          onPress={() => {
            Linking.openURL(SOURCE_URL).catch(() => {});
          }}
        />
      </Group>

      <Group header="Credits">
        <Card>
          <Text style={styles.text}>
            Book details and covers from Open Library and Inventaire. Book
            details also from the Deutsche Nationalbibliothek and the
            Bibliothèque nationale de France, whose data is under the Licence
            Ouverte.
          </Text>
          <Text style={styles.text}>
            Set in Montserrat and Philosopher, with EB Garamond, Caveat, Kalam
            and Tiro Devanagari Hindi on a copy's pages, and Shrikhand for your
            goals.
          </Text>
          <Text style={styles.text}>Circle paintings:</Text>
          <Text style={styles.small}>{PAINTINGS.join('\n')}</Text>
        </Card>
      </Group>

      <OfflineProtocolBadge />
    </SettingsPage>
  );
}

const useStyles = makeStyles((colors, type) => ({
  text: { ...type.subhead, color: colors.ink },
  small: { ...type.footnote, color: colors.faded },
}));
