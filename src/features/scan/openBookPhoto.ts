// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Opens the page that photographs a book (1.2, F27): the camera with a frame, or a photo from the
 * library, then its corners. A photo from the library is chosen first, so cancelling opens nothing.
 */
import { Keyboard } from 'react-native';

import type { CopySide } from '../../domain/bookCopy';
import { useBookPhoto } from '../../stores/bookPhoto';
import type { BookPhotoRequest } from '../../stores/bookPhoto';
import { choosePhoto } from '../photoPicker';

export type PhotoSource = 'library' | 'camera';

/** Resolves once the page has closed. Rejects when the library can't be opened. */
async function open(
  source: PhotoSource,
  request: Omit<BookPhotoRequest, 'chosen' | 'onClose'>,
): Promise<void> {
  Keyboard.dismiss();
  const chosen = source === 'library' ? await choosePhoto() : undefined;
  if (chosen === null) return;
  await new Promise<void>(onClose =>
    useBookPhoto.getState().show({ ...request, chosen, onClose }),
  );
}

/** A book's cover, straightened, as a `data:` URI; null when the reader leaves without one. */
export async function photographCover(
  source: PhotoSource,
  pages: number,
): Promise<string | null> {
  let cover: string | null = null;
  await open(source, {
    take: ['front'],
    copy: false,
    have: {},
    pages,
    onPhoto: async (_, image) => {
      cover = image;
    },
  });
  return cover;
}

/** A page of the book, laid flat and as large as a page is kept; null when the reader leaves. */
export async function photographPage(): Promise<string | null> {
  let page: string | null = null;
  await open('camera', {
    take: ['front'],
    copy: false,
    page: true,
    have: {},
    pages: 0,
    onPhoto: async (_, image) => {
      page = image;
    },
  });
  return page;
}

/** The sides of your copy. Each is handed over as soon as it is done, so leaving loses nothing. */
export function photographCopy({
  source,
  ...request
}: {
  source: PhotoSource;
  pages: number;
  take: readonly CopySide[];
  skipFront?: boolean;
  have: Partial<Record<CopySide, string>>;
  onPhoto: (side: CopySide, image: string) => Promise<void>;
}): Promise<void> {
  return open(source, { ...request, copy: true });
}
