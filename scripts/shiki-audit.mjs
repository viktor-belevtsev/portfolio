// Read-only measurement of a trusted local Next build. Run from the project root.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const root = resolve(process.argv[2] || '.', '.next');
const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name))
    .sort();
const server = files(join(root, 'server'));
const client = files(join(root, 'static')).filter((f) => f.endsWith('.js'));
const traces = [...server, ...readdirSync(root).map((f) => join(root, f))].filter((f) =>
  f.endsWith('.nft.json'),
);
const traced = new Set();
for (const f of traces) {
  const manifest = JSON.parse(readFileSync(f, 'utf8'));
  assert(!manifest.additionalRoots?.length, 'Review additional trace roots');
  for (const name of manifest.files) {
    const p = realpathSync.native(resolve(dirname(f), name));
    if (statSync(p).isFile()) traced.add(p);
  }
}
const external = [...traced].filter((f) => !f.startsWith(root + sep));
const shiki = external.filter((f) =>
  /\/node_modules\/(?:@shikijs\/[^/]+|shiki)\//.test(f.split(sep).join('/')),
);
const paths = shiki.map((f) => f.split(sep).join('/').split('/node_modules/').pop()).sort();
const filter = (s) =>
  paths.filter((f) => f.startsWith(s) && f.endsWith('.mjs')).map((f) => f.slice(s.length, -4));
const languages = filter('@shikijs/langs/dist/');
const themes = filter('@shikijs/themes/dist/');
const sum = (list) => list.reduce((v, f) => v + statSync(f).size, 0);
const hash = (v) => createHash('sha256').update(v).digest('hex');
const snippets = server
  .filter((f) => f.endsWith('.html'))
  .flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/<div class="snippet">.*?<\/code><\/pre>/gs)].map((m) =>
      hash(m[0]),
    ),
  );
const output = {
  traceCount: traces.length,
  serverBytes: sum(server),
  externalTraceBytes: sum(external),
  combinedBytes: sum(server) + sum(external),
  shikiBytes: sum(shiki),
  languages: languages.length,
  themes: themes.length,
  clientChunks: client.length,
  clientBytes: sum(client),
  clientGzipBytes: client.reduce((v, f) => v + gzipSync(readFileSync(f), { level: 9 }).length, 0),
  clientFingerprint: hash(
    client
      .map((f) => hash(readFileSync(f)))
      .sort()
      .join(''),
  ),
  snippetHashes: snippets,
  paths,
};
if (process.argv.includes('--check')) {
  const bill = JSON.parse(readFileSync('compliance/sbom.cdx.json', 'utf8'));
  const reviewed = bill.components.filter(
    (c) => c.type === 'file' && /^@shikijs\/(langs|themes)\//.test(c.name),
  );
  const expected = process.argv.includes('--populated') ? reviewed : [];
  const data = paths.filter((p) => /^@shikijs\/(langs|themes)\/dist\//.test(p));
  assert.deepEqual(
    data,
    expected.map((c) => c.name).sort(),
    'Unreviewed Shiki data in server trace',
  );
  for (const asset of expected) {
    const source = shiki.find((f) =>
      f
        .split(sep)
        .join('/')
        .endsWith('/' + asset.name),
    );
    assert.equal(hash(readFileSync(source)), asset.hashes[0].content, asset.name);
  }
  assert(
    !paths.some((p) => /bundle-full|engine-javascript/.test(p)),
    'Unexpected Shiki bundle or engine',
  );
  for (const f of client) {
    assert(
      !/@shikijs\/|github-light-high-contrast|oniguruma|shiki\/(?:langs|themes)/i.test(
        readFileSync(f, 'utf8'),
      ),
      f,
    );
  }
}
process.stdout.write(JSON.stringify(output, null, 2) + '\n');
