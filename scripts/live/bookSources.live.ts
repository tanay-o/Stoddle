// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How many little-known books Stoddle's own lookup finds on the live services. Run by hand, never
 * with `npm test`, in about a minute:
 *
 *     npx jest --testRegex 'scripts/live/bookSources'
 *
 * It sends the public ISBNs and titles below at the app's own pace, and prints what was found. The
 * ISBNs were picked from the Library of Congress (Indian novels), the German National Library and
 * the French National Library on 2026-12-30, not for being on Open Library.
 */
import { openLibrary } from '../../src/data/bookLookup';
import { setOtherLibraries } from '../../src/data/otherLibraries';
import { sourceOf } from '../../src/domain/otherLibraries';

setOtherLibraries(() => true);

const ISBNS: Record<string, string[]> = {
  Marathi: [
    '9789384631130',
    '9789394646155',
    '9789390645596',
    '9789350790335',
    '9789351171607',
    '9789387453401',
  ],
  Hindi: [
    '9789386870148',
    '9789390410606',
    '9789390872084',
    '9789390410323',
    '9788194312468',
    '9789386906618',
  ],
  Bengali: [
    '9789394434042',
    '9789389876468',
    '9789389890075',
    '9789392453175',
    '9789390902439',
    '9789389377910',
  ],
  Tamil: [
    '9788177200898',
    '9789388734066',
    '9789391748364',
    '9788188641611',
    '9789385104435',
    '9788184937350',
  ],
  Telugu: [
    '9789352888979',
    '9788194356349',
    '9789392968044',
    '9788195074464',
    '9789352911103',
    '9789388478786',
  ],
  Kannada: [
    '9789389993080',
    '9788195315772',
    '9789387192010',
    '9789388913348',
    '9789392230042',
    '9789387192911',
  ],
  Malayalam: [
    '9789386197160',
    '9789389958409',
    '9789356407435',
    '9788199249462',
    '9788177680546',
    '9788126423491',
  ],
  Gujarati: [
    '9789351223948',
    '9788192686820',
    '9789353002701',
    '9788184409871',
    '9789351222026',
    '9789351228486',
  ],
  Panjabi: [
    '9789352054107',
    '9789387276703',
    '9788182994379',
    '9789389159325',
    '9789388954549',
    '9788194836643',
  ],
  German: [
    '9783874825153',
    '9783417206289',
    '9783980893909',
    '9783935910088',
    '9783723910504',
    '9783898070454',
    '9783939718116',
    '9783638211987',
    '9783784332185',
    '9783928466547',
  ],
  French: [
    '9782862764498',
    '9782879017143',
    '9782950850935',
    '9782286004040',
    '9782082103404',
    '9782350510064',
    '9782845734005',
    '9782352130390',
    '9782701144061',
    '9782200346850',
  ],
};

/** A title and author as a reader may type them, and what the right book's title looks like. */
const TITLES: Record<string, [string, string, RegExp][]> = {
  'Indian scripts': [
    ['श्यामची आई', 'साने गुरुजी', /maci ai|shyamchi|श्यामची/i],
    ['श्यामची आई', '', /maci ai|shyamchi|श्यामची/i],
    ['ययाति', 'वि. स. खांडेकर', /yayati|ययाति/i],
    ['बटाट्याची चाळ', 'पु. ल. देशपांडे', /batatya|बटाट्याची/i],
    ['कोसला', 'भालचंद्र नेमाडे', /kosala|कोसला/i],
    ['राग दरबारी', 'श्रीलाल शुक्ल', /darbar|darabar|दरबार/i],
    ['गोदान', 'प्रेमचंद', /godan|गोदान/i],
  ],
  'Other spellings': [
    ['The Book of Disquiet', 'Fernando Pessoa', /disquiet/i],
    ['The Book of Disquiet', '', /disquiet/i],
    ['Ka: Stories of the Mind and Gods of India', 'Roberto Calasso', /^ka\b/i],
    ['Mirror of the Sea, The', 'Conrad, Joseph', /mirror of the sea/i],
    ['The Hearing Trumpet (Penguin Modern Classics)', 'Leonora Carrington', /hearing trumpet/i],
    ['Kokoro', 'Natsume Soseki, translated by Edwin McClellan', /kokoro/i],
    ['Kosala', 'Bhalchandra Nemade', /kosal|कोसला/i],
    ['Obabakoak', 'Bernardo Atxaga', /obabakoak/i],
    ['Codex Seraphinianus', 'Luigi Serafini', /seraphinianus/i],
    ['Мастер и Маргарита', 'Михаил Булгаков', /маст|master/i],
    ['The Peregrine', 'J.A. Baker', /peregrine/i],
  ],
  'No author': [
    ['Himalayan Journal', 'Himalayan Club', /himal[a-z]* journal$/i],
    ['The Himalayan Journal', 'The Himalayan Club', /himal[a-z]* journal$/i],
    ['Canadian Alpine Journal', '', /canadian alpine journal/i],
    ['American Alpine Journal 1988', 'American Alpine Club', /american alpine journal/i],
    ['Trekking in the Indian Himalaya', 'Lonely Planet', /trekking in the indian himalaya/i],
    ['Granta 40', 'Granta Publications', /granta 40/i],
    ['The Oxford English Dictionary', 'Oxford University Press', /oxford english dictionary/i],
    ['Guinness World Records 2010', '', /guinness/i],
  ],
};

test('what the live services know', async () => {
  const lines: string[] = [];
  for (const [name, isbns] of Object.entries(ISBNS)) {
    const many = await openLibrary.findMany(isbns);
    // Imports ask Inventaire only; a scan asks the national libraries too.
    for (const isbn of isbns.filter(one => !many[one] && /^978[23]/.test(one))) {
      const one = await openLibrary.find(isbn);
      if (one) many[isbn] = one;
    }
    const found = Object.values(many);
    lines.push(
      `${name}: ${found.length} of ${isbns.length} ISBNs, ${
        found.filter(f => f.coverId).length
      } with a cover${found.map(f => `\n    ${f.title} / ${f.author} (${sourceOf(f) ?? 'openLibrary'})`).join('')}`,
    );
  }
  for (const [name, titles] of Object.entries(TITLES)) {
    let right = 0;
    const misses: string[] = [];
    for (const [title, author, want] of titles) {
      const hits = await openLibrary.search(title, author);
      // Library spellings carry accents the patterns above leave out.
      const plain = (text: string) =>
        text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (hits.some(hit => want.test(plain(hit.title)))) right++;
      else misses.push(`${title} / ${author || '-'} -> ${hits[0]?.title ?? 'nothing'}`);
    }
    lines.push(`${name}: ${right} of ${titles.length} titles`);
    lines.push(...misses.map(m => `    missed: ${m}`));
  }
  console.log(lines.join('\n'));
}, 180_000);
