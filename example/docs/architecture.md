# Architecture

`src/server.js` reads the request and hands it to one of the four endpoints in `src/routes/`. They share the links through `src/store.js`, which keeps them in memory: a restart loses them all.

Three endpoints need a code that exists and answer 404 without it. The other one creates it.
