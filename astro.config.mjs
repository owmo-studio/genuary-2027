import {defineConfig} from 'astro/config';

// GitHub Pages serves a project site under the repository's name.
export default defineConfig({
    site: 'https://owmo-studio.github.io',
    base: '/genuary-2027',
    trailingSlash: 'always',
    compressHTML: true,
    markdown: {shikiConfig: {theme: 'github-light'}},
});
