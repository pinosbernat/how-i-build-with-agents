import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { folderOf, measure, measureFolder, median } from './context.mjs';

const sessions = fileURLToPath(new URL('../../example/sessions/', import.meta.url));

test('an answer written in two lines is one call', async () => {
	assert.deepEqual(await measure(`${sessions}1-short.jsonl`), { started: '2000-01-01', calls: 2, first: 18412, last: 21020, peak: 21020, compactions: 0 });
});

test('the peak survives a compaction, and neither the subagent nor the error message counts', async () => {
	assert.deepEqual(await measure(`${sessions}2-compacted.jsonl`), { started: '2000-01-02', calls: 3, first: 31250, last: 43114, peak: 166506, compactions: 1 });
});

test('a last line cut in half is left out', async () => {
	const s = await measure(`${sessions}3-cut-short.jsonl`);
	assert.equal(s.calls, 2);
	assert.equal(s.last, 49716);
});

test('the sessions come in order and the median is of the first calls', async () => {
	const all = await measureFolder(sessions);
	assert.deepEqual(all.map((s) => s.first), [18412, 31250, 45809]);
	assert.equal(median(all.map((s) => s.first)), 31250);
	assert.equal(median([1, 2]), 2);
});

test('the folder of a repository is its path with dashes', () => {
	assert.match(folderOf('/work/my_app.v2'), /-work-my-app-v2$/);
});

test('from the command line: the table, and a plain sentence when there is nothing', () => {
	const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('./context.mjs', import.meta.url)), ...args], { encoding: 'utf8' });
	const table = run('--dir', sessions, '--window', '200000');
	assert.equal(table.status, 0);
	assert.match(table.stdout, /2000-01-02 +3 +31,250 +43,114 +166,506 +83 % +1/);
	assert.match(run('--dir', `${sessions}nothing-here`).stdout, /^No sessions here/);
});
