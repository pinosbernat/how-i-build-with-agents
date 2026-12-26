import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from '../src/routes/create.js';
import { remove } from '../src/routes/remove.js';
import { resolve } from '../src/routes/resolve.js';

test('a link lives from its creation to its removal', () => {
	const { body } = create({ url: 'https://example.com' });
	assert.equal(resolve(body).location, 'https://example.com');
	assert.equal(remove(body).status, 204);
	assert.equal(resolve(body).status, 404);
});
