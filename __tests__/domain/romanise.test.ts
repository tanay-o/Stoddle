// SPDX-License-Identifier: AGPL-3.0-or-later
import { hasDevanagari, romanise, soundKey } from '../../src/domain/romanise';

describe('romanise: Devanagari as library catalogues spell it, without the accents', () => {
  it.each([
    ['श्यामची आई', 'syamaci ai'],
    ['साने गुरुजी', 'sane guruji'],
    ['ययाति', 'yayati'],
    ['बटाट्याची चाळ', 'batatyaci cala'],
    ['कोसला', 'kosala'],
    ['राग दरबारी', 'raga darabari'],
  ])('%s is %s', (written, spelled) => {
    expect(romanise(written)).toBe(spelled);
  });

  it('writes the nasal dot as the sound after it needs', () => {
    expect(romanise('खांडेकर')).toBe('khandekara');
    expect(romanise('अंबा')).toBe('amba');
    expect(romanise('हंस')).toBe('hamsa');
  });

  it('reads dotted letters, whether they come as one character or two', () => {
    expect(romanise('\u095C')).toBe('ra');
    expect(romanise('\u0921\u093C')).toBe('ra');
    expect(romanise('ज़')).toBe('za');
  });

  it('keeps everything else, digits as digits', () => {
    expect(romanise('वपु १९८४ Dune')).toBe('vapu 1984 Dune');
    expect(romanise('Dune')).toBe('Dune');
  });
});

it('tells Devanagari from other writing', () => {
  expect(hasDevanagari('आई')).toBe(true);
  expect(hasDevanagari('Aai, 告白, ব্যোমকেশ')).toBe(false);
});

describe('soundKey: the same words, however they were put into Latin letters', () => {
  it.each([
    ['श्यामची आई', 'Shyamchi Aai'],
    ['श्यामची आई', 'Syāmacī āī'],
    ['राग दरबारी', 'Raag Darbari'],
    ['राग दरबारी', 'Rāga darabārī'],
    ['प्रेमचंद', 'Premchand'],
    ['श्रीलाल शुक्ल', 'Shrilal Shukla'],
  ])('%s and %s agree', (a, b) => {
    expect(soundKey(a)).toBe(soundKey(b));
  });

  it('keeps different words apart', () => {
    expect(soundKey('ययाति')).not.toBe(soundKey('Godaan'));
  });
});
