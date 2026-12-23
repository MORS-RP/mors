// SPDX-License-Identifier: Apache-2.0
// Copies the guides (../docs) and the specifications (../spec) into src/content/docs before a build.
// The repository files stay the single source of truth; the copies are generated and git-ignored.
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = dirname(dirname(fileURLToPath(import.meta.url)));
const repo = dirname(site);
const out = join(site, 'src', 'content', 'docs');
const GITHUB = 'https://github.com/MORS-RP/mors/blob/main/';

// Pages generated here; everything else under src/content/docs (e.g. index.mdx) is authored in the website.
const GENERATED = ['guides', 'reference', 'spec'];
for (const dir of GENERATED) rmSync(join(out, dir), { recursive: true, force: true });

/** Route of a repository file on the site, or null when it is not a page. */
function routeOf(repoPath) {
  const p = repoPath.split('\\').join('/');
  let m = p.match(/^spec\/([a-z]+)\/([0-9.]+)\/spec\.md$/);
  if (m) return `/spec/${m[1]}/${m[2]}/`;
  m = p.match(/^docs\/(.+)\.md$/);
  if (m) return `/${m[1]}/`;
  return null;
}

/** Rewrite relative Markdown links so they work on the site. */
function rewriteLinks(text, fromRepoPath) {
  return text.replace(/\]\(([^)\s]+)\)/g, (whole, link) => {
    if (/^(https?:|mailto:|#|\/)/.test(link)) return whole;
    const [path, hash] = link.split('#');
    const target = normalize(join(dirname(fromRepoPath), path)).split('\\').join('/');
    const route = routeOf(target);
    const url = route ?? GITHUB + target;
    return `](${url}${hash ? '#' + hash : ''})`;
  });
}

function write(rel, text) {
  const file = join(out, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

// Guides: docs/**/*.md keep their own frontmatter.
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
let guides = 0;
for (const file of walk(join(repo, 'docs')).filter((f) => f.endsWith('.md'))) {
  const repoPath = relative(repo, file).split('\\').join('/');
  write(repoPath.replace(/^docs\//, ''), rewriteLinks(readFileSync(file, 'utf8'), repoPath));
  guides++;
}

// Specifications: spec/<module>/<version>/spec.md, title from the first heading.
const NOTE = {
  lore: 'New to MORS? Read [A lorebook that works everywhere](/guides/lorebooks/) first; this page is for engine developers.',
  preset: 'New to MORS? Read [Declare your choices](/guides/preset-options/) first; this page is for engine developers.',
  trace: 'Traces explain why each lore entry did or did not reach the model. This page is for engine developers.',
};
let specs = 0;
for (const module of readdirSync(join(repo, 'spec'))) {
  for (const version of readdirSync(join(repo, 'spec', module))) {
    const repoPath = posix.join('spec', module, version, 'spec.md');
    let text = readFileSync(join(repo, repoPath), 'utf8');
    const h1 = text.match(/^# (.+)\n/);
    const title = h1 ? h1[1].trim() : `${module} ${version}`;
    if (h1) text = text.slice(h1[0].length);
    const front = [
      '---',
      `title: ${JSON.stringify(title)}`,
      `description: ${JSON.stringify(`The MORS ${module} ${version} specification.`)}`,
      `slug: spec/${module}/${version}`,
      'editUrl: false',
      '---',
      '',
      `:::note[For creators]\n${NOTE[module] ?? 'This page is for engine developers.'}\n:::`,
      '',
    ].join('\n');
    write(posix.join('spec', module, `${version}.md`), front + rewriteLinks(text, repoPath));
    specs++;
  }
}
console.log(`synced ${guides} guide page(s) and ${specs} specification(s)`);
