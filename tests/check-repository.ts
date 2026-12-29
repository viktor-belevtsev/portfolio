import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(file, 'utf8').trim();
const { packageManager } = JSON.parse(read('package.json'));
assert.equal(process.versions.node, read('.node-version'), 'Use the pinned Node version');
assert.equal(
  process.env.npm_config_user_agent?.split(' ')[0],
  packageManager.replace('@', '/'),
  'Run with pinned pnpm',
);

const probes = [
  '.env',
  '.env.local',
  '.env.production.local',
  'nested/.env.example',
  'id_ed25519',
  'test.key',
  'key.pem',
  '.npmrc',
  '.vercel/project.json',
  'test-results/run.json',
  'src/content/generated/projects.ts',
  '.tools/review/file.png',
  '.next/server/test.js',
  'local-review.zip',
  'trace.har',
  'public/images/portrait-original.png',
  'raw-photo.png',
  'raw-photo.webp',
  'IMG_0001.PNG',
];
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' });
const ignored = git('check-ignore', '--no-index', ...probes)
  .trim()
  .split(/\r?\n/);
assert.deepEqual(ignored, probes, 'Missing ignore rules');
git(
  'ls-files',
  '--error-unmatch',
  '.env.example',
  'pnpm-lock.yaml',
  '.node-version',
  'scripts/shiki-audit.mjs',
  'compliance/sbom.cdx.json',
);
const forced = git('ls-files', '-ci', '--exclude-per-directory=.gitignore', '-z');
assert(!forced, 'Tracked files match repository ignore rules. Inspect git ls-files -ci locally.');
console.log('Pinned toolchain, tracked inputs and repository exclusions verified.');
