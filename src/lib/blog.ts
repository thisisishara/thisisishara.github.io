import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

/** All articles, newest first. */
export async function getPosts(): Promise<Post[]> {
    const posts = await getCollection('blog');
    return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Every tag with its articles, sorted by name. */
export function groupByTag(posts: Post[]): { tag: string; slug: string; posts: Post[] }[] {
    const map = new Map<string, Post[]>();
    for (const post of posts) {
        for (const tag of post.data.tags) {
            map.set(tag, [...(map.get(tag) ?? []), post]);
        }
    }
    return [...map.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([tag, tagged]) => ({ tag, slug: tagSlug(tag), posts: tagged }));
}

export function tagSlug(tag: string): string {
    return tag
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function formatDate(date: Date): string {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function readingTime(body = ''): string {
    const words = body.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.round(words / 220))} min read`;
}
