# Architecture and verification

[English guide](AUTHORING.md) · [Руководство на русском](AUTHORING.ru.md) · [Repository overview](../README.md)

## Local setup

Use the versions in [the Node pin](../.node-version) and [package.json](../package.json). A Git checkout is required by the repository check, project preview and catalog fixture builder. For an extracted source archive, start in a fresh directory, run `git init -b main`, inspect the files and run `git add .` before installing. No commit, remote or credentials are needed. Run `pnpm install --frozen-lockfile`. The catalog and project preview reuse the local package store offline.

## Content to HTML

The [loader](../src/lib/content/load.ts) checks both translations, image dimensions and permitted article syntax. The [generator](../src/lib/content/generate.ts) produces the server catalog, localized MDX imports and route parameters under an ignored directory. Published projects drive the work index and static paths. A single featured entry stays static. Multiple entries opt into the interactive showcase. See the [rules](../src/lib/content/schema.ts).

[Locale selection](../src/i18n/preference.ts) runs before an unprefixed page opens. The [proxy](../src/proxy.ts) handles explicit locales and redirects, marks negotiated responses private and applies document security headers. The distribution uses the reserved hostname `portfolio-alias.example.org` to exercise the provider-alias redirect without tying development to a provider project. The apex, www redirect and localized canonical URLs match the live site.

## Build and safety

Use `pnpm build`, then `pnpm start`. The build hashes the final inline scripts and approved styles. The matching CSP manifest must accompany the HTML. Serving the output as a directory of static files would lose request handling, preference reset and security headers. Local builds omit production discovery metadata by default. Do not copy production environment settings to a preview.

The [policy data](../src/content/policies.ts) describes this particular website. The [content digest](../src/content/notice-release.json) binds its translations to the published version. The build rejects edits under a stale digest. These texts and settings do not automatically apply to another operator.

Run the checks in the [README](../README.md). After the initial install, `pnpm test:catalog` creates a disposable build with multiple projects. Add one of `single`, `preview` or `legal` for other scenarios. Never run two suites on port 3100 at once. The runner compares traced syntax modules against the [CycloneDX inventory](../compliance/sbom.cdx.json) using [the trace checker](../scripts/shiki-audit.mjs). The inventory covers the dependency graph, font files and selected highlighting assets. It is not a list of files delivered to a browser. To regenerate it from a frozen install use `pnpm list --depth Infinity --json | node scripts/sbom.mjs` in a UTF-8 shell and review any differences. Retain the [third-party notices](../THIRD_PARTY_NOTICES.md) and [font license](../src/app/fonts/OFL.txt).
