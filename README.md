# thisisishara.github.io

Personal site built with [Astro](https://astro.build) and deployed to GitHub Pages. Blog articles are written in Notion and pulled in when the site is built.

## Writing an article

1. Add a row to the **Blog Articles** database in Notion and write the article in the page.
2. Fill in `Slug` (optional), `Date`, `Summary` and `Tags`, and tick `Published`.
3. Rebuild the site: GitHub → **Actions** → **Deploy site** → **Run workflow**.
   From a terminal: `gh workflow run deploy.yml`

Any push to `main` also rebuilds and picks up the latest articles. Editing or unpublishing an article works the same way: change it in Notion, then rebuild.

## Local development

```bash
npm install
npm run fetch   # pull articles from Notion into src/content/blog (needs .env)
npm run dev     # http://localhost:4321
npm run build   # fetch + build into dist/, including the search index
```

`.env` (not committed) holds:

```
NOTION_TOKEN=...
NOTION_DATABASE_ID=...
```

Without it, `npm run fetch` is skipped and the site builds with whatever articles were fetched before. In GitHub Actions the same values come from repository secrets, and the build fails if they are missing.

Search only works after a build (`npm run build`, then `npm run dev` or `npm run preview`).

## Layout

- `src/pages/index.astro`: landing page
- `src/pages/blog/`: article list, article pages, tag pages
- `src/pages/rss.xml.js`: RSS feed
- `src/layouts/`, `src/styles/`, `src/scripts/stars.js`: shared layout, styles, star background
- `scripts/fetch-notion.mjs`: Notion → Markdown + images
- `public/`: files served as-is (images, résumé, favicons, robots.txt)
- `.github/workflows/deploy.yml`: build and deploy, on push to `main` or run by hand
