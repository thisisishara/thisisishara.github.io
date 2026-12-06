// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import pagefind from 'astro-pagefind';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';

/**
 * Turns ```mermaid code blocks into <pre class="mermaid">, which src/scripts/mermaid.js draws
 * in the browser. They're left out of the search index, since their source isn't prose.
 */
function rehypeMermaid() {
    /** @param {any} node */
    const walk = (node) => {
        if (!node.children) return;
        node.children.forEach((child, i) => {
            const code = child.tagName === 'pre' && child.children?.[0];
            const classes = code?.properties?.className;
            if (code?.tagName === 'code' && Array.isArray(classes) && classes.includes('language-mermaid')) {
                node.children[i] = {
                    type: 'element',
                    tagName: 'pre',
                    properties: { className: ['mermaid'], dataPagefindIgnore: '' },
                    children: code.children,
                };
            } else {
                walk(child);
            }
        });
    };
    return walk;
}

export default defineConfig({
    site: 'https://thisisishara.github.io',
    trailingSlash: 'ignore',
    build: {
        format: 'directory',
    },
    integrations: [sitemap(), pagefind()],
    vite: {
        plugins: [tailwindcss()],
    },
    markdown: {
        // The remark/rehype pipeline, for math (KaTeX) and Mermaid support.
        processor: unified({
            remarkPlugins: [remarkMath],
            rehypePlugins: [rehypeKatex, rehypeMermaid],
        }),
        syntaxHighlight: {
            type: 'shiki',
            excludeLangs: ['mermaid', 'math'],
        },
        shikiConfig: {
            themes: { light: 'github-light', dark: 'github-dark-dimmed' },
            defaultColor: false,
            wrap: false,
        },
    },
});
