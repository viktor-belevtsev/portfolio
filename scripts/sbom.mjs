// From a frozen install: pnpm list --depth Infinity --json | node scripts/sbom.mjs
import console from 'node:console';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { parsers } from 'prettier/plugins/yaml';
const { fetch, AbortSignal } = globalThis;

const file = 'compliance/sbom.cdx.json';
const read = (file) => readFileSync(file, 'utf8');
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const app = JSON.parse(read('package.json'));
// Pinned Prettier provides the YAML syntax tree. Read scalars literally, reject unexpected shapes.
function value(node) {
  if (typeof node.value === 'string') return node.value;
  const { type, children } = node;
  if (type === 'mapping' || type === 'flowMapping') {
    return Object.fromEntries(children.map((item) => item.children.map(value)));
  }
  if (type === 'sequence' || type === 'flowSequence') return children.map(value);
  assert.equal(children.length, 1, type);
  return value(children[0]);
}
const tree = parsers.yaml.parse(read('pnpm-lock.yaml'));
assert.equal(tree.children.length, 1);
const lock = value(tree.children[0].children[1]);
assert.equal(lock.lockfileVersion, '9.0');
const id = (snapshot) => snapshot.split('(')[0];
const entries = Object.keys(lock.snapshots);
assert.deepEqual(
  entries.map(id).sort(),
  Object.keys(lock.packages).sort(),
  'Reassess multiple peer contexts per package before grouping',
);
const fields = ['dependencies', 'devDependencies', 'optionalDependencies'];
const locations = new Map();
function inspect(node) {
  for (const field of fields)
    for (const [name, child] of Object.entries(node[field] ?? {})) {
      const key = name + '@' + child.version;
      assert(Object.hasOwn(lock.packages, key), key);
      locations.set(key, join(child.path, 'package.json'));
      inspect(child);
    }
}
const [root] = JSON.parse(
  read(0)
    .trim()
    .replace(/^\uFEFF/, ''),
);
assert.equal(root.name, app.name);
inspect(root);
assert.equal(locations.size, entries.length);
function refs(deps) {
  return Object.entries(deps ?? {}).map(([name, v]) => {
    const ref = name + '@' + (v.version ?? v);
    assert(Object.hasOwn(lock.snapshots, ref), ref);
    return id(ref);
  });
}
const graph = new Map(
  entries.map((ref) => {
    const s = lock.snapshots[ref];
    return [
      id(ref),
      [...new Set([...refs(s.dependencies), ...refs(s.optionalDependencies)])].sort(),
    ];
  }),
);
const direct = fields.slice(0, 2).map((key) => refs(lock.importers['.'][key]));
const reachable = direct.map((roots) => {
  const seen = new Set(roots);
  for (const k of seen) for (const child of graph.get(k)) seen.add(child);
  return seen;
});
const props = (o) => Object.entries(o).map(([k, value]) => ({ name: 'vb:' + k, value }));
const cache = new Map();
if (existsSync(file))
  for (const c of JSON.parse(read(file)).components) {
    if (c.purl) cache.set(c['bom-ref'] + c.hashes[0].content, c.licenses[0].expression);
  }
const components = [],
  dependencies = [];
const add = (c, dependsOn = []) => {
  components.push(c);
  dependencies.push({ ref: c['bom-ref'], dependsOn });
};
for (const [key, children] of graph) {
  const pos = key.lastIndexOf('@'),
    name = key.slice(0, pos),
    version = key.slice(pos + 1);
  const integrity = lock.packages[key].resolution.integrity;
  assert(integrity.startsWith('sha512-'));
  const content = Buffer.from(integrity.slice(7), 'base64').toString('hex');
  assert.equal(content.length, 128);
  const path = locations.get(key),
    installed = existsSync(path);
  let expression = cache.get(key + content);
  if (installed || !expression) {
    let json;
    if (installed) json = JSON.parse(read(path));
    else {
      assert(
        process.argv.includes('--lookup'),
        'Missing license metadata for ' + key + '. Review before allowing --lookup.',
      );
      assert(/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name));
      const url =
        'https://registry.npmjs.org/' +
        encodeURIComponent(name) +
        '/' +
        encodeURIComponent(version);
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      assert(response.ok, key);
      json = await response.json();
      assert.equal(json.dist.integrity, integrity);
    }
    assert.equal(json.name, name);
    assert.equal(json.version, version);
    expression = json.license;
  }
  assert.equal(typeof expression, 'string', key);
  const paths = reachable.map((s, i) => (s.has(key) ? (i ? 'dev' : 'prod') : null)).filter(Boolean);
  assert(paths.length, key);
  const purl = 'pkg:npm/' + name.replace('@', '%40') + '@' + version;
  add(
    {
      type: 'library',
      'bom-ref': key,
      name,
      version,
      purl,
      hashes: [{ alg: 'SHA-512', content }],
      licenses: [{ expression }],
      properties: props({
        paths: paths.join('+'),
        direct: direct[0].includes(key) ? 'prod' : direct[1].includes(key) ? 'dev' : 'no',
        manifest: installed ? 'local' : 'registry',
      }),
    },
    children,
  );
}
const fonts = ['Regular', 'Medium', 'SemiBold'].map(
  (weight) => 'src/app/fonts/IBMPlexMono-' + weight + '.woff2',
);
for (const name of fonts)
  add({
    type: 'file',
    name,
    version: '2.3',
    'bom-ref': name,
    hashes: [{ alg: 'SHA-256', content: sha(name) }],
    licenses: [{ license: { id: 'OFL-1.1-RFN' } }],
  });
// File evidence supplements the install graph. Re-review upstream notices before changing this set.
const shikiVersion = app.dependencies.shiki;
const addAsset = (owner, name, content, expression, source) => {
  const parent = owner + '@' + shikiVersion;
  const ref = parent + '/' + name;
  const entry = dependencies.find((d) => d.ref === parent);
  assert(entry, 'Review Shiki package versions');
  entry.dependsOn.push(ref);
  add({
    type: 'file',
    name: owner + '/' + name,
    'bom-ref': ref,
    hashes: [{ alg: 'SHA-256', content }],
    licenses: [{ expression }],
    properties: props({ source, usage: 'Server highlighting for populated catalog' }),
  });
};
for (const [family, names, source] of [
  [
    'langs',
    [
      'css',
      'html',
      'javascript',
      'json',
      'jsx',
      'powershell',
      'shellscript',
      'sql',
      'tsx',
      'typescript',
    ],
    'Microsoft VS Code grammars',
  ],
  ['themes', ['github-dark', 'github-light-high-contrast'], 'Primer GitHub themes'],
]) {
  const owner = '@shikijs/' + family;
  const dir = dirname(locations.get(owner + '@' + shikiVersion));
  for (const name of names) {
    const file = 'dist/' + name + '.mjs';
    addAsset(owner, file, sha(join(dir, file)), 'MIT', source);
  }
}
const { wasmBinaryPromise } = await import('shiki/wasm');
const engineHash = createHash('sha256')
  .update(await wasmBinaryPromise)
  .digest('hex');
assert.equal(
  engineHash,
  'fd885c2d12e5951e59d761ebd4a006e06254b1491fd6f530c92b69fb4d8d77d9',
  'Review engine licenses',
);
addAsset(
  '@shikijs/engine-oniguruma',
  'onig.wasm',
  engineHash,
  'MIT AND BSD-2-Clause',
  'vscode-oniguruma 1.7.0 / Oniguruma 6.9.5_rev1',
);

const application = {
  type: 'application',
  name: app.name,
  version: app.version,
  'bom-ref': 'root',
  properties: props({
    'lock-sha256': sha('pnpm-lock.yaml'),
    'package-manager': app.packageManager,
  }),
};
dependencies.unshift({ ref: 'root', dependsOn: [...direct.flat(), ...fonts] });
const result = {
  bomFormat: 'CycloneDX',
  specVersion: '1.6',
  version: 1,
  metadata: { component: application },
  components,
  dependencies,
};
writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
console.log(
  entries.length,
  'locked packages,',
  fonts.length,
  'font files, 13 highlighting assets,',
  reachable.map((s) => s.size),
  'production and dev reachable',
);
