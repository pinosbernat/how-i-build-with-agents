#!/usr/bin/env node
/**
 * How much context each Claude Code session of a repository carried, call by call.
 *
 *   node context.mjs [repo] [--window 200000]     the sessions of that repository on this machine
 *   node context.mjs --dir folder                 the .jsonl files of a folder
 *
 * Claude Code writes every session to a .jsonl file, and each answer in it has the `usage` the API
 * returned. New input plus what came from the cache is the size of the prompt that was sent, so this
 * is a measurement, not an estimate from counting characters. It reads the numbers and the dates;
 * it never prints what was said.
 */
import { createReadStream, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

/** Claude Code names the folder after the path, with a dash for everything but letters and digits. */
export const folderOf = (repo) =>
	path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(homedir(), '.claude'), 'projects', path.resolve(repo).replace(/[^a-zA-Z0-9]/g, '-'));

/** Line by line: a long session is hundreds of megabytes, more than fits in one string. */
export async function measure(file) {
	const session = { started: '', calls: 0, first: 0, last: 0, peak: 0, compactions: 0 };
	const seen = new Set();
	for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
		if (!line.includes('"usage"') && !line.includes('"compact_boundary"')) continue;
		let entry;
		try {
			entry = JSON.parse(line);
		} catch {
			continue; // the last line of a session that is still being written
		}
		if (entry.type === 'system' && entry.subtype === 'compact_boundary') session.compactions++;
		const { usage, id, model } = entry.message ?? {};
		// A subagent has a context of its own, and an error message made by the program has none.
		if (!usage || entry.isSidechain || model === '<synthetic>') continue;
		// An answer with text and two tool calls is three lines with the same id and the same usage.
		if (id && seen.has(id)) continue;
		seen.add(id);
		const size = (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
		if (!session.calls) {
			session.started = (entry.timestamp ?? '').slice(0, 10);
			session.first = size;
		}
		session.calls++;
		session.last = size;
		session.peak = Math.max(session.peak, size);
	}
	return session.calls ? session : null;
}

export async function measureFolder(dir) {
	const sessions = [];
	for (const f of readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) sessions.push(await measure(path.join(dir, f)));
	return sessions.filter(Boolean).sort((a, b) => a.started.localeCompare(b.started));
}

export function median(numbers) {
	const sorted = [...numbers].sort((a, b) => a - b);
	const half = sorted.length >> 1;
	return sorted.length % 2 ? sorted[half] : Math.round((sorted[half - 1] + sorted[half]) / 2);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const { values, positionals } = parseArgs({ allowPositionals: true, options: { dir: { type: 'string' }, window: { type: 'string' } } });
	const window = Number(values.window ?? 0);
	let sessions = [];
	try {
		sessions = await measureFolder(values.dir ?? folderOf(positionals[0] ?? '.'));
	} catch (e) {
		if (e.code !== 'ENOENT') throw e;
	}
	if (!sessions.length) {
		console.log('No sessions here. Claude Code keeps them on the machine where they ran, and deletes them after 30 days unless you change it.');
		process.exit(0);
	}
	const n = (x) => x.toLocaleString('en-US');
	const rows = [['started', 'calls', 'first call', 'last call', 'peak', ...(window ? ['of window'] : []), 'compactions']];
	for (const s of sessions) rows.push([s.started, n(s.calls), n(s.first), n(s.last), n(s.peak), ...(window ? [`${Math.round((s.peak / window) * 100)} %`] : []), n(s.compactions)]);
	const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
	for (const r of rows) console.log(r.map((cell, i) => (i ? cell.padStart(widths[i]) : cell.padEnd(widths[i]))).join('   '));
	console.log(`\nBefore any work, a session here already carries ${n(median(sessions.map((s) => s.first)))} tokens (median of the first calls):`);
	console.log('the system prompt, the tools, the instruction files and the first message.');
}
