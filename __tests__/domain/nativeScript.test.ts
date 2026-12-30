// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  inOwnScript,
  mayBeSpelled,
  nativeName,
  nativeTitle,
} from '../../src/domain/nativeScript';

describe('nativeTitle: a library spelling back in the script on the cover', () => {
  it.each([
    ['hin', 'Godāna', 'गोदान'],
    ['hin', 'Rāga darabārī', 'राग दरबारी'],
    ['hin', 'Mere tuṇīra mere bāṇa', 'मेरे तुणीर मेरे बाण'],
    ['hin', 'Himulī Hīrāmaṇi kathā /', 'हिमुली हीरामणि कथा'],
    ['hin', 'Sannyāsī', 'संन्यासी'],
    ['guj', 'Sannyāsī /', 'સંન્યાસી'],
    ['guj', 'Krosaroḍa', 'ક્રોસરોડ'],
    ['tam', 'Neñcil neruppu :', 'நெஞ்சில் நெருப்பு'],
    ['tel', 'Gurtukostunāyi :', 'గుర్తుకొస్తునాయి'],
    ['kan', 'Baduku bettalādāga :', 'ಬದುಕು ಬೆತ್ತಲಾದಾಗ'],
    ['mar', 'Śyāmacī āī', 'श्यामची आई'],
    ['mar', 'Jātīlā jāta vairī', 'जातीला जात वैरी'],
    ['mar', 'Baṭāṭyācī cāḷa', 'बटाट्याची चाळ'],
    ['mar', 'Mr̥tyuñjaya', 'मृत्युंजय'],
    ['mar', 'Kavitā-kathā āṇi sāṅgītika saṅkalpanā /', 'कविता-कथा आणि सांगीतिक संकल्पना'],
  ])('%s: %s is %s', (language, spelled, printed) => {
    expect(nativeTitle(spelled, language)).toBe(printed);
  });

  it('leaves alone what is not a library spelling', () => {
    // No accents: an English title, or one a reader typed, says nothing sure.
    expect(nativeTitle("Project 'AK'", 'hin')).toBeNull();
    expect(nativeTitle('Shyamchi Aai', 'mar')).toBeNull();
    // Letters the spelling never has.
    expect(nativeTitle('Café wörld', 'hin')).toBeNull();
    // Another language, and one already in its script.
    expect(nativeTitle('Cien años', 'spa')).toBeNull();
    expect(nativeTitle('Godāna', null)).toBeNull();
    expect(nativeTitle('गोदान', 'hin')).toBeNull();
  });
});

it('nativeName: an author, surname first or last', () => {
  expect(nativeName('Kulakarṇī, Madana', 'mar')).toBe('मदन कुलकर्णी');
  expect(nativeName('Pāṇḍe, Mr̥ṇāla,', 'hin')).toBe('मृणाल पांडे');
  expect(nativeName('Rāmacandra Nalāvaḍe', 'mar')).toBe('रामचंद्र नलावडे');
  // Some catalogues write ष as sh, not with a dot.
  expect(nativeName('Varshā Aḍālajā', 'guj')).toBe('વર્ષા અડાલજા');
  expect(nativeName('Frank Herbert', 'mar')).toBeNull();
});

it('mayBeSpelled: only such titles are worth asking the language of', () => {
  expect(mayBeSpelled('Godāna')).toBe(true);
  expect(mayBeSpelled('Dune')).toBe(false);
  expect(mayBeSpelled('Les Misérables')).toBe(false);
});

describe('inOwnScript', () => {
  const book = {
    title: 'Syāmacī āī',
    author: 'Sane Guruji',
    totalPages: null,
    coverId: null,
    language: 'mar',
  };

  it('writes the title in its script, and the author when it is spelled so too', () => {
    expect(
      inOwnScript({ ...book, title: 'Yayāti', author: 'Khāṇḍekara, Vi. Sa.' }),
    ).toMatchObject({ title: 'ययाति', author: 'वि. स. खांडेकर' });
    expect(inOwnScript({ ...book, title: 'Yayāti' }).author).toBe('Sane Guruji');
  });

  it("keeps the reader's own spelling of the same words", () => {
    // Open Library's lost an accent, so turning it back gives स्यामची.
    expect(
      inOwnScript(book, { title: 'श्यामची आई', author: 'साने गुरुजी' }),
    ).toMatchObject({ title: 'श्यामची आई', author: 'साने गुरुजी' });
  });

  it('leaves any other book as it is', () => {
    const dune = { ...book, title: 'Dune', language: 'eng' };
    expect(inOwnScript(dune)).toBe(dune);
  });
});
