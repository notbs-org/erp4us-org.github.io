<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://notbs.org/brand/horizontal-dark.svg">
  <img src="https://notbs.org/brand/horizontal-light.svg" alt="Not Another Business System" width="420">
</picture>

# Not Another Business System website

Static project website and [English and German guides](https://notbs.org/docs/).

German is served at `/` and English at `/en/`. Legacy `/de/` pages use static redirects. Keep those aliases out of the sitemap.

## Develop

Use the Node version in `.nvmrc`, npm and Python 3.

```sh
npm ci
npm run dev
```

## Build and verify

```sh
npm run verify
GITHUB_SNAPSHOT=tests/fixtures/github.json npm run build && npm run links
```

`verify` runs Prettier, the catalog lint, the unit tests and `astro check`. Format changes with `npx prettier --write <files>`.

## Content

Edit both [guide collections](src/content/docs/) together. Keep `translationKey` and `slug` aligned. English (`src/i18n/en.json`) is the source catalog; every other catalog in `src/i18n/` must have the same keys. Register new locales in `src/site.ts`. The roadmap page summarizes [ROADMAP.md](https://github.com/notbs-org/core/blob/main/ROADMAP.md) in the application repository.

## API reference

`/docs/api/` is rendered from the OpenAPI contracts in [core](https://github.com/notbs-org/core/tree/main/contracts/openapi) (files with `preview` in the name are left out). Main builds fetch them first; pull requests use the copy in `src/api/contracts.json`. Refresh that copy with `npm run api:refresh` (`CORE_REF=<commit>` pins a revision). A contract without a page in `src/api.ts` fails the build.

## Videos and screenshots

Both come from a running installation with demo data, by script, so they can be taken again when the Workspace changes. Only made-up companies appear. Start one with [`nabsctl`](https://notbs.org/docs/install/) (`init --disposable`, `up --profile all`, `demo-data --users FILE`), then:

```sh
export PLAYWRIGHT_PATH=… CHROME_PATH=…   # a Playwright installation and its Chromium; ffmpeg on the PATH, the Inter font installed
export WORKSPACE_URL=https://nabs.localhost WORKSPACE_USER=… WORKSPACE_PASSWORD_FILE=…   # an administrator
node scripts/videos/shots.mjs                    # src/assets/screens/, German and English
node scripts/videos/record.mjs --out /tmp/videos # one scene: --scene bom --lang de --format wide
```

[`scenes.mjs`](scripts/videos/scenes.mjs) holds one task per scene with its captions. `wide` (16:9) is for this site, `tall` (4:5) for social networks. Scenes create records: run `nabsctl reset` and `demo-data` before recording again, and record after the screenshots.

The setup and the update need an installation of their own, because one starts empty and the other waits for a newer release. [`install.mjs`](scripts/videos/install.mjs) records them; sign in once first, so that the first password is replaced:

```sh
node scripts/videos/install.mjs --out /tmp/videos --scene setup --lang de    # right after `nabsctl reset`
node scripts/videos/install.mjs --out /tmp/videos --scene update --lang de   # an older release, `nabsctl agent` running
```

Every video ends with the same card: help us improve, leave us a star. Its words are in `scenes.mjs`.

For the site, copy `wide/*.mp4` and `wide/*.webp` to `public/videos/` and `videos.json` to `src/`. The website stays free of external players and downloads, so the files are in this repository. Keep them small and replace only videos whose pages have visibly changed; a test refuses files over 2 MB. The social versions are not committed.

## Publishing a handbook release

Check the Platform tag's `images.lock` against the service and Workspace revisions. Append the tag to [the release list](src/docs.ts) in the same change. The undated guides are the first edition. Put new or changed pages under `{en,de}/YYYY.MM.DD.N/` with the same translation key for revisions. Unchanged pages carry forward. `/docs/` and `/de/docs/` show the newest published edition; a release after `docs/` pins it.

For Workspace help, follow the [goods receipt example](src/content/docs/en/goods-receipt.md). Keep the help ID and anchor stable in both languages. The heading and first plain paragraph after the anchor supply the citation and answer in `/docs/help/<release>/<locale>.json`. Only marked user sections enter this index. Check the link with the matching Workspace change.
