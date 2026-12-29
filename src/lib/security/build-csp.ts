import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { NextAdapter } from 'next';

const manifest = 'src/content/generated/csp.json';
const digest = (text: string) =>
  "'sha256-" + createHash('sha256').update(text.replace(/\r\n?/g, '\n')).digest('base64') + "'";

// next-themes 0.4.x inserts this one temporary stylesheet on theme changes.
const themeReset =
  '*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}';

// Match the pinned renderer's output only. This is not a sanitizer for untrusted HTML.
export function documentPolicy(html: string) {
  const scripts = new Set<string>();
  const styles = new Set<string>();
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!body || attributes.includes('type="application/ld+json"')) continue;
    if (
      !/^(?:self\.__next_f\.push\(|\(self\.__next_f=|\(globalThis\["TURBOPACK"\]|\(\(a,b,c,d,e,f,g,h\)=>)/.test(
        body,
      )
    )
      throw new Error('Review unexpected inline script before shipping');
    scripts.add(digest(body));
  }
  if (!scripts.size) throw new Error('Missing Next.js bootstrap');
  for (const [, value] of html.matchAll(/\sstyle="([^"]+)"/g)) {
    if (
      !/^(?:color:transparent|text-align:(?:left|center|right)|animation-duration:\d+ms|--day:#[\da-f]+;--night:#[\da-f]+)$/i.test(
        value,
      )
    )
      throw new Error('Review unexpected inline style before shipping');
    styles.add(digest(value));
  }

  return [
    "default-src 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "connect-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "script-src-attr 'none'",
    "script-src 'self' " + [...scripts].join(' '),
    "style-src 'self' " + digest(themeReset),
    styles.size
      ? "style-src-attr 'unsafe-hashes' " + [...styles].join(' ')
      : "style-src-attr 'none'",
  ].join('; ');
}

function verifyNotices(root: string, filePath: string) {
  const source = readFileSync(join(root, 'THIRD_PARTY_NOTICES.md'));
  new TextDecoder('utf-8', { fatal: true }).decode(source);
  if (!source.length || !source.equals(readFileSync(filePath)))
    throw new Error('Static third-party notices must match the reviewed source');
}

function publication(root: string) {
  const projects: { slug: string }[] = JSON.parse(
    readFileSync(join(root, 'src/content/generated/params.json'), 'utf8'),
  );
  const { noticesVisible }: { noticesVisible: boolean } = JSON.parse(
    readFileSync(join(root, 'src/content/generated/notices.json'), 'utf8'),
  );
  const required = ['en', 'ru'].flatMap((locale) =>
    [
      '',
      '/404',
      '/work',
      '/about',
      '/contact',
      ...(noticesVisible ? ['/cookies', '/privacy'] : []),
      ...projects.map(({ slug }) => '/work/' + slug),
    ].map((suffix) => '/' + locale + suffix),
  );
  const hidden = noticesVisible
    ? []
    : ['en', 'ru'].flatMap((locale) =>
        ['privacy', 'cookies'].map((notice) => '/' + locale + '/' + notice),
      );
  return { required, hidden };
}

function checkPolicies(root: string, policies: Record<string, string>) {
  for (const route of publication(root).required) {
    if (!policies[route]) throw new Error('Missing static HTML for ' + route);
  }
  for (const [route, policy] of Object.entries(policies)) {
    if (policy.length > 7500) throw new Error('Check CSP response header budget for ' + route);
  }
}

function writePolicies(root: string, policies: Record<string, string>) {
  checkPolicies(root, policies);
  writeFileSync(join(root, manifest), JSON.stringify(policies));
  console.log('CSP generated for ' + Object.keys(policies).length + ' static documents.');
}

type AdapterContext = Parameters<NonNullable<NextAdapter['onBuildComplete']>>[0];

/**
 * Adapter builds use opaque cache keys, not .next/server/app/<route>.html.
 * Resolve files through the public output descriptors before the provider packages them.
 */
export function generateAdapterPolicies({ outputs, projectDir, config }: AdapterContext) {
  const root = projectDir;
  const { required, hidden } = publication(root);
  const documents = new Map<string, { filePath: string; status?: number }>();
  for (const output of outputs.prerenders) {
    const filePath = output.fallback?.filePath;
    if (filePath?.endsWith('.html')) {
      documents.set(output.pathname, {
        filePath,
        status: output.fallback?.initialStatus,
      });
    }
  }
  for (const output of outputs.staticFiles) {
    if (output.filePath.endsWith('.html') && !documents.has(output.pathname))
      documents.set(output.pathname, { filePath: output.filePath });
  }

  const noticeFile =
    outputs.prerenders.find(({ pathname }) => pathname === '/third-party-notices.txt')?.fallback
      ?.filePath ??
    outputs.staticFiles.find(({ pathname }) => pathname === '/third-party-notices.txt')?.filePath;
  if (!noticeFile) throw new Error('Missing static third-party notices in adapter output');
  verifyNotices(root, noticeFile);

  const policies: Record<string, string> = {};
  for (const route of required) {
    const document = documents.get(route);
    if (!document) throw new Error('Missing static HTML for ' + route);
    policies[route] = documentPolicy(readFileSync(document.filePath, 'utf8'));
  }
  for (const route of hidden) {
    if (documents.get(route)?.status !== 404) throw new Error('Unexpected public notice: ' + route);
  }

  const middleware = outputs.middleware;
  const target = resolve(root, manifest);
  if (!middleware || !Object.values(middleware.assets).some((source) => resolve(source) === target))
    throw new Error('Missing CSP asset in proxy adapter output');

  writePolicies(root, policies);

  // The trace was created while the file was empty. Update the adapter's file
  // fingerprints along with the bytes so a cached function cannot use stale hashes.
  // This is Next 16.5's file fingerprint scheme (not the document CSP hash).
  const fingerprint = createHash('sha256')
    .update(config.outputHashSalt ?? '')
    .update('file:')
    .update(readFileSync(target))
    .digest('hex');
  for (const output of [
    middleware,
    ...outputs.pages,
    ...outputs.pagesApi,
    ...outputs.appPages,
    ...outputs.appRoutes,
  ]) {
    for (const [key, source] of Object.entries(output.assets)) {
      if (resolve(source) === target) output.assetsHashes[key] = fingerprint;
    }
  }
}

function generateLocalPolicies() {
  const root = process.cwd();
  const dir = '.next/server/app';
  verifyNotices(root, join(dir, 'third-party-notices.txt.body'));
  const policies: Record<string, string> = {};
  for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const path = '/' + file.split(sep).join('/');
    if (!/^\/(en|ru)(?:\/.*)?\.html$/.test(path)) continue;
    policies[path.slice(0, -5)] = documentPolicy(readFileSync(join(dir, file), 'utf8'));
  }
  const trace = JSON.parse(readFileSync('.next/server/middleware.js.nft.json', 'utf8'));
  if (!trace.files.some((file: string) => file.split(sep).join('/').endsWith(manifest)))
    throw new Error('Missing CSP asset in proxy file trace');
  for (const route of publication(root).hidden) {
    const meta = readFileSync(join(dir, route.slice(1) + '.meta'), 'utf8');
    if (JSON.parse(meta).status !== 404) throw new Error('Unexpected public notice: ' + route);
  }
  writePolicies(root, policies);
}

if (import.meta.main) {
  if (process.argv.includes('--prepare')) {
    // Ensure Next file tracing can include the final asset before prerendering.
    writeFileSync(manifest, '{}');
  } else if (process.env.NEXT_ADAPTER_PATH) {
    // The adapter must have populated the trace target before packaging.
    // The initial empty manifest and this required-route test prevent silent skipping.
    checkPolicies(process.cwd(), JSON.parse(readFileSync(manifest, 'utf8')));
    console.log('CSP adapter manifest verified.');
  } else {
    generateLocalPolicies();
  }
}
