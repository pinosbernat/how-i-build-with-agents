# audit-docs

An agent believes the document it reads, so an old one is a wrong instruction. This compares what the docs say with the files: paths, links, `npm run` scripts, totals ("the 17 screens"), and documents that the code sends you to.

```sh
node tools/audit-docs/audit-docs.mjs example        # one document there is wrong on purpose
node tools/audit-docs/audit-docs.mjs ../your-repo   # it only reads; exit code 1 if something is not true
```

**Why.** The docs of an app of mine had good rules and one check, for links. They went stale anyway: they gave a wrong number of screens in 15 places (there were 22), and 8 files pointed to a document that had moved. I had an agent write a check that takes the truth from the files. On the commit before the cleanup, 25 August 2026, it finds 19 wrong totals and 17 references to a file or a section that is not there; on the next morning's, none.

**Here** is the part of it that works in any repository. Totals need one line each in `docs-audit.json` ([example](../../example/docs-audit.json)). In microsoft/BCApps, 281 documents, it finds one missing file, linked four times (26 December 2026).

**What it misses.** It checks names and numbers, not meaning: `example/docs/api.md` says a code has six characters, the code makes seven, and nothing here sees it. It reads English; in other languages, "this file was removed" gives false alarms.
