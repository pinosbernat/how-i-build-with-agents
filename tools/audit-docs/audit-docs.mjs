#!/usr/bin/env node
/**
 * Compares what the docs of a repository say with what is in the repository.
 *
 *   node audit-docs.mjs [repo]      exit code 1 if something it says is not true
 *
 * Two rules keep it readable:
 * - The truth always comes from the files, never from another document.
 * - When a sentence could be right, it says nothing. A check with false alarms stops being read.
 *
 * Optional, in docs-audit.json at the root of that repository:
 *   { "counts": [{ "what": "endpoints", "files": "src/routes/*.js" }], "ignore": ["docs/drafts/*"] }
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CONFIG = 'docs-audit.json';
const CODE = /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|cs|php|sh|ps1|ya?ml|toml|sql|html|css)$/i;
/** Records of the past quote what existed then. They are not wrong for being old. */
const PAST = /(?:^|\/)(?:history|archive|changelog|decisions|adr)(?:\/|[^/]*\.md$)/i;
/** Somebody else's documents, copied in. */
const FOREIGN = /(?:^|\/)(?:vendor|third_party|node_modules)\//;
/** "`src/old.js` was removed" is true because the file is not there, and so is "create `case/data.csv`". */
const ABSENT = /\b(?:removed|deleted|gone|dropped|renamed|moved|replaced|formerly|no longer|used to|not exist|create|put|generated)\b|~~/i;
/** `docs/YYYY-MM-DD.md`, `D-NNN.md`: a pattern, not a file. */
const PATTERN = /([A-Z])\1\1/;
/** Files that people and tools open by name, so nobody has to link them. */
const ENTRY = /(?:^|\/)(?:\.[^/]+\/.*|(?:readme|claude|agents|gemini|contributing|security|support|license|code_of_conduct|skill)[^/]*\.md)$/i;
const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');

/** `src/*.js`, `src/**\/*.js`: enough of a glob for "count these files". */
const glob = (g) =>
	new RegExp(`^${g.split(/(\*\*\/|\*)/).map((p) => (p === '**/' ? '(?:.*/)?' : p === '*' ? '[^/]*' : p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`);

/** Separates a markdown text into prose, with the code blanked out, and the snippets of code. */
function split(text) {
	const snippets = [];
	let fence = '';
	const prose = text.split(/\r?\n/).map((line, i) => {
		const mark = line.match(/^[\s>]*(`{3,}(?!.*`)|~{3,})/)?.[1] ?? '';
		if (fence) {
			if (mark.startsWith(fence)) fence = '';
			else snippets.push({ line: i + 1, code: line, inline: false });
			return '';
		}
		if (mark) {
			fence = mark;
			return '';
		}
		return line.replace(/(`+)(.+?)\1/g, (all, _ticks, code) => {
			snippets.push({ line: i + 1, code: code.trim(), inline: true });
			return ' '.repeat(all.length);
		});
	});
	return { prose: prose.join('\n'), snippets };
}

/**
 * @param files   paths of the repository, with forward slashes
 * @param read    (path) => text
 * @param ignored (paths) => the ones git ignores: a build output that is not there is not an error
 */
export function audit({ files, read, config = {}, ignored = () => [] }) {
	const wrong = [];
	const warnings = [];
	const skipped = [FOREIGN, ...(config.ignore ?? []).map(glob)];
	const skip = (f) => skipped.some((s) => s.test(f));
	const all = new Set(files);
	const dirs = new Set(files.flatMap((f) => f.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
	const docs = files.filter((f) => /\.mdx?$/i.test(f));
	const live = docs.filter((f) => !PAST.test(f) && !skip(f));
	const code = files.filter((f) => CODE.test(f) && !skip(f));

	const lineOf = (text, index) => text.slice(0, index).split('\n').length;
	/** A site links `guide.html`, and what the repository has is `guide.md`. */
	const known = (p) => all.has(p) || dirs.has(p.replace(/\/$/, '')) || (p.endsWith('.html') && all.has(p.replace(/html$/, 'md')));

	/** Paths that point to nothing. They wait here until git says which of them it ignores. */
	const missing = [];
	/** A path written in `from` can start at the root or at any folder above that file. */
	function checkPath(from, line, ref, kind) {
		if (PATTERN.test(ref)) return;
		const above = from.split('/').slice(0, -1);
		const bases = above.map((_, i) => above.slice(0, i + 1).join('/')).concat('.');
		const options = bases.map((b) => path.posix.join(b, ref)).filter((o) => !o.startsWith('..'));
		if (!options.length || options.some(known)) return;
		// `routes/users.js` for src/routes/users.js is short, not wrong.
		if (files.some((f) => f.endsWith(`/${ref}`)) || [...dirs].some((d) => `${d}/`.endsWith(`/${ref}`))) return;
		// If not even its first folder exists here, it is probably about some other project.
		const first = ref.match(/^(?:\.\.?\/)*[^/]+/)[0];
		if (!bases.some((b) => dirs.has(path.posix.join(b, first)))) return;
		missing.push({ from, line, kind, ref, options });
	}

	// 1 · Links from one document to a file that is not there.
	// 2 · Paths in `code` that do not exist.
	// 3 · `npm run x` when no package.json has an x.
	const scripts = new Set(
		files.filter((f) => /(?:^|\/)package\.json$/.test(f)).flatMap((f) => {
			try {
				return Object.keys(JSON.parse(read(f)).scripts ?? {});
			} catch {
				return [];
			}
		}),
	);
	for (const doc of live) {
		const { prose, snippets } = split(read(doc));
		const lines = prose.split('\n');
		/** Sentences wrap, so the lines next to it count too. */
		const saysItIsAbsent = (line) => ABSENT.test(lines.slice(Math.max(0, line - 2), line + 1).join(' '));
		for (const m of prose.matchAll(/\]\(\s*<?([^)\s>]+)/g)) {
			const target = m[1].split(/[?#]/)[0];
			if (!target || /^[a-z][\w+.-]*:|^\/\//i.test(m[1])) continue;
			let ref = target;
			try {
				ref = decodeURIComponent(target);
			} catch {
				/* a stray % is part of the name */
			}
			const full = ref.startsWith('/') ? ref.slice(1) : path.posix.join(path.posix.dirname(doc), ref);
			if (full && !/^\.\.?(?:\/|$)/.test(full) && !known(full))
				missing.push({ from: doc, line: lineOf(prose, m.index), kind: 'link', ref: target, options: [full] });
		}
		for (const { line, code: text, inline } of snippets) {
			const ref = text.replace(/:\d+(?:[-:]\d+)*$/, '');
			if (inline && /^[\w@.()[\]-]+(?:\/[\w@.()[\]-]+)*(?:\/|\/[\w@.()[\]-]*\.\w{1,8})$/.test(ref) && !saysItIsAbsent(line)) checkPath(doc, line, ref, 'path');
			if (scripts.size)
				for (const m of text.matchAll(/\bp?npm run(?:\s+-\S+)*\s+([\w:.-]*\w)(?![\w:/*<{])/g))
					if (!scripts.has(m[1])) wrong.push({ file: doc, line, kind: 'script', says: `${m[0]}: no package.json has that script` });
		}
	}

	// 4 · Code and configuration that send you to a document that is not there. A link checker only
	//     reads markdown, so nobody sees these after a document moves.
	for (const file of code) {
		const text = read(file);
		for (const m of text.matchAll(/\.md\b/g)) {
			// Backwards from ".md" and never further than 200: a file with an embedded image is one endless word.
			const ref = text.slice(Math.max(0, m.index - 200), m.index).match(/[\w./@:-]*$/)[0] + '.md';
			if (/^[\w.-]+(?:\/[\w.-]+)+$/.test(ref)) checkPath(file, lineOf(text, m.index), ref, 'cited');
		}
	}
	const byGit = new Set(missing.length ? ignored(missing.flatMap((x) => x.options)) : []);
	for (const { from, line, kind, ref, options } of missing)
		if (!options.some((o) => byGit.has(o))) wrong.push({ file: from, line, kind, says: `${ref} does not exist` });

	// 5 · Totals: "the 17 screens" when there are 22. Only what the config names, and only sentences
	//     that claim the total: "three endpoints need a key" may well be right.
	for (const { what, files: pattern } of config.counts ?? []) {
		const counted = glob(pattern);
		const real = files.filter((f) => counted.test(f)).length;
		if (!real) {
			wrong.push({ file: CONFIG, line: 1, kind: 'config', says: `${pattern} matches no file, so "${what}" is not being checked` });
			continue;
		}
		const claim = new RegExp(String.raw`\b(there are|all|total of|the)\s+(?:the\s+)?\**(\d+|${WORDS.join('|')})\**\s+(?:${what})\b(?!\s+(?:that|which|left|remaining|below|above|for|of)\b)`, 'gi');
		for (const doc of live) {
			const { prose } = split(read(doc));
			for (const m of prose.matchAll(claim)) {
				const said = /^\d/.test(m[2]) ? Number(m[2]) : WORDS.indexOf(m[2].toLowerCase()) + 1;
				if (said === real) continue;
				// "the two endpoints" after a paragraph about two of them: far from the total, so a part of it.
				if (m[1].toLowerCase() === 'the' && said * 2 < real) continue;
				wrong.push({ file: doc, line: lineOf(prose, m.index), kind: 'count', says: `"${m[0].replace(/\s+/g, ' ')}", and ${pattern} has ${real}` });
			}
		}
	}

	// 6 · Documents nobody mentions. Not false, but nobody will get to them either.
	const texts = [...docs, ...code].map((f) => [f, read(f)]);
	for (const doc of live) {
		const name = path.posix.basename(doc);
		if (!ENTRY.test(doc) && !texts.some(([f, t]) => f !== doc && t.includes(name))) warnings.push({ file: doc, line: 1, kind: 'orphan', says: 'no other file mentions it' });
	}

	const order = (a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1);
	return { wrong: wrong.sort(order), warnings: warnings.sort(order), docs: live.length, code: code.length };
}

/** What git tracks or would track; without git, everything but the usual folders. */
export function open(root) {
	const git = (args, input) => execFileSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'ignore'] }).split('\0').filter(Boolean);
	let files = [];
	try {
		// Not "what is on the disk": in a partial checkout, what is not on the disk still exists.
		const deleted = new Set(git(['ls-files', '-d', '-z']));
		files = [...new Set(git(['ls-files', '-co', '--exclude-standard', '-z']))].filter((f) => !deleted.has(f));
	} catch {
		/* not a git repository */
	}
	const inGit = files.length > 0;
	if (!inGit) {
		const walk = (dir) => {
			for (const e of readdirSync(path.join(root, dir), { withFileTypes: true })) {
				if (/^(?:\.git|node_modules|dist|build|vendor|\.venv)$/.test(e.name)) continue;
				if (e.isDirectory()) walk(`${dir}${e.name}/`);
				else files.push(dir + e.name);
			}
		};
		walk('');
	}
	const cache = new Map();
	const load = (f) => {
		try {
			return readFileSync(path.join(root, f), 'utf8');
		} catch {
			return ''; // a submodule, or a file left out of a partial checkout
		}
	};
	return {
		files,
		read: (f) => cache.get(f) ?? cache.set(f, load(f)).get(f),
		ignored: (paths) => {
			if (!inGit) return [];
			try {
				return git(['check-ignore', '--stdin', '-z'], paths.join('\0'));
			} catch (e) {
				// git exits with 1 when it ignores none of them.
				if (e.status !== 1) console.error('git check-ignore failed: some of these paths may only be ignored by git\n');
				return [];
			}
		},
		config: existsSync(path.join(root, CONFIG)) ? JSON.parse(readFileSync(path.join(root, CONFIG), 'utf8')) : {},
	};
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const { wrong, warnings, docs, code } = audit(open(path.resolve(process.argv[2] ?? '.')));
	const MOST = 15;
	const print = (list) => {
		const width = Math.max(...list.map((x) => `${x.file}:${x.line}`.length));
		for (const x of list) console.log(`  ${`${x.file}:${x.line}`.padEnd(width)}  ${x.kind.padEnd(6)}  ${x.says}`);
	};
	console.log(`${docs} documents compared with the repository, ${code} code files read`);
	if (wrong.length) {
		console.log(`\n${wrong.length} not true`);
		print(wrong);
	}
	if (warnings.length) {
		console.log(`\n${warnings.length} to look at`);
		print(warnings.slice(0, MOST));
		if (warnings.length > MOST) console.log(`  … and ${warnings.length - MOST} more`);
	}
	if (!wrong.length) console.log('\nNothing here contradicts the files.');
	process.exitCode = wrong.length ? 1 : 0;
}
