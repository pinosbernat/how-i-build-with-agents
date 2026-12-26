# context

How full the context of each Claude Code session of a repository was: at its first call, at its last, at its peak, and how many times it was compacted. `/context` shows the session you are in; this shows all of them side by side.

```sh
node tools/context/context.mjs --dir example/sessions --window 200000   # three invented sessions
node tools/context/context.mjs ../your-repo --window 200000             # yours, on this machine
```

**Why.** When a session runs out of room it is compacted, and what the agent had not written down is lost. In August 2026 I had an agent write a first version that runs inside the sessions of an app of mine and warns the agent at 70 %.

**What it shows.** The first call is what you pay before any work. In the 9 sessions of two repositories of mine, from October and November 2026, it was between 49,937 and 54,977 tokens. The numbers are the `usage` the API returned, not an estimate, and it never prints what was said.

**A bug it had.** The first version counted lines, and an answer with two tool calls is three lines: about 9,190 "turns" in those 9 sessions, where there were 4,237 calls. The size was right, the count was not. There is a test for it now.

**What can break it.** The format of those files belongs to Claude Code and can change with any version.
