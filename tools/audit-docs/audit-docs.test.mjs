import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { audit, open } from './audit-docs.mjs';

const root = fileURLToPath(new URL('../../example/', import.meta.url));
const example = open(root);

/** The example with some files changed or added, in memory. */
const withFiles = (changes, more = {}) =>
	audit({ ...example, files: [...new Set([...example.files, ...Object.keys(changes)])], read: (f) => changes[f] ?? example.read(f), ...more });
const found = (r, file) => r.wrong.filter((x) => x.file === file).map((x) => `${x.line} ${x.kind}`);
/** What it says about one paragraph in a document that the rest of the example links. */
const about = (text, more) => found(withFiles({ 'docs/architecture.md': text }, more), 'docs/architecture.md');

test('the document that is wrong on purpose: one finding for each thing it gets wrong', () => {
	assert.deepEqual(found(audit(example), 'docs/api.md'), ['3 count', '9 path', '11 link', '16 script']);
});

test('the documents that are right, and the old one, are left alone', () => {
	const files = new Set(audit(example).wrong.map((x) => x.file));
	assert.deepEqual([...files], ['docs/api.md', 'src/codes.js']);
});

test('a comment in the code that sends you to a missing document', () => {
	assert.deepEqual(found(audit(example), 'src/codes.js'), ['1 cited']);
	assert.deepEqual(found(withFiles({ 'docs/codes.md': '# Codes' }), 'src/codes.js'), []);
});

test('once corrected, nothing is left', () => {
	const r = withFiles({
		'docs/api.md': 'The four endpoints live in `src/routes/`. Limits: [limits.md](limits.md). Before you push: `npm run test`. See deploy.md.',
		'docs/limits.md': '# Limits',
		'docs/codes.md': '# Codes',
	});
	assert.deepEqual([r.wrong, r.warnings], [[], []]);
});

test('a fifth endpoint makes a true document false', () => {
	assert.deepEqual(found(withFiles({ 'src/routes/list.js': '' }), 'docs/architecture.md'), ['3 count']);
});

test('a number that may be right is not reported', () => {
	assert.deepEqual(about('Three endpoints need a code.'), []);
	assert.deepEqual(about('The three endpoints that need a code answer 404.'), []);
	assert.deepEqual(about('The three public endpoints.'), []);
	assert.deepEqual(about('There are 3 endpoints.'), ['1 count']);
	assert.deepEqual(about('All\n**three** endpoints.'), ['1 count']);
});

test('paths: short ones, line numbers, other projects and globs are not reported', () => {
	assert.deepEqual(about('`routes/create.js`, `src/store.js:2`, `routes/`, `their-app/config.js`, `src/*.js`, `application/json`'), []);
	assert.deepEqual(about('`src/router.js`\n\n`src/helpers/`'), ['1 path', '3 path']);
});

test('a sentence that says the file is gone, or asks for it, is right', () => {
	assert.deepEqual(about('`src/router.js` was removed in May.\n\nPut your links in `src/seed.json`.\n\n~~`src/old/`~~\n\nOne note a day: `docs/YYYY-MM-DD.md`.'), []);
	assert.deepEqual(about('`src/router.js` reads the request.'), ['1 path']);
});

test('scripts: flags, wildcards and files are told apart', () => {
	assert.deepEqual(about('`npm run -s test`, `npm run test:*`, `npm run <name>`, `npm run`'), []);
	assert.deepEqual(about('`npm run -s lint`'), ['1 script']);
});

test('what git ignores is not missing', () => {
	assert.deepEqual(about('`src/generated/types.js`', { ignored: () => ['src/generated/types.js'] }), []);
});

test('links inside code, to the web and to a section are not files', () => {
	assert.deepEqual(about('`[a](gone.md)` [b](https://example.com/gone.md) [c](#here) [d](api.md#there) [e](mailto:a@example.com) [home](/) [up](..)\n\n```\n[f](gone.md)\n```'), []);
});

test('a count that matches no file says that it checks nothing', () => {
	const r = audit({ ...example, config: { counts: [{ what: 'endpoints', files: 'src/rutes/*.js' }] } });
	assert.deepEqual(found(r, 'docs-audit.json'), ['1 config']);
});

test('a document nobody mentions is a warning, not an error', () => {
	assert.deepEqual(audit(example).warnings.map((x) => x.file), ['docs/deploy.md']);
});

test('known gap: a false sentence about what the code does goes unseen', () => {
	assert.match(example.read('docs/api.md'), /A code has six characters/);
	assert.match(example.read('src/codes.js'), /LENGTH = 7/);
	assert.ok(!audit(example).wrong.some((x) => x.says.includes('characters')));
});

test('a file that is one endless word does not hang it', { timeout: 5000 }, () => {
	withFiles({ 'src/image.js': `export default '${'ab/cd'.repeat(200_000)}.md'` });
});

test('from the command line it fails when something is not true', () => {
	const r = spawnSync(process.execPath, [fileURLToPath(new URL('./audit-docs.mjs', import.meta.url)), root], { encoding: 'utf8' });
	assert.equal(r.status, 1);
	assert.match(r.stdout, /5 not true/);
	assert.match(r.stdout, /docs\/api\.md:3 +count +"The three endpoints", and src\/routes\/\*\.js has 4/);
});
