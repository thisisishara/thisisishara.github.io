// Fetches published articles from the Notion "Blog Articles" database and writes them as
// Markdown into src/content/blog/<slug>/index.md, with their images downloaded beside them.
//
//   npm run fetch      (reads NOTION_TOKEN and NOTION_DATABASE_ID from .env if present)
//
// Behaviour:
// - No credentials, running locally  -> skip, keep whatever was fetched before, exit 0.
// - No credentials, running in CI     -> fail, so we never deploy a site with the blog missing.
// - Any Notion or download error      -> fail; the previous output is left untouched.
// - Two articles with the same slug   -> fail, naming both.

import { mkdir, rm, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, collectAllDataSourceRows, isFullPage } from '@notionhq/client';
import { NotionToMarkdown } from 'notion-to-md';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'src/content/blog');
const STAGING_DIR = path.join(ROOT, 'src/content/.blog-staging');

const { NOTION_TOKEN, NOTION_DATABASE_ID, CI } = process.env;

// Notion code-block language names that Shiki doesn't know by the same name.
const LANGUAGE_MAP = {
    'plain text': 'text',
    'visual basic': 'vb',
    'java/c/c++/c#': 'java',
    markup: 'html',
    webassembly: 'wasm',
    flow: 'js',
};

// Block types that can't be represented in a static article. They're dropped with a warning.
const UNSUPPORTED_BLOCKS = new Set(['child_database', 'child_page', 'unsupported', 'link_to_page', 'breadcrumb', 'table_of_contents']);

const log = (msg) => console.log(`[notion] ${msg}`);
const warn = (msg) => console.warn(`[notion] warning: ${msg}`);

async function main() {
    if (!NOTION_TOKEN || !NOTION_DATABASE_ID) {
        if (CI) {
            throw new Error('NOTION_TOKEN and NOTION_DATABASE_ID must be set as repository secrets.');
        }
        log('NOTION_TOKEN / NOTION_DATABASE_ID not set: skipping fetch, keeping existing articles.');
        return;
    }

    const notion = new Client({ auth: NOTION_TOKEN });

    const database = await notion.databases.retrieve({ database_id: NOTION_DATABASE_ID });
    const dataSourceId = database.data_sources?.[0]?.id;
    if (!dataSourceId) {
        throw new Error('The database has no data source. Is the integration connected to it?');
    }
    if (database.data_sources.length > 1) {
        warn(`database has ${database.data_sources.length} data sources, using the first one.`);
    }

    const rows = await collectAllDataSourceRows(notion, {
        data_source_id: dataSourceId,
        filter: { property: 'Published', checkbox: { equals: true } },
    });
    const pages = rows.filter(isFullPage);
    log(`${pages.length} published article(s) found.`);

    // Work out slugs first so duplicates fail before anything is downloaded.
    const articles = [];
    const bySlug = new Map();
    for (const page of pages) {
        const props = page.properties;
        const title = plainText(props.Title);
        if (!title) {
            warn(`skipping a published page with no title (${page.url}).`);
            continue;
        }
        const slug = slugify(plainText(props.Slug) || title);
        if (!slug) {
            throw new Error(`"${title}" has no usable slug. Set the Slug column.`);
        }
        if (bySlug.has(slug)) {
            throw new Error(`"${bySlug.get(slug)}" and "${title}" both use the slug "${slug}". Give one of them a different Slug.`);
        }
        bySlug.set(slug, title);
        articles.push({ page, title, slug });
    }

    await rm(STAGING_DIR, { recursive: true, force: true });
    await mkdir(STAGING_DIR, { recursive: true });

    for (const article of articles) {
        await writeArticle(notion, article);
    }

    // Swap the fresh output in only once everything succeeded.
    await rm(OUT_DIR, { recursive: true, force: true });
    await rename(STAGING_DIR, OUT_DIR);
    await writeFile(path.join(OUT_DIR, '.gitkeep'), '');
    log(`wrote ${articles.length} article(s) to ${path.relative(ROOT, OUT_DIR)}/`);
}

async function writeArticle(notion, { page, title, slug }) {
    const dir = path.join(STAGING_DIR, slug);
    await mkdir(dir, { recursive: true });

    const props = page.properties;
    let imageCount = 0;

    const n2m = new NotionToMarkdown({ notionClient: notion, config: { parseChildPages: false } });

    // Images uploaded to Notion have links that expire after about an hour, so download them
    // next to the article. External image links are kept as they are.
    n2m.setCustomTransformer('image', async (block) => {
        const image = block.image;
        const caption = richText(image.caption);
        const alt = escapeAlt(caption || title);
        const captionHtml = caption ? `\n\n<p class="caption">${escapeHtml(caption)}</p>` : '';
        if (image.type === 'external') {
            return `![${alt}](${image.external.url})${captionHtml}`;
        }
        imageCount += 1;
        const file = await download(image.file.url, dir, `images/image-${imageCount}`);
        return `![${alt}](./${file})${captionHtml}`;
    });

    // Callouts become an <aside class="callout"> with Markdown inside, instead of a plain quote.
    // Blank lines around the Markdown let it be parsed as Markdown, not raw HTML.
    n2m.setCustomTransformer('callout', async (block) => {
        const callout = block.callout;
        const text = await n2m.blockToMarkdown({
            object: 'block',
            id: block.id,
            type: 'paragraph',
            has_children: false,
            paragraph: { rich_text: callout.rich_text, color: 'default' },
        });
        let children = '';
        if (block.has_children) {
            children = n2m.toMarkdownString(await n2m.pageToMarkdown(block.id)).parent ?? '';
        }
        const icon = callout.icon?.type === 'emoji' ? callout.icon.emoji : '';
        const body = [text, children].map((part) => part.trim()).filter(Boolean).join('\n\n');
        return [
            '<aside class="callout">',
            icon ? `<span class="callout-icon" aria-hidden="true">${icon}</span>` : '',
            '<div class="callout-body">',
            '',
            body,
            '',
            '</div>',
            '</aside>',
        ]
            .filter((line, i) => line !== '' || i > 2)
            .join('\n');
    });

    const blocks = await n2m.pageToMarkdown(page.id);
    for (const type of collectTypes(blocks)) {
        if (UNSUPPORTED_BLOCKS.has(type)) warn(`"${title}" contains a ${type} block, which is left out.`);
    }

    let body = n2m.toMarkdownString(blocks).parent ?? '';
    body = body.replace(/^```([^\n`]+)$/gm, (_, lang) => {
        const key = lang.trim().toLowerCase();
        return '```' + (LANGUAGE_MAP[key] ?? key.replace(/\s+/g, '-'));
    });

    let cover;
    if (page.cover) {
        const url = page.cover.type === 'external' ? page.cover.external.url : page.cover.file.url;
        try {
            cover = `./${await download(url, dir, 'cover')}`;
        } catch (error) {
            warn(`"${title}": could not download the cover image (${error.message}), skipping it.`);
        }
    }

    const frontmatter = {
        title,
        slug,
        date: props.Date?.date?.start ?? page.created_time,
        updated: page.last_edited_time,
        summary: plainText(props.Summary),
        tags: (props.Tags?.multi_select ?? []).map((tag) => tag.name),
        ...(cover && { cover }),
        notionId: page.id,
    };

    const yaml = Object.entries(frontmatter)
        .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
        .join('\n');

    await writeFile(path.join(dir, 'index.md'), `---\n${yaml}\n---\n\n${body.trim()}\n`);
    log(`  ${slug}${imageCount ? ` (${imageCount} image${imageCount > 1 ? 's' : ''})` : ''}`);
}

async function download(url, dir, baseName) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${new URL(url).pathname}`);
    const ext = extensionFor(res.headers.get('content-type'), url);
    const file = `${baseName}${ext}`;
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), Buffer.from(await res.arrayBuffer()));
    return file;
}

function extensionFor(contentType, url) {
    const byType = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/gif': '.gif',
        'image/webp': '.webp',
        'image/avif': '.avif',
        'image/svg+xml': '.svg',
    }[contentType?.split(';')[0].trim()];
    if (byType) return byType;
    const fromPath = path.extname(new URL(url).pathname).toLowerCase();
    return /^\.(jpe?g|png|gif|webp|avif|svg)$/.test(fromPath) ? fromPath : '.png';
}

function collectTypes(blocks, types = new Set()) {
    for (const block of blocks) {
        types.add(block.type);
        if (block.children?.length) collectTypes(block.children, types);
    }
    return types;
}

function plainText(prop) {
    if (!prop) return '';
    if (prop.type === 'title') return richText(prop.title);
    if (prop.type === 'rich_text') return richText(prop.rich_text);
    return '';
}

function richText(items = []) {
    return items.map((item) => item.plain_text).join('').trim();
}

function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAlt(text) {
    return text.replace(/[\[\]\n]/g, ' ').trim();
}

function slugify(text) {
    return text
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

main().catch(async (error) => {
    console.error(`[notion] fetch failed: ${error.message}`);
    if (error.code === 'object_not_found') {
        console.error('[notion] Open the database in Notion, then ••• → Connections, and add your integration.');
    } else if (error.code === 'unauthorized') {
        console.error('[notion] NOTION_TOKEN was rejected. Copy the integration secret again.');
    }
    if (existsSync(STAGING_DIR)) await rm(STAGING_DIR, { recursive: true, force: true });
    process.exit(1);
});
