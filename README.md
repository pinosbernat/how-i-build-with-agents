# How I build with agents, and where they failed

I have an Android app in TypeScript and Postgres, and I'm its only user. Claude Code writes its code. I also run other agents. These failures, from August to December 2026, come from both.

## Who does what

- I decide what gets built, choose between options and try the app on my own phone. That's how I saw a list jump when I came back to its tab. An agent had just checked it standing still.
- Agents write the code, the tests and the documents, and drafted this page.
- Decisions about the app are written down with date and reason, 122 of them.
- Format, lint and types run before each commit, unit and end-to-end tests in CI.
- Before some agents were left working unattended, another one was told to break them. Their guard refused a forbidden command run directly, and let it through all five ways it was launched detached. Now they have no shell.

## Missing context: they asked for what they already had

Nineteen times between 11 November and 3 December, my agents asked me for something I thought they already had. After the first, they were told to check before asking. Thirteen fixes went into how that was worded, the procedures and a check for certain phrases. None caught the next case.

Since 3 December a program does the looking up. What I mention in a message goes in with what's on record about it. If an answer asks me something the records already say, it goes back to the agent with that record.

On 5 December an agent traced the latest sixteen, two of them from after the change. In fifteen, the answer was written down somewhere. The short version of the instruction was loaded in all sixteen, and the full one was open in five. The phrase check had never fired. Twelve had come in batches of questions, so since 6 December, when an answer asks four or more, each one is looked up.

| 2026 | Times | My messages | Rate |
|---|---|---|---|
| 12 Nov to 3 Dec | 18 | 810 | 1 in 45 |
| 3 to 26 Dec | 5 | 928 | 1 in 186 |

One of the nineteen came before my message log starts. Two of the five came on the day of the first change, and the second change falls inside the last row. The program has sent only three answers back and there was no control, so I can't say how much of the drop it explains.

## Wrong context: the documents told agents to copy a bug

On 3 August the app's architecture page recommended a way to check for native modules. A framework upgrade, committed a minute later, made that check always say no, and the ads were dead until 24 August. Nobody noticed: "not available" looks like an ordinary day. The day after the fix, the page still recommended the check.

Only the links had ever been checked. Now a script compares the documents with the files. Before the cleanup of 25 August it finds 19 wrong totals, 15 of them the number of screens, and 17 references to something that isn't there. By the next morning, none. It only reads names and numbers, so it wouldn't have caught that line. And it skips the instructions file agents read first: ten migrations there, eleven in the code.

The part that works anywhere is [tools/audit-docs](tools/audit-docs). In [the example](example), one document is wrong on purpose:

```
$ node tools/audit-docs/audit-docs.mjs example
4 documents compared with the repository, 8 code files read

5 not true
  docs/api.md:3   count   "The three endpoints", and src/routes/*.js has 4
  docs/api.md:9   path    src/routes/update.js does not exist
  ...
```

## Weak check: the test was green and nothing arrived

The app's usage log got nothing from 4 to 12 August. An agent had written the upload as "insert, or skip it if it's already there". On a table whose policies only allow inserts, Postgres refuses `ON CONFLICT (id)` even when nothing is repeated. The test's fake server accepted it.

Now it's a plain insert, and a duplicate-key error counts as delivered. The real server refused the three upserts an agent tried and took the insert.

The fix has a hole, found while writing this page and still open. If the server's reply is lost and new events come in before the retry, the app deletes the new ones too.

## Unclear spec: six out of six misread the same two sentences

Six agents turned fourteen sentences about sharing a car into access rules. One was "The buyer gets the car's history, not the seller's life." All six hid every trip from the buyer, including the buyer's own. The sentence doesn't say which trips.

The short sentences gave 67 right rules out of 84, or 63 with the facts a second agent supplied. The same fourteen rules in longer words, tried earlier with the same instructions, gave 83, or 77 before doubts were settled in the agents' favour. The [write-up](https://github.com/pinosbernat/shared-car-policies/blob/main/docs/first-try.md#the-rules-in-the-words-they-had-before) counts all 24 rules of that earlier round. The 83 and the 77 are these fourteen, counted from [the results](https://github.com/pinosbernat/shared-car-policies/tree/main/first-try/results).

## What I don't know

- Whether the August fixes hold. I haven't measured it.
- What the checking agents miss. They're Claude models too.
- The app's repository is private, so for its dates you have my word.

Also here: [tools/context](tools/context), how full each session got.
