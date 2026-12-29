<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png">
    <img src="docs/assets/banner-light.png" alt="Portfolio 2026 — Viktor Belevtsev" width="100%">
  </picture>
</h1>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/stack-dark.svg">
  <img src="docs/assets/stack-light.svg" alt="Next.js 16 · React 19 · TypeScript · Tailwind CSS · Vercel">
</picture>

**English** · [Русский](README.ru.md) · [Live site](https://belevtsev.com/) · [Case study](https://belevtsev.com/work/portfolio-2026)

A bilingual developer portfolio built with Next.js, TypeScript and MDX. Designed around an asymmetric Bento Grid, with a focus on performance, accessibility and maintainable content architecture.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/mosaic-en-dark.webp">
  <img src="docs/assets/mosaic-en-light.webp" alt="English homepage on desktop and mobile, showing the Mosaic layout and compact navigation" width="100%">
</picture>

## Exploring the site

- **[Work](https://belevtsev.com/work)** opens a catalog of published projects. Case studies pair long-form articles with a gallery you can navigate by keyboard or swipe. Code examples use server-side highlighting and a copy button.
- **[About](https://belevtsev.com/about)** gives the portrait and biography more space. **[Contact](https://belevtsev.com/contact)** opens direct links to email, Telegram and GitHub.
- **Language and appearance** stay independent. Switch languages on the current page or choose light, dark or system colors. The design pairs the Intertwined VB mark with locally hosted IBM Plex Mono, including Cyrillic.

## Architecture

Next.js prerenders the two language versions of each published case study. The same catalog feeds the homepage, project list and sitemap. Adding a project changes which pages the build produces without introducing a second list of routes.

```mermaid
flowchart TD
  A["JSON · MDX · media"] -->|Validate| B["Published catalog"]
  B --> C["Static HTML · EN / RU"]
  C --> D["CSP hashes"]
  C --> E["Next.js proxy"]
  D --> E
  F["Language preferences"] --> E
```

| Layer | Tools |
| --- | --- |
| Rendering | Next.js 16 App Router, React 19, TypeScript 6 |
| Interface | Tailwind CSS 4, CSS custom properties, next-themes, Lucide |
| Language and content | next-intl, Zod, MDX, remark-gfm, Shiki, Sharp |
| Quality | ESLint, Prettier, Vitest, Playwright, axe-core |

### What runs in the browser

Server Components deliver the article and the first featured project in HTML. A single featured project stays in place. With two or more, the card crossfades every eight seconds. Visitors can pause it or switch projects with the arrow keys or a swipe.

Autoplay pauses on hover or keyboard focus, when the card leaves the viewport and when the tab is hidden. Reduced motion disables autoplay. Skip links and visible keyboard focus support navigation throughout the site.

### Two URLs, one project

[English](https://belevtsev.com/en/work/portfolio-2026) and [Russian](https://belevtsev.com/ru/work/portfolio-2026) share the same slug. An explicit `/en` or `/ru` takes precedence. For unprefixed visits, the proxy checks the saved choice, then weighted `Accept-Language` preferences, then falls back to English. English canonical URLs omit the prefix and serve as `x-default`.

### Portrait delivery

The small homepage portrait uses responsive lossless WebP to keep fine detail. The larger About image uses AVIF with a WebP fallback. Both layouts reserve space before the file arrives.

At 686 × 686 pixels, the About portrait weighs **68,541 bytes in AVIF and 403,480 bytes in lossless WebP**. That 83% saving applies to one image. The [case study](https://belevtsev.com/work/portfolio-2026) reports separate Lighthouse lab runs. Real load times vary by device and connection.

<details>
<summary><strong>Security, privacy and deployment</strong></summary>

The site runs on Vercel. Use `pnpm build` to validate content, prerender pages and compute SHA-256 hashes from the final HTML. The Node.js proxy applies the matching Content Security Policy (CSP) to each document. This keeps inline initialization compatible with static rendering. Deploy the HTML and policy manifest together. A bare `next build` skips the hash step.

Only the approved production origin emits canonical and alternate URLs. Indexing also requires the published policy pair. Preview builds stay non-indexable.

The language choice uses a first-party cookie. The theme lives in `localStorage` and `vb-assembled` in `sessionStorage` records the introduction for the tab. [Cookies](https://belevtsev.com/cookies) includes a reset action. [Privacy](https://belevtsev.com/privacy) describes hosting and correspondence. The application has no analytics scripts or contact form.

</details>

## Running locally

Use **Node.js 26.15.1**, **pnpm 11.29.1** and Git. From the repository root, run the following and open [localhost:3000](http://localhost:3000).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

<details>
<summary><strong>Windows setup and environment</strong></summary>

If the pinned pnpm version is missing, run this in PowerShell before the commands above. The PATH change lasts for this session.

```powershell
npm.cmd install --prefix .tools --ignore-scripts --no-fund --save-exact pnpm@11.29.1
$env:PATH = "$PWD\.tools\node_modules\.bin;$env:PATH"
pnpm --version
```

Local development needs no secrets or environment file. To override the default origin, set `NEXT_PUBLIC_SITE_URL` in `.env.local` using [.env.example](.env.example) as a template. Never put secrets in public variables. Vercel supplies `VERCEL_ENV`. Production uses `NEXT_PUBLIC_SITE_URL=https://belevtsev.com`.

</details>

<details>
<summary><strong>Repository map and project authoring</strong></summary>

| Path | Contents |
| --- | --- |
| `src/app/` and `src/proxy.ts` | Localized routes, metadata and request handling |
| `src/components/` and `src/styles/` | Shared controls, layouts and design tokens |
| `src/i18n/` and `src/messages/` | Routing, preferences and interface translations |
| `src/content/` and `src/lib/content/` | Profile, projects, validation and generation |
| `public/images/` and `src/app/fonts/` | Responsive portraits, social cards and fonts |
| `tests/` | Unit tests, browser tests and isolated fixtures |

1. Run `pnpm project:list` or create a draft with `pnpm project:new`. The draft wizard runs in Russian.
2. In `src/content/projects/<slug>/`, edit shared `project.json`, localized `en.json` and `ru.json`, and both MDX articles. Keep project images in `media/`. Use trusted local content, start sections at `##` and put gallery images in the metadata.
3. Run `pnpm project:validate`. Check both languages, unique IDs and slugs, links and image dimensions. Replace the example slug in `pnpm project:preview portfolio-2026` for an isolated build on port 3213. It uses the local pnpm store.
4. To publish, set `status` to `published` and validate again. `featured` controls homepage eligibility. Projects sort by `order`, then slug. Restart the dev server after edits. `pnpm content:check` regenerates the catalog automatically on development startup, type checks and builds.

</details>

<details>
<summary><strong>Testing and quality checks</strong></summary>

Run these in order after installing dependencies. `pnpm verify` runs linting, formatting checks, type checking and unit tests.

```sh
pnpm check:repo
pnpm audit
pnpm verify
pnpm build
pnpm exec playwright install chromium --only-shell
pnpm test:e2e
pnpm test:catalog
```

The first browser run starts the built site on `127.0.0.1:3100`. The catalog suite builds a separate copy with fixtures for multiple projects, drafts and technical articles. The [GitHub Actions workflow](.github/workflows/foundation.yml) also scans the checkout for secrets.

For a development smoke test, run `pnpm test:e2e` with `TEST_DEV=1` (port 3101). Unset it for production builds. To use an installed copy of Microsoft Edge, set `PLAYWRIGHT_CHANNEL=msedge`. If you override `PLAYWRIGHT_BROWSERS_PATH`, use the same path for installation and testing.

</details>

## Credits and contact

[Third-party notices](THIRD_PARTY_NOTICES.md) are also available [on the website](https://belevtsev.com/third-party-notices.txt). IBM Plex Mono ships under the [SIL Open Font License](src/app/fonts/OFL.txt). These licenses apply to their respective components.

**Viktor Belevtsev** · [Email](mailto:viktor.belevtsev@pm.me) · [Telegram](https://t.me/viktorbelevtsev) · [GitHub](https://github.com/viktor-belevtsev)
