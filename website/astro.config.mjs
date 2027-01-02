// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// The checker page imports the checker from ../tools/checker; its one dependency (ajv) comes from the website's
// own node_modules, so the site builds with a single `npm ci` here.
const ajv = fileURLToPath(new URL('./node_modules/ajv', import.meta.url));

export default defineConfig({
  site: process.env.SITE_URL || 'https://docs.mors-rp.org',
  redirects: {
    '/spec/agents/0.2/memory/': '/spec/agents/0.2/#18-memory',
    '/spec/agents/0.2/expressions/': '/spec/agents/0.2/#19-mors-memory-expressions-mors-me',
    '/spec/agents/0.2/panels/': '/spec/agents/0.2/#20-panels',
    '/spec/agents/0.2/privacy/': '/spec/agents/0.2/#21-privacy',
    '/spec/agents/0.2/updates/': '/spec/agents/0.2/#22-updating-an-installed-agent',
  },
  vite: {
    resolve: { alias: { ajv } },
    optimizeDeps: { include: ['ajv/dist/2020.js'] },
    server: { fs: { allow: ['..'] } },
  },
  integrations: [
    starlight({
      title: 'MORS',
      description:
        'Measurable Open Roleplay Standard: lorebooks and presets that work the same in every roleplay app.',
      logo: {
        light: './src/assets/mors-wordmark-light.svg',
        dark: './src/assets/mors-wordmark-dark.svg',
        alt: 'MORS',
        replacesTitle: true,
      },
      favicon: '/favicon.svg',
      // A preview build (MORS_PREVIEW=1) is public but asks search engines not to index it.
      head: process.env.MORS_PREVIEW === '1' ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } }] : [],
      social: [{ icon: 'github', label: 'MORS on GitHub', href: 'https://github.com/MORS-RP/mors' }],
      expressiveCode: { defaultProps: { wrap: true } },
      customCss: [
        '@fontsource/nunito/400.css',
        '@fontsource/nunito/700.css',
        '@fontsource/baloo-2/800.css',
        './src/styles/mors.css',
      ],
      sidebar: [
        { label: 'Start here', items: [{ slug: 'guides/start-here' }, { slug: 'guides/what-is-mors' }, { slug: 'guides/help-shape-mors' }, { label: 'Check a file', link: '/check/' }, { label: 'Agent Studio', link: '/studio/' }, { label: 'View a trace', link: '/trace/' }] },
        {
          label: 'Guides for creators',
          items: [{ slug: 'guides/lorebooks' }, { slug: 'guides/preset-options' }, { slug: 'guides/chat-state' }, { slug: 'guides/logic' }, { slug: 'guides/memory-expressions' }, { slug: 'guides/traces' }],
        },
        {
          label: 'For agents',
          items: [
            { label: 'Work with an AI agent', slug: 'agents' },
            { label: 'Instructions for creators', slug: 'agents/creator' },
            { label: 'Instructions for app developers', slug: 'agents/engine' },
          ],
        },
        { label: 'Reference', items: [{ slug: 'reference/glossary' }, { slug: 'reference/memory-expressions' }, { slug: 'reference/memory-migration' }, { slug: 'reference/checker-findings' }] },
        {
          label: 'Specifications',
          // one group per module, its versions inside
          items: [
            {
              label: 'Lore',
              items: [
                { label: '0.1', slug: 'spec/lore/0.1' },
                { label: '0.2', slug: 'spec/lore/0.2', badge: { text: 'draft', variant: 'note' } },
              ],
            },
            { label: 'Preset', items: [{ label: '0.1', slug: 'spec/preset/0.1' }] },
            { label: 'Logic', items: [{ label: '0.1', slug: 'spec/logic/0.1' }] },
            { label: 'State', items: [{ label: '0.1', slug: 'spec/state/0.1', badge: { text: 'draft', variant: 'note' } }] },
            { label: 'Chat', items: [{ label: '0.1', slug: 'spec/chat/0.1', badge: { text: 'draft', variant: 'note' } }] },
            {
              label: 'Agents',
              items: [
                { label: '0.1', slug: 'spec/agents/0.1', badge: { text: 'first draft', variant: 'note' } },
                { label: '0.2', slug: 'spec/agents/0.2', badge: { text: 'draft', variant: 'note' } },
              ],
            },
            {
              label: 'Trace',
              items: [
                { label: '0.2', slug: 'spec/trace/0.2', badge: { text: 'superseded', variant: 'caution' } },
                { label: '0.3', slug: 'spec/trace/0.3' },
              ],
            },
          ],
        },
      ],
    }),
  ],
});
