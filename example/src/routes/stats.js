import { links } from '../store.js';

/** GET /links/:code */
export function stats({ code }) {
	const link = links.get(code);
	return link ? { status: 200, body: link } : { status: 404, body: { error: 'no such code' } };
}
