import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Articles are written in Notion. `npm run fetch` (scripts/fetch-notion.mjs) turns each
// published row into src/content/blog/<slug>/index.md, with its images beside it.
// That folder is generated and not committed.
const blog = defineCollection({
    loader: glob({ pattern: '**/index.md', base: './src/content/blog' }),
    schema: ({ image }) =>
        z.object({
            title: z.string(),
            slug: z.string(),
            date: z.coerce.date(),
            updated: z.coerce.date().optional(),
            summary: z.string().default(''),
            tags: z.array(z.string()).default([]),
            cover: image().optional(),
            notionId: z.string().optional(),
        }),
});

export const collections = { blog };
