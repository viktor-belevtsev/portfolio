import { createHash } from 'node:crypto';
import { z } from 'zod';
import { policies } from '../../content/policies.ts';

const release = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('draft') }),
  z.strictObject({ status: z.literal('published'), sha256: z.hash('sha256') }),
]);

// Approve the pair and both translations together. Editing any copy requires review again.
export const noticeDigest = createHash('sha256').update(JSON.stringify(policies)).digest('hex');

export function noticeState(input: unknown, env: Record<string, string | undefined>) {
  const decision = release.parse(input);
  const published = decision.status === 'published';
  if (published && decision.sha256 !== noticeDigest) throw Error('Notice approval is stale');
  const review =
    !published && !env.VERCEL && env.VERCEL_ENV === 'preview' && env.LOCAL_NOTICE_REVIEW === '1';
  return { noticesVisible: published || review, noticesPublished: published };
}
