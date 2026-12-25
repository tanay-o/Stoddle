#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""
Checks every Stoddle pick's line against the book's text on Project Gutenberg (1.2).

Reads src/domain/quotedPicks.ts, downloads each text once into .picks-cache/ (gitignored), and
looks for the line word for word. Only line breaks, Gutenberg's _italics_ marks, its -- for a dash, the
shape of quotation marks and the ellipsis that shows a cut are allowed to differ. The book's title must be
at the top of the text too. It exits with an error when anything differs.

Run from the repository root:  python3 -I scripts/check-pick-quotes.py
"""
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, 'src', 'domain', 'quotedPicks.ts')
CACHE = os.path.join(ROOT, '.picks-cache')
FIELD = r"{}:\s*'((?:[^'\\]|\\.)*)'"


def plain(text):
    text = text.replace('_', '').replace('--', '—')
    for curly, straight in (('“', '"'), ('”', '"'), ('‘', "'"), ('’', "'")):
        text = text.replace(curly, straight)
    return re.sub(r'\s+', ' ', text).strip()


def text_of(number):
    path = os.path.join(CACHE, f'gutenberg-{number}.txt')
    if not os.path.exists(path):
        url = f'https://www.gutenberg.org/cache/epub/{number}/pg{number}.txt'
        request = urllib.request.Request(url, headers={'User-Agent': 'quote-check/1.0'})
        with urllib.request.urlopen(request, timeout=60) as answer:
            data = answer.read()
        with open(path, 'wb') as f:
            f.write(data)
    with open(path, encoding='utf-8') as f:
        return f.read()


def check(entry):
    title, quote = (re.search(FIELD.format(k), entry).group(1).replace("\\'", "'")
                    for k in ('title', 'quote'))
    number = re.search(r'gutenberg: (\d+)', entry).group(1)
    text = plain(text_of(number))
    if plain(title).lower() not in text[:1500].lower():
        return f'{title}: text {number} is another book'
    if plain(quote.strip('…')) not in text:
        return f'{title}: the line is not in text {number}'
    return None


def main():
    os.makedirs(CACHE, exist_ok=True)
    with open(SOURCE, encoding='utf-8') as f:
        entries = re.findall(r'^  \{\n(.*?)^  \},', f.read(), re.S | re.M)
    with ThreadPoolExecutor(3) as pool:
        wrong = [problem for problem in pool.map(check, entries) if problem]
    print('\n'.join(wrong) or f'All {len(entries)} lines match.')
    sys.exit(1 if wrong or not entries else 0)


if __name__ == '__main__':
    main()
