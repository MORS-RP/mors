// SPDX-License-Identifier: Apache-2.0
// Copies the guides (../docs) and the specifications (../spec) into src/content/docs before a build.
// The repository files stay the single source of truth; the copies are generated and git-ignored.
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MESSAGES } from '../../tools/checker/src/messages.js';

const site = dirname(dirname(fileURLToPath(import.meta.url)));
const repo = dirname(site);
const out = join(site, 'src', 'content', 'docs');
const GITHUB = 'https://github.com/MORS-RP/mors/blob/main/';

// Pages generated here; everything else under src/content/docs (e.g. index.mdx) is authored in the website.
const GENERATED = ['guides', 'reference', 'spec', 'agents'];
for (const dir of GENERATED) rmSync(join(out, dir), { recursive: true, force: true });
const pub = join(site, 'public');
rmSync(join(pub, 'skills'), { recursive: true, force: true });

/** Route of a repository file on the site, or null when it is not a page. */
function routeOf(repoPath) {
  const p = repoPath.split('\\').join('/');
  let m = p.match(/^spec\/([a-z]+)\/([0-9.]+)\/spec\.md$/);
  if (m) return `/spec/${m[1]}/${m[2]}/`;
  m = p.match(/^docs\/(.+)\.md$/);
  if (m) return `/${m[1].replace(/(^|\/)index$/, '')}/`.replace(/\/\/$/, '/');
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
/** Join hard-wrapped lines into paragraphs (code fences, headings, list items and tables stay as they are). */
function unwrap(md) {
  const out = [];
  let fence = false;
  for (const line of md.split('\n')) {
    if (/^\s*```/.test(line)) { fence = !fence; out.push(line); continue; }
    const prev = out.length ? out[out.length - 1] : '';
    const starts = /^\s*([-*>|#]|\d+\.|```)/.test(line);
    const prevOk = prev.trim() && !/^\s*(#|```|\|)/.test(prev);
    if (!fence && line.trim() && !starts && prevOk) out[out.length - 1] = `${prev} ${line.trim()}`;
    else out.push(line);
  }
  return out.join('\n');
}

/** A skill's instructions without the YAML frontmatter, as paragraphs for a copy box. */
const skillBody = (repoPath) => unwrap(readFileSync(join(repo, repoPath), 'utf8').replace(/^---\n[\s\S]*?\n---\n+/, '').trim());

let guides = 0;
for (const file of walk(join(repo, 'docs')).filter((f) => f.endsWith('.md'))) {
  const repoPath = relative(repo, file).split('\\').join('/');
  let text = readFileSync(file, 'utf8');
  // <!-- mors:include skills/x/SKILL.md --> shows a skill's instructions in a box with a copy button
  text = text.replace(/<!-- mors:include (\S+) -->/g, (_, path) => `\`\`\`\`text title="Instructions for your agent"\n${skillBody(path)}\n\`\`\`\``);
  write(repoPath.replace(/^docs\//, ''), rewriteLinks(text, repoPath));
  guides++;
}

// Skills as files agents can download: /skills/<name>/SKILL.md
const skills = readdirSync(join(repo, 'skills')).filter((d) => statSync(join(repo, 'skills', d, 'SKILL.md'), { throwIfNoEntry: false }));
for (const name of skills) {
  mkdirSync(join(pub, 'skills', name), { recursive: true });
  writeFileSync(join(pub, 'skills', name, 'SKILL.md'), readFileSync(join(repo, 'skills', name, 'SKILL.md')));
}

// Specifications: spec/<module>/<version>/spec.md, title from the first heading.
const NOTE = {
  lore: 'New to MORS? Read [A lorebook that travels](/guides/lorebooks/) first; this page is for engine developers.',
  preset: 'New to MORS? Read [Declare your choices](/guides/preset-options/) first; this page is for engine developers.',
  logic: 'MORS Logic is the small template language inside presets: `{{#if}}`, values, simple functions. New to MORS? Read [Conditions and values](/guides/logic/) first; this page is for engine developers.',
  trace: 'Traces explain how a turn was built: which lore, blocks and state reached the prompt the app assembled, and why. This page is for engine developers.',
  state: 'MORS State is how presets and lorebooks remember the story: values that follow swipes and branches, and move with a chat between apps. This is a draft for review (second pass). New to MORS? Read [Presets that remember](/guides/chat-state/) first; this page is for engine developers.',
  chat: 'MORS Chat is a portable file for a roleplay chat: swipes, state and lore records travel with it between apps; each branch is a file of its own, and a bundle carries them all. This is a draft for review (second pass). The [checker](/check/) converts SillyTavern chat files to it and back; this page is for app developers.',
  // a version's own note, where it needs one
  'lore/0.2': 'MORS Lore 0.2 is a first draft: Lore 0.1 with conditions and effects on chat state (MORS State) and per-chat lore settings. New to MORS? Read [A lorebook that travels](/guides/lorebooks/) first; this page is for engine developers.',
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
      `:::note[For creators]\n${NOTE[`${module}/${version}`] ?? NOTE[module] ?? 'This page is for engine developers.'}\n:::`,
      '',
    ].join('\n');
    write(posix.join('spec', module, `${version}.md`), front + rewriteLinks(text, repoPath));
    specs++;
  }
}
// llms.txt (an index for AI agents) and llms-full.txt (the guides and the specifications in one file)
{
  const SITE = (process.env.SITE_URL || 'https://docs.mors-rp.org').replace(/\/$/, '');
  const specFiles = readdirSync(join(repo, 'spec')).flatMap((m) => readdirSync(join(repo, 'spec', m)).map((v) => ({ m, v })));
  const guideFiles = walk(join(repo, 'docs')).filter((f) => f.endsWith('.md')).map((f) => relative(repo, f).split('\\').join('/'));
  const ORDER = ['docs/guides/start-here.md', 'docs/guides/what-is-mors.md', 'docs/guides/lorebooks.md', 'docs/guides/preset-options.md', 'docs/guides/chat-state.md', 'docs/guides/logic.md', 'docs/guides/traces.md'];
  const rank = (p) => (ORDER.includes(p) ? ORDER.indexOf(p) : p.startsWith('docs/reference/') ? 10 : 20);
  guideFiles.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const titleOf = (text) => (text.match(/^title:\s*(.+)$/m)?.[1] ?? text.match(/^# (.+)$/m)?.[1] ?? '').replace(/^"|"$/g, '');
  const descOf = (text) => (text.match(/^description:\s*(.+)$/m)?.[1] ?? '').replace(/^"|"$/g, '');
  const lines = [
    '# MORS',
    '',
    '> Measurable Open Roleplay Standard: open, testable formats for AI roleplay lorebooks, presets and traces,',
    '> with conformance tests, a checker and converters. Files are data, never code.',
    '',
    '## Specifications',
    ...specFiles.map(({ m, v }) => {
      const text = readFileSync(join(repo, 'spec', m, v, 'spec.md'), 'utf8');
      return `- [${titleOf(text)}](${SITE}/spec/${m}/${v}/): the ${m} ${v} specification`;
    }),
    '',
    '## Guides',
    ...guideFiles.map((p) => {
      const text = readFileSync(join(repo, p), 'utf8');
      return `- [${titleOf(text)}](${SITE}${routeOf(p)}): ${descOf(text)}`;
    }),
    '',
    '## Skills for agents',
    ...skills.map((n) => `- [${n}](${SITE}/skills/${n}/SKILL.md)`),
    '',
    '## Tools',
    `- [Checker in the browser](${SITE}/check/): check and convert files; nothing is uploaded`,
    `- [Trace viewer in the browser](${SITE}/trace/): read a MORS trace turn by turn and compare two traces; nothing is uploaded`,
    '- npm package @mors-rp/tools: mors-check, mors-convert, mors-choices (Node.js 20+)',
    '',
    '## Optional',
    `- [Everything in one file](${SITE}/llms-full.txt): all guides and specifications`,
    '',
  ];
  writeFileSync(join(pub, 'llms.txt'), lines.join('\n'));
  const full = [
    '# MORS: guides and specifications in one file',
    '',
    ...guideFiles.map((p) => `\n\n<!-- ${SITE}${routeOf(p)} -->\n\n${readFileSync(join(repo, p), 'utf8').replace(/^---\n[\s\S]*?\n---\n+/, '').replace(/<!-- mors:include (\S+) -->/g, (_, path) => `(The instructions are in ${path}.)`)}`),
    ...specFiles.map(({ m, v }) => `\n\n<!-- ${SITE}/spec/${m}/${v}/ -->\n\n${readFileSync(join(repo, 'spec', m, v, 'spec.md'), 'utf8')}`),
  ];
  writeFileSync(join(pub, 'llms-full.txt'), full.join('\n'));
}

// Checker findings: one section per finding, generated from the checker's own messages.
const LEVEL = { error: 'Must fix', warning: 'Worth a look', note: 'Good to know' };
const findings = Object.entries(MESSAGES);
const page = [
  '---',
  'title: Checker findings',
  'description: Everything the MORS checker can report, what it means, and how to fix it.',
  'editUrl: false',
  '---',
  '',
  'Every finding the [checker](/check/) can report, in the words it uses. Findings come in three kinds:',
  '',
  '- **Must fix** (error): apps skip the part that has it, or refuse the file.',
  '- **Worth a look** (warning): the file works, but may behave differently from what you meant, or differently in some apps.',
  '- **Good to know** (note): nothing is wrong; the note explains something that apps handle differently.',
  '',
  ...['error', 'warning', 'note'].flatMap((level) => [
    `## ${LEVEL[level]}`,
    '',
    ...findings.filter(([, m]) => m.level === level).flatMap(([code, m]) => [
      `### ${m.title}`,
      '',
      m.explain,
      '',
      ...(m.fix ? [`**How to fix:** ${m.fix}`, ''] : []),
      `<small>Code: \`${code}\`</small>`,
      '',
    ]),
  ]),
].join('\n');
write('reference/checker-findings.md', page);

// robots.txt: a preview (MORS_PREVIEW=1) asks search engines to stay away
writeFileSync(join(pub, 'robots.txt'), process.env.MORS_PREVIEW === '1'
  ? 'User-agent: *\nDisallow: /\n'
  : `User-agent: *\nAllow: /\n\nSitemap: ${(process.env.SITE_URL || 'https://docs.mors-rp.org').replace(/\/$/, '')}/sitemap-index.xml\n`);

console.log(`synced ${guides} guide page(s), ${specs} specification(s) and ${findings.length} checker findings`);
