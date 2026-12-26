import { newCode } from '../codes.js';
import { links } from '../store.js';

/** POST /links */
export function create({ url }) {
	if (!/^https?:\/\//.test(url ?? '')) return { status: 400, body: { error: 'url must start with http' } };
	const code = newCode();
	links.set(code, { url, visits: 0 });
	return { status: 201, body: { code } };
}
