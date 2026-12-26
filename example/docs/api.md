# API

The three endpoints live in `src/routes/`, one file each.

| Request | What it does | File |
|---|---|---|
| `POST /links` | makes a code for an address | `src/routes/create.js` |
| `GET /:code` | redirects | `src/routes/resolve.js` |
| `PATCH /links/:code` | changes the address | `src/routes/update.js` |

A code has six characters. How many links each client may create is in [limits.md](limits.md).

Before you push:

```sh
npm run test:api
```
