#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Checks the Stoddle picks list against Open Library once, before it is bundled (2026-12-16).

The list (docs/picks/source.md) was written by hand, and its ISBNs and Open Library work IDs
can't be trusted. For each book this script:

1. Searches Open Library by title and author and takes the closest match (same title, same
   author), not simply the first result. The list's own work ID wins when it is among the matches;
   otherwise the match with the most editions, which is the work Open Library groups them under.
   If the search matches nothing, the list's work ID is kept when its record has the same title.
2. Keeps the list's ISBN only when Open Library files that edition under the same work. Otherwise
   it takes an English print ISBN-13 from the work's editions.
3. Takes the cover from that edition, else the work's, and the page count from that edition,
   else the editions' median.

Run from the repository root:  python3 -I scripts/resolve-picks.py
It asks Open Library at most once a second, as Stoddle/<version> with the app's contact, and keeps
every answer in .picks-cache/ (gitignored) so a second run asks nothing again. It writes
src/domain/picksCatalog.ts and docs/picks/report.md. Books it can't match stay out of the catalog
and are listed in the report.
"""
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, 'docs', 'picks', 'source.md')
CATALOG = os.path.join(ROOT, 'src', 'domain', 'picksCatalog.ts')
REPORT = os.path.join(ROOT, 'docs', 'picks', 'report.md')
CACHE = os.path.join(ROOT, '.picks-cache')
HOST = 'https://openlibrary.org'
PACE_S = 1.05

GENRES = [
    'Literary', 'Fantasy', 'Sci-fi', 'Mystery', 'Thriller', 'Romance', 'Historical', 'Horror',
    'Classics', 'Poetry', 'Graphic novels', 'Young adult', 'Biography', 'Memoir', 'History',
    'Science', 'Philosophy', 'Self-help', 'Business', 'Travel',
]

LINE = re.compile(
    r'^(\d+)\. \*\*(.+?)\*\* — (.+?)(?: \*\(.+?\)\*)? \| ISBN: `([0-9X]+)` \| OLID: `(OL\d+W)`'
)


def read_config():
    """The app's version and contact, so Open Library sees the same name as the app's requests."""
    with open(os.path.join(ROOT, 'package.json'), encoding='utf-8') as f:
        version = json.load(f)['version']
    with open(os.path.join(ROOT, 'src', 'config.ts'), encoding='utf-8') as f:
        config = f.read()
    link = re.search(r"SOURCE_URL = '([^']+)'", config).group(1)
    email = re.search(r"REPORT_EMAIL: string \| null = '([^']+)'", config)
    contact = f'{link}; {email.group(1)}' if email else link
    return f'Stoddle/{version} ({contact})'


USER_AGENT = read_config()
last_request = 0.0


def get(path):
    """GET a JSON path from Open Library, cached on disk; None for a 404."""
    global last_request
    os.makedirs(CACHE, exist_ok=True)
    name = re.sub(r'[^A-Za-z0-9]+', '_', path)[:180] + '.json'
    cached = os.path.join(CACHE, name)
    if os.path.exists(cached):
        with open(cached, encoding='utf-8') as f:
            return json.load(f)
    for attempt in range(5):
        wait = PACE_S - (time.time() - last_request)
        if wait > 0:
            time.sleep(wait)
        last_request = time.time()
        request = urllib.request.Request(
            HOST + path, headers={'User-Agent': USER_AGENT, 'Accept': 'application/json'}
        )
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                data = json.loads(response.read().decode('utf-8'))
            break
        except urllib.error.HTTPError as error:
            if error.code == 404:
                data = None
                break
            if error.code in (429, 500, 502, 503, 504) and attempt < 4:
                time.sleep(5 * (attempt + 1))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt < 4:
                time.sleep(5 * (attempt + 1))
                continue
            raise
    with open(cached, 'w', encoding='utf-8') as f:
        json.dump(data, f)
    return data


def plain(text):
    text = unicodedata.normalize('NFKD', text)
    text = ''.join(c for c in text if not unicodedata.combining(c)).lower()
    text = text.replace('&', ' and ')
    return re.sub(r'[^a-z0-9 ]+', '', re.sub(r"['’]", '', text)).split()


def title_key(title):
    title = re.sub(r'\(.*?\)', '', title).split(':')[0]
    words = plain(title)
    while words and words[0] in ('the', 'a', 'an'):
        words = words[1:]
    return ' '.join(words)


def surnames(author):
    author = re.sub(r'\(.*?\)', '', author)
    names = re.split(r'\s*(?:&|,| and )\s*', author)
    return {plain(n)[-1] for n in names if plain(n)}


def same_title(a, b):
    a, b = title_key(a), title_key(b)
    return bool(a) and bool(b) and (a == b or a.startswith(b + ' ') or b.startswith(a + ' '))


def same_author(names, author_names):
    found = set()
    for name in author_names or []:
        words = plain(name)
        found.update(words)
    return bool(names & found)


def find_work(entry):
    """The work for an entry: (work id, search doc or None, how it was found) or (None, None, why)."""
    query = urllib.parse.urlencode({
        'title': re.sub(r'\(.*?\)', '', entry['title']).strip(),
        'author': re.sub(r'\(.*?\)', '', entry['author']).split('&')[0].strip(),
        'limit': 10,
        'fields': 'key,title,author_name,cover_i,edition_count,number_of_pages_median',
    })
    docs = (get(f'/search.json?{query}') or {}).get('docs', [])
    names = surnames(entry['author'])
    matches = [
        d for d in docs
        if same_title(entry['title'], d.get('title', '')) and same_author(names, d.get('author_name'))
    ]
    listed = f"/works/{entry['olid']}"
    for d in matches:
        if d['key'] == listed:
            return entry['olid'], d, 'listed'
    if matches:
        best = max(matches, key=lambda d: d.get('edition_count') or 0)
        return best['key'].split('/')[-1], best, 'searched'
    work = get(f'{listed}.json')
    if work and same_title(entry['title'], work.get('title', '')):
        return entry['olid'], None, 'listed (search found nothing)'
    return None, None, 'no match on Open Library'


def is_print(edition):
    form = (edition.get('physical_format') or '').lower()
    return not any(word in form for word in ('ebook', 'e-book', 'electronic', 'audio', 'cd', 'mp3'))


def is_english(edition):
    langs = [l.get('key') for l in edition.get('languages') or []]
    return not langs or '/languages/eng' in langs


def pick_edition(entry, work_id):
    """The edition to bundle: (isbn, edition, how)."""
    edition = get(f"/isbn/{entry['isbn']}.json")
    if edition and any(w.get('key') == f'/works/{work_id}' for w in edition.get('works') or []):
        return entry['isbn'], edition, 'listed'
    editions = (get(f'/works/{work_id}/editions.json?limit=100') or {}).get('entries', [])
    candidates = [
        e for e in editions
        if is_print(e) and is_english(e)
        and any(i.startswith(('978', '979')) and len(i) == 13 for i in e.get('isbn_13') or [])
    ]

    def score(e):
        return (bool(e.get('covers') and e['covers'][0] > 0), bool(e.get('number_of_pages')))

    if not candidates:
        return None, None, 'no English print ISBN-13 on Open Library'
    best = max(candidates, key=score)
    isbn = next(i for i in best['isbn_13'] if i.startswith(('978', '979')) and len(i) == 13)
    why = 'listed ISBN is another work' if edition else 'listed ISBN not on Open Library'
    return isbn, best, why


def parse():
    entries, genre = [], None
    with open(SOURCE, encoding='utf-8') as f:
        for line in f:
            heading = re.match(r'^### \d+\. (.+)$', line.strip())
            if heading:
                genre = next(g for g in GENRES if g.lower() == heading.group(1).strip().lower())
                continue
            m = LINE.match(line.strip())
            if m and genre:
                entries.append({
                    'genre': genre, 'rank': int(m.group(1)), 'title': m.group(2).strip(),
                    'author': m.group(3).strip(), 'isbn': m.group(4), 'olid': m.group(5),
                })
    return entries


def ts_string(text):
    return "'" + text.replace('\\', '\\\\').replace("'", '\\u2019').replace('’', '\\u2019') + "'"


def main():
    entries = parse()
    print(f'{len(entries)} entries, as {USER_AGENT}', file=sys.stderr)
    resolved, problems, changes = [], [], []
    for n, entry in enumerate(entries, 1):
        label = f"{entry['genre']} #{entry['rank']} {entry['title']} — {entry['author']}"
        print(f'[{n}/{len(entries)}] {label}', file=sys.stderr)
        work_id, doc, how = find_work(entry)
        if not work_id:
            problems.append((entry, how))
            continue
        isbn, edition, isbn_how = pick_edition(entry, work_id)
        if not isbn:
            problems.append((entry, isbn_how))
            continue
        covers = [c for c in (edition.get('covers') or []) if c and c > 0]
        cover = covers[0] if covers else (doc or {}).get('cover_i')
        if not cover:
            work = get(f'/works/{work_id}.json') or {}
            work_covers = [c for c in work.get('covers') or [] if c and c > 0]
            cover = work_covers[0] if work_covers else None
        pages = edition.get('number_of_pages') or (doc or {}).get('number_of_pages_median')
        if not cover or not pages:
            problems.append((entry, 'no cover' if not cover else 'no page count'))
            continue
        notes = []
        if work_id != entry['olid']:
            notes.append(f"work ID {entry['olid']} → {work_id}")
        if isbn != entry['isbn']:
            notes.append(f"ISBN {entry['isbn']} → {isbn} ({isbn_how})")
        if notes:
            changes.append((entry, '; '.join(notes)))
        resolved.append({**entry, 'workId': work_id, 'isbn': isbn, 'coverId': cover, 'pages': pages})

    with open(CATALOG, 'w', encoding='utf-8') as f:
        f.write('// SPDX-License-Identifier: AGPL-3.0-or-later\n')
        f.write('/**\n * Stoddle picks by genre (2026-12-16). Generated by scripts/resolve-picks.py from\n')
        f.write(' * docs/picks/source.md, checked against Open Library: do not edit by hand.\n */\n')
        f.write("import type { CatalogPick } from './picks';\n\n")
        f.write('export const PICKS_CATALOG: readonly CatalogPick[] = [\n')
        for r in resolved:
            f.write(
                f"  {{ genre: {ts_string(r['genre'])}, rank: {r['rank']}, title: {ts_string(r['title'])}, "
                f"author: {ts_string(r['author'])}, isbn: '{r['isbn']}', workId: '{r['workId']}', "
                f"coverId: {r['coverId']}, totalPages: {r['pages']} }},\n"
            )
        f.write('];\n')

    with open(REPORT, 'w', encoding='utf-8') as f:
        f.write('# Stoddle picks: check against Open Library\n\n')
        f.write('Made by `scripts/resolve-picks.py` from `docs/picks/source.md`. ')
        f.write(f'{len(entries)} books listed, {len(resolved)} bundled, {len(problems)} left out, ')
        f.write(f'{len(changes)} corrected.\n\n')
        f.write('## Left out\n\n')
        for entry, why in problems or []:
            f.write(f"- {entry['genre']} #{entry['rank']}: *{entry['title']}* — {entry['author']}: {why}\n")
        if not problems:
            f.write('None.\n')
        f.write('\n## Corrected\n\n')
        for entry, why in changes:
            f.write(f"- {entry['genre']} #{entry['rank']}: *{entry['title']}*: {why}\n")
        if not changes:
            f.write('None.\n')
    print(f'{len(resolved)} bundled, {len(problems)} left out, {len(changes)} corrected',
          file=sys.stderr)


if __name__ == '__main__':
    main()
