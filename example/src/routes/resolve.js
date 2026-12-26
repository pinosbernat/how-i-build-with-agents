import { links } from '../store.js';

/** GET /:code */
export function resolve({ code }) {
	const link = links.get(code);
	if (!link) return { status: 404, body: { error: 'no such code' } };
	link.visits++;
	return { status: 302, location: link.url };
}
