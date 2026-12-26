import { links } from '../store.js';

/** DELETE /links/:code */
export function remove({ code }) {
	return links.delete(code) ? { status: 204 } : { status: 404, body: { error: 'no such code' } };
}
