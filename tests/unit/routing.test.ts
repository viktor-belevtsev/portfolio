import { describe, expect, it } from 'vitest';
import { projectRoute, getPathname } from '../../src/i18n/navigation';
import { routing } from '../../src/i18n/routing';
import { preferredLocale } from '../../src/i18n/preference';
import en from '../../src/messages/en.json';
import ru from '../../src/messages/ru.json';

function keys(messages: object, prefix = ''): string[] {
  return Object.entries(messages)
    .flatMap(([key, value]) => {
      const name = prefix + key;
      if (typeof value === 'object') return keys(value, name + '.');
      expect(typeof value).toBe('string');
      expect(value.trim()).not.toBe('');
      return [name];
    })
    .sort();
}

describe('locale contract', () => {
  it('leaves preference negotiation to the proxy and static path generation to next-intl', () => {
    expect(routing).toMatchObject({
      locales: ['en', 'ru'],
      localePrefix: 'as-needed',
      defaultLocale: 'en',
      localeDetection: false,
      localeCookie: false,
    });
  });

  it.each([
    [undefined, null, 'en'],
    ['ru', 'en-GB', 'ru'],
    ['en', 'ru-RU', 'en'],
    ['invalid', 'ru-KZ', 'ru'],
    [undefined, 'RU-cyrl-RU;q=0.6, en-US;q=0.4', 'ru'],
    [undefined, 'ru;q=0.6, en-GB;q=0.9', 'en'],
    [undefined, 'fr, RU;q=0.8, en;q=0.8', 'ru'],
    [undefined, 'fr, de-AT', 'en'],
    [undefined, 'ru;q=0, *;q=0.5', 'en'],
    [undefined, 'en;q=0,*;q=0.7', 'ru'],
    [undefined, 'ru;q=1.5,ru;q=bad,en;q=0.4', 'en'],
    [undefined, 'russian, en;q=0.1, ru;q=0', 'en'],
    [undefined, 'ru;q=0.1, en;q=0.4, ru-RU;q=0.9', 'ru'],
  ] as const)('resolves %s and %s as %s', (saved, header, expected) => {
    expect(preferredLocale(saved, header)).toBe(expected);
  });

  it('keeps both message trees complete with the same leaf keys', () => {
    expect(keys(ru)).toEqual(keys(en));
  });

  it.each([
    ['/', '/', '/ru'],
    ['/about', '/about', '/ru/about'],
    ['/contact', '/contact', '/ru/contact'],
    ['/work', '/work', '/ru/work'],
    [projectRoute('test-slug'), '/work/test-slug', '/ru/work/test-slug'],
  ] as const)('maps %j to both public URLs', (href, english, russian) => {
    expect(getPathname({ locale: 'en', href })).toBe(english);
    expect(getPathname({ locale: 'ru', href })).toBe(russian);
  });
});
