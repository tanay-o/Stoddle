// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A book's Edit menu over any page (1.2): it opens when one of your books' covers is held
 * (`holdBook`), and is the same menu Shelf and the book view open. Mounted once, with the tabs.
 */
import React, { useEffect } from 'react';
import { Alert } from 'react-native';

import { useBookMenu } from '../../stores/bookMenu';
import { useLibrary } from '../../stores/library';
import { useLogPage } from '../../stores/logPage';
import { goTo } from '../navigationRef';
import { openLogFor } from './openLog';
import { useBookActions } from './useBookActions';

export function BookMenuHost() {
  const bookId = useBookMenu(state => state.bookId);
  const { error, setError, openMenu, sheets } = useBookActions({
    onEdit: target => {
      // Log reading lies over the pages: it waits on the dial meanwhile, with what was typed.
      const page = useLogPage.getState();
      if (page.open && !page.minimized) page.minimize();
      goTo('Log', 'EditBook', { id: target.id });
    },
    onLog: target => openLogFor(target.id),
  });

  useEffect(() => {
    if (bookId === null) return;
    const book = useLibrary.getState().books.find(b => b.id === bookId);
    useBookMenu.getState().close();
    if (book) openMenu(book);
    // Only a new hold opens it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  useEffect(() => {
    if (!error) return;
    Alert.alert(error);
    setError(null);
  }, [error, setError]);

  return <>{sheets}</>;
}
