// US-121 acceptance tests: docs/railway.md, the Railway deployment guide. The tests only read files: no server,
// no network, no Railway account. Each test is named after one criterion of the story.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../../..');
const read = (path) => readFileSync(join(root, path), 'utf8');

const SECTIONS = [
  'Overview',
  'Create the service',
  'Settings',
  'Variables',
  'Data and volume',
  'Deploy an update',
  'Troubleshooting',
].map((name) => `## ${name}`);

function railwayDoc() {
  assert.ok(existsSync(join(root, 'docs/railway.md')), 'docs/railway.md does not exist');
  return read('docs/railway.md');
}

// The `## ` headings of a Markdown document, with the `## ` prefix.
function level2Headings(md) {
  return md.split('\n').filter((line) => /^## /.test(line)).map((line) => line.trimEnd());
}

// The `## <name>` section body (up to the next `## ` heading).
function sectionOf(md, heading) {
  const lines = md.split('\n');
  const start = lines.findIndex((line) => line.trimEnd() === heading);
  assert.notEqual(start, -1, `${heading} section is missing`);
  const end = lines.findIndex((line, i) => i > start && /^## /.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end).join('\n');
}

// Variable names of the configuration table in docs/architecture.md, plus the ones of docs/operations.md if it exists.
function configurationVariables() {
  const lines = read('docs/architecture.md').split('\n');
  const start = lines.findIndex((line) => line.trimEnd() === '## Configuration');
  assert.notEqual(start, -1, 'docs/architecture.md has no Configuration section');
  const names = [];
  for (let i = start + 1; i < lines.length && !/^## /.test(lines[i]); i++) {
    const m = /^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|/.exec(lines[i]);
    if (m) names.push(m[1]);
  }
  if (existsSync(join(root, 'docs/operations.md'))) {
    for (const line of read('docs/operations.md').split('\n')) {
      const m = /^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|/.exec(line);
      if (m) names.push(m[1]);
    }
  }
  return [...new Set(names)];
}

test('docs/railway.md exists and has the seven ## sections, in order', () => {
  const headings = level2Headings(railwayDoc());
  const found = headings.filter((h) => SECTIONS.includes(h));
  assert.deepEqual(found, SECTIONS);
});

test('docs/railway.md contains the strings /health, $PORT, Dockerfile and railway logs', () => {
  const md = railwayDoc();
  for (const text of ['/health', '$PORT', 'Dockerfile', 'railway logs']) {
    assert.ok(md.includes(text), `docs/railway.md does not contain ${text}`);
  }
});

test('every variable of the configuration table is in backticks in docs/railway.md', () => {
  const md = railwayDoc();
  const variables = configurationVariables();
  assert.ok(variables.length >= 11, `expected the configuration table to list 11 variables, found ${variables.length}`);
  const missing = variables.filter((name) => !md.includes(`\`${name}\``));
  assert.deepEqual(missing, [], 'variables missing in backticks from docs/railway.md');
});

test('README.md contains a Markdown link to docs/railway.md', () => {
  assert.match(read('README.md'), /\]\((\.\/)?docs\/railway\.md\)/);
});

// Boundary cases the story states: the port comes from Railway, and the Variables table has its header.
test('the Settings section relies on $PORT and never hard-codes 8080', () => {
  const settings = sectionOf(railwayDoc(), '## Settings');
  assert.ok(settings.includes('$PORT'), 'Settings does not mention $PORT');
  assert.ok(!settings.includes('8080'), 'Settings hard-codes 8080');
});

test('the Variables section is a table with the columns Variable, Value on Railway and Why', () => {
  const variables = sectionOf(railwayDoc(), '## Variables');
  assert.ok(variables.includes('| Variable | Value on Railway | Why |'), 'Variables has no table with the three columns');
});

// The story gives the mount path only through the Dockerfile's WORKDIR (/app) and its data directory (./data).
test('the data and volume section names the volume mount path /app/data', () => {
  assert.ok(sectionOf(railwayDoc(), '## Data and volume').includes('/app/data'));
});

test('the document has no placeholder text', () => {
  assert.doesNotMatch(railwayDoc(), /\b(TODO|TBD|FIXME)\b/);
});

// Not tested here: "git diff --stat main touches only docs/railway.md, README.md and the new acceptance test" is a
// property of the branch, checked by the reviewer against main, not by these file reads.
