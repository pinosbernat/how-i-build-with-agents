import { createServer } from 'node:http';
import { create } from './routes/create.js';
import { remove } from './routes/remove.js';
import { resolve } from './routes/resolve.js';
import { stats } from './routes/stats.js';

const parse = (text) => {
	try {
		return JSON.parse(text) ?? {};
	} catch {
		return {};
	}
};

createServer(async (req, res) => {
	let text = '';
	for await (const chunk of req) text += chunk;
	const [, first, second] = req.url.split('/');
	const managed = first === 'links' && second;
	const answer =
		req.method === 'POST' && first === 'links' ? create(parse(text))
		: req.method === 'DELETE' && managed ? remove({ code: second })
		: req.method === 'GET' && managed ? stats({ code: second })
		: req.method === 'GET' ? resolve({ code: first })
		: { status: 405 };
	res.writeHead(answer.status, answer.location ? { location: answer.location } : { 'content-type': 'application/json' });
	res.end(answer.body && JSON.stringify(answer.body));
}).listen(process.env.PORT ?? 3000);
