import { expect, test } from 'vitest';
import { noticeDigest, noticeState } from '../../src/lib/content/notices';

const draft = { status: 'draft' };
const local = { VERCEL_ENV: 'preview', LOCAL_NOTICE_REVIEW: '1' };
const approved = { status: 'published', sha256: noticeDigest };

test('only an isolated local preview can render drafts', () => {
  for (const env of [
    {},
    { LOCAL_NOTICE_REVIEW: '1' },
    { VERCEL_ENV: 'preview' },
    { ...local, VERCEL_ENV: 'production' },
    { ...local, VERCEL: '1' },
  ]) {
    expect(noticeState(draft, env)).toEqual({ noticesVisible: false, noticesPublished: false });
  }
  expect(noticeState(draft, local)).toEqual({ noticesVisible: true, noticesPublished: false });
});

test('release approval does not depend on preview flags', () => {
  for (const env of [{}, local, { VERCEL_ENV: 'production', VERCEL: '1' }]) {
    expect(noticeState(approved, env)).toEqual({ noticesVisible: true, noticesPublished: true });
  }
});

test('partial, malformed and stale publication decisions stop the build', () => {
  for (const input of [
    {},
    { status: 'published' },
    { ...approved, sha256: '0'.repeat(64) },
    { status: 'draft', privacy: true },
    { status: 'public' },
  ]) {
    expect(() => noticeState(input, local)).toThrow();
  }
});
