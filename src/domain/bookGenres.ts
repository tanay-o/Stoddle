// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What kind of book it is (1.2; the user's design, 2026-12-27): Stoddle's own genres, every one that
 * fits and three at most, then a few subjects a reader would say. Both are worked out from what the
 * phone already has: Open Library's subjects, which mix shelf codes, prizes and other languages with
 * what a book is about, and the genre a Stoddle pick was chosen for. A book nothing fits has none.
 */
import { PICKS_CATALOG } from './picksCatalog';
import { GENRES } from './profiles';

export type Genre = (typeof GENRES)[number];

const MOST_GENRES = 3;
const MOST_SUBJECTS = 4;

/** Subjects a book is that kind of when it has them. They are matched in small letters. */
const TELLS: Record<Genre, RegExp> = {
  // "Science fiction & fantasy" is a shelf for both, and the book on it is mostly the first.
  Fantasy:
    /^(?!.*science[- ]fiction).*(\bfantasy\b|\bfantastic fiction\b|\b(wizards|dragons|elves|fairies)\b)|^magic\b/,
  'Sci-fi':
    /\bscience[- ]fiction\b|\bsci-?fi\b|\bspace opera\b|\bcyberpunk\b|\blife on other planets\b|\bdystopia/,
  Mystery:
    /\bmyster(y|ies)\b|\bdetective\b|\bwhodunit\b|\bprivate investigators?\b/,
  Thriller:
    /\bthrillers?\b|\bsuspense\b|\bespionage\b|\bspy (stories|fiction)\b/,
  Romance: /\bromance\b|\blove stories\b|\bcourtship\b/,
  Historical:
    /\bhistorical (fiction|novels?)\b|\bfiction\b.*\bhistorical\b|^historical\b/,
  Horror:
    /\bhorror\b|\bghost (stories|fiction)\b|\bvampires?\b|\bzombies?\b|\boccult fiction\b/,
  Poetry: /\bpoe(try|ms)\b/,
  'Graphic novels':
    /\bgraphic (novels?|books?)\b|\bcomic(s| books)\b|\bmanga\b/,
  // One made into a comic for young readers isn't written for them.
  'Young adult':
    /^(?!.*(adaptation|classics|comics)).*\byoung adult (fiction|works|literature|novels?)\b|^young adult$|\bteen(age)? fiction\b/,
  Biography: /\bbiograph(y|ies)\b/,
  Memoir:
    /\bmemoirs?\b|(?<!biography (&|and) )\bautobiograph(y|ies)\b|\bdiaries\b/,
  History: /^(world |military |ancient |american )?history\b|, history\b/,
  Science:
    /^(popular |life )?sciences?\b(?! fiction)|\b(physics|astrophysics|cosmology|astronomy|biology|evolution|genetics|neuroscience|mathematics|ecology|zoology|botany|chemistry|oncology|toxicology)\b/,
  Philosophy: /\bphilosoph(y|ical)\b|^ethics\b|\bstoic/,
  'Self-help':
    /\bself[- ](help|actualization|management|improvement|realization)\b(?! groups)|\bpersonal growth\b|\bconduct of life\b|^success\b/,
  Business:
    /\bbusiness\b|^(management|entrepreneurship|marketing|investing|investments?|finance|corporations|economics|personal finance)\b/,
  Travel: /^travel\b|\bdescription and travel\b|\bvoyages and travels\b/,
  Classics:
    /^classics?$|\bclassics?,? (literature|fiction)\b|\bfiction,? (\/ )?classics\b/,
  Literary: /\bliterary\b(?!.*(criticism|collections|prize|award))/,
};
/** They say how a book is thought of rather than what it is like, so they come last. */
const LAST: readonly Genre[] = ['Classics', 'Literary'];
/** Genres a made-up story can't have. */
const TRUE_ONLY: readonly Genre[] = [
  'Biography',
  'Memoir',
  'History',
  'Science',
  'Philosophy',
  'Self-help',
  'Business',
  'Travel',
];
/** Those any book can have; the rest are only for made-up stories. */
const EITHER: readonly Genre[] = ['Poetry', 'Graphic novels', 'Classics'];
/** Stories and poems in print before this are classics, whatever their subjects say. */
const CLASSIC_BEFORE = 1930;
/** A comic says so early. Further down it is a comic that was made of the book. */
const COMIC_WITHIN = 12;

const MADE_UP =
  /(?<!non)(?<!non[- ])\bfiction\b|\bnovels?\b|\bfictitious\b|\bromance\b|\b(love|detective and mystery|horror|adventure) stories\b/;
const TRUE =
  /\bnon-?\s?fiction\b|\bbiograph(y|ies)\b|\bmemoir|, history\b|^history\b|\bdescription and travel\b|\bself[- ]help\b|\bbusiness\b|\bpopular works\b/;

/** The genres a book is a Stoddle pick for, by its Open Library work ID. */
export function pickedFor(workId: string | null | undefined): Genre[] {
  if (!workId) return [];
  const of = PICKS_CATALOG.filter(pick => pick.workId === workId);
  return GENRES.filter(genre => of.some(pick => pick.genre === genre));
}

const count = (subjects: readonly string[], tell: RegExp) =>
  subjects.filter(subject => tell.test(subject)).length;

export interface BookKind {
  /** Open Library's, in its order. */
  subjects: readonly string[];
  /** The year it was first published, as the book's details have it. */
  published?: string | null;
  /** The genres it is a Stoddle pick for, which are certain. */
  known?: readonly Genre[];
}

export function bookGenres({
  subjects,
  published = null,
  known = [],
}: BookKind): Genre[] {
  const said = [...new Set(subjects.map(s => s.toLowerCase().trim()))];
  const madeUp = count(said, MADE_UP);
  const real = count(said, TRUE);
  const may = (genre: Genre) => {
    if (EITHER.includes(genre)) return true;
    const sure = known.find(one => !EITHER.includes(one));
    if (sure) return TRUE_ONLY.includes(genre) === TRUE_ONLY.includes(sure);
    // As much of each is a story: "History" is said of many.
    const story = madeUp > 0 && madeUp >= real;
    return TRUE_ONLY.includes(genre) ? !story : story || real === 0;
  };
  const times = (genre: Genre) =>
    genre === 'Graphic novels' &&
    count(said.slice(0, COMIC_WITHIN), TELLS[genre]) === 0
      ? 0
      : count(said, TELLS[genre]);
  const scored = (Object.keys(TELLS) as Genre[])
    .filter(may)
    .map(genre => ({ genre, times: times(genre) }))
    .filter(one => one.times > 0);
  const top = Math.max(0, ...scored.map(one => one.times));
  const found = scored
    // Said once among much of another kind is somebody's slip, not a genre.
    .filter(one => LAST.includes(one.genre) || one.times * 3 >= top)
    .sort((a, b) => b.times - a.times)
    .map(({ genre }) => genre);
  const year = Number(published?.match(/\d{4}/)?.[0]);
  const old =
    year < CLASSIC_BEFORE &&
    (madeUp > real ||
      found.includes('Poetry') ||
      known.some(one => !TRUE_ONLY.includes(one)));
  const all = new Set<Genre>([
    ...known,
    ...found,
    ...(old ? (['Classics'] as const) : []),
  ]);
  // The past in a classic was the present when it was written.
  if (all.has('Classics') && !known.includes('Historical'))
    all.delete('Historical');
  return [
    ...[...all].filter(genre => !LAST.includes(genre)),
    ...LAST.filter(genre => all.has(genre)),
  ].slice(0, MOST_GENRES);
}

/** Shelf words, prizes, school grades and the like: true of many books, and about none. */
const SAYS_NOTHING =
  /^(general|literature|fictional works|roman|romans|novels?|novela|novelas|adult|readers?|drama|criticism and interpretation|translations?.*|popular works|case studies|manuscripts|facsimiles|specimens|adaptations|juvenile works|books and reading|social aspects|psychological aspects|physiological aspects|political aspects|history and criticism|biographies|miscellanea|literary|literary collections|contemporary|modern|classic|humou?rous|coming soon|politics|american|english|text-?books.*|examinations.*|large type.*|.*\blanguage materials?|.*\blanguage|staff picks|.* staff picks|new york times.*|.*\bbestsellers?|.*\bwinner|.*\bfinalist|.*\bawards?\b.*|.*\bprize\b.*|.*\bmedal|reading level.*|long now.*|unabridged.*|audio.*|.*audiobooks?|.*manual for civilization|.*collection|open syllabus.*|stonewall.*|.*_.*|social themes|.* literature|.*fiction.*|.*novels.*|.*stories|.*comic.*|bildungsroman.*|psychology|science|history|travel|biography|philosophy|business|nature|religion|classics|poetry|romance|fantasy|horror|mystery|thrillers?|suspense|memoirs?|historical|young adult|juvenile.*|children'?s.*|accessible book|protected daisy|in library)$/;
/** A name turned round, a year, a shelf number, or more than a label holds. */
const NO_LABEL = /[\d/&"():;.]|--|, /;
/** Words that end as English ones don't. Open Library has subjects in many languages. */
const FOREIGN =
  /[^\x00-\x7F]|\b\w*(ismo|ismus|isme|idad|itat|keit|heit|schaft|ung|ieren|iek|tion s|eur|eurs|ique|iques|ienne|aire|aires|etje|heid|zione|mento|logie|grafie|graphie|cion|ciones|ncia|ncias|aje|ajes|oren|teit)\b|\b(de|der|die|das|und|et|en|y|la|le|les|los|las|el|del|des|du|il|van|och|i|e|chez|zur|zum)\b|\b(ancianos|campesinos|espace|trous|hombre|cosmogonie|kosmologie|obras|historia|histoire|antike|champignons|univers|cocineros|amistad|lyrik|politik|krimi|san wen|novelas|kosmos|raumfahrt|astronomie|amerikanisches|v leposlovju|medosebni|envejecimiento|etologia|genetica|origine|voyage|casas|filosofia|unternehmer|selbstbild|erfolg|solitarios|schwarze|aviadores|policier|hombres|mujeres|familia|familles|muerte|amor|guerra|amis|temps|vie|mort|ehefrau|ehemann|enfants|cambio|exito|logro|libros|kinder|liebe|leben|tod|krieg|mord|zeit|sosyobiyoloji|chang pian xiao shuo)\b/;
const SMALL = new Set(['and', 'of', 'in', 'the', 'a', 'an', 'on', 'for', 'to']);

/** Open Library writes these in small letters on its shelf marks. */
const NAMES =
  /\b(great britain|new (york|england|zealand|orleans|jersey|mexico)|united states|(north|south|east|west) (africa|america|asia|korea|carolina)|long island|los angeles|san francisco|world war|civil war|american)\b/gi;
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
/** How it is written on its label: "SOCIAL SCIENCES" and "great britain" are put right. */
const written = (label: string) =>
  capital(
    label.length > 5 && label === label.toUpperCase()
      ? label.toLowerCase()
      : label,
  ).replace(NAMES, name => name.split(' ').map(capital).join(' '));

/** "Cancer—Fiction", "Cancer, fiction" and "Fiction, cancer" are all about cancer. */
function plain(subject: string): string {
  return subject
    .replace(/\s+/g, ' ')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*(—|--|\/|,)\s*fiction\b\.?$/i, '')
    .replace(/\s+in fiction$/i, '')
    .replace(/^fiction\s*(—|--|\/|,)\s*/i, '')
    .replace(/,\s*(general|popular works)$/i, '')
    .replace(/[.\s]+$/, '')
    .trim();
}
const oneOf = (word: string) =>
  word.replace(/ies$/, 'y').replace(/(?<=[^s])s$/, '');
const sameAs = (label: string) => label.split(' ').map(oneOf).join(' ');

/**
 * A few of its subjects as a reader would say them, those Open Library says most ways first: they are
 * what it is about, and in English.
 */
export function bookSubjects(
  subjects: readonly string[],
  genres: readonly Genre[] = [],
  title = '',
): string[] {
  const own = sameAs(title.toLowerCase());
  const found = new Map<string, { label: string; times: number }>();
  for (const subject of subjects) {
    const label = plain(subject);
    const low = label.toLowerCase();
    if (label.length < 3 || label.length > 28) continue;
    if (SAYS_NOTHING.test(low) || NO_LABEL.test(label) || FOREIGN.test(low))
      continue;
    // A place is written in small letters when it comes with "fiction": the other way is right.
    const same = sameAs(low);
    // The book's own name says nothing about it.
    if (same === own) continue;
    const had = found.get(same);
    if (!had) found.set(same, { label, times: 1 });
    else {
      had.times += 1;
      const capitals = (text: string) => text.replace(/[^A-Z]/g, '').length;
      if (capitals(label) > capitals(had.label)) had.label = label;
    }
  }
  const tells = genres.map(genre => TELLS[genre]);
  const kept: string[] = [];
  const all = [...found.entries()]
    .filter(
      ([, { label }]) => !tells.some(tell => tell.test(label.toLowerCase())),
    )
    .sort(([, a], [, b]) => b.times - a.times);
  for (const [same, { label }] of all) {
    if (kept.length === MOST_SUBJECTS) break;
    // "Married women" says no more beside "Women".
    const words = same.split(' ').filter(word => !SMALL.has(word));
    const again = kept.some(other => {
      const others = sameAs(other.toLowerCase()).split(' ');
      return words.some(word => word.length > 3 && others.includes(word));
    });
    if (!again) kept.push(written(label));
  }
  return kept;
}
