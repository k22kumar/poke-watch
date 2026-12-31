# QM3: the dev server builds only when the source changes

**Type:** engineering refactor of a development script. No shipped code, unless scope item 3 is needed.
**Written:** 2026-12-30, main 906d47e.
**Assumes:** D63. QM1's count for suspicion S1 (docs/LOAD_AUDIT.md "QM1's table"). Do not start before that count is
recorded. If it shows no build per poll, set this row to dropped and give the number.

## Goal

With a game tab open and no source change, the dev server builds nothing and writes nothing. The live reload of the
balance rule file stays.

## Scope

1. `scripts/dev.mjs`: answer `balance.txt` without asking esbuild's server for a build. One way is a small HTTP server
   in front that serves that file from disk and passes every other request on.
2. A build that changes nothing writes nothing. Write `dist/index.html` only when its bytes changed. Keep the two wasm
   files when they exist unchanged (`scripts/lib/rapierwasm.mjs`, `scripts/lib/navwasm.mjs`). The production build
   (`scripts/build.mjs`) keeps clearing stale files.
3. Only if requests still cost after items 1 and 2: stop the page's poll while the tab is hidden
   (`src/ui/balancelive.ts` and its test). It is a development-only path in game code: name it in the report.

Accept when, measured as QM1 measured it: in 60 s with a game tab open the server prints no "rebuilt" line and uses
under 5 % of a core; nothing is written to `dist/`; a source edit still rebuilds within 2 s; a saved
`content/balance.txt` still reaches the open page within about a second.

## Out of scope

The production build's output. The page's frame loop (QM8). A new watcher library.

## Records to read

docs/LOAD_AUDIT.md "Suspected, not confirmed" (S1) and "QM1's table". docs/BALANCE_RULES.md (the live reload).
`scripts/dev.mjs`, `src/ui/balancelive.ts`.

## Open questions

- Decide now (D10): a server in front of esbuild's, or a plain static server with esbuild's watch only (it can serve
  the previous page for a moment after a save). Record the choice and its numbers.
- Can wait: nothing.

## Gate profile

`base`. No gate runs the dev server, so the report carries the measured counts before and after.

## Stop conditions

The live balance reload cannot be kept. The production build changes: `dist/index.html` from `scripts/build.mjs` must
be the same bytes before and after.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.

## Record (2026-12-30)

Branch `chore/qm3-dev-server`. No design question was open. Scope item 3 was not needed: no file under `src/` changed.

### Built

1. `scripts/lib/devserve.mjs`: the dev server's own HTTP side. It serves `dist/` as plain files. Only a request for
   the page starts a build, and the page waits for it. A source error answers with its message and status 503, as
   esbuild's server did.
2. `scripts/lib/writechanged.mjs`: writes a file only when its bytes differ from the file on disk. The page, the music
   and the two wasm files go through it.
3. `scripts/lib/rapierwasm.mjs`, `scripts/lib/navwasm.mjs`: the folder is cleared once, when the bundler starts, not
   before each build. A production build starts the bundler once, so it clears stale files as before.
4. `scripts/dev.mjs`: uses the three above. esbuild's watch stays. The line "rebuilt dist/index.html" now prints only
   when the page's bytes changed.
5. `tests/devserver.test.ts`: 2 tests. No existing test changed.

### Measured

QM1's method (`scripts/spike/qm1-dev.mjs` on `spike/qm1`: headless Chromium at the title), extended with the page's
load, edits and saves. One run before (59efae3) and one after, on the code before review round 1's listen change. A
shorter run on the final code (the page open for 15 s) gave the same result.

| Reading | Before | After |
|---|---|---|
| Page open, 60 s: "rebuilt" lines | 60 | 0 |
| Page open, 60 s: the server's CPU | 27.4 s, 46 % of a core | 0.85 s, 1.4 % of a core |
| Page open, 60 s: files written in `dist/` | the page and both wasm files, 16.2 MB a build | none |
| One page load: "rebuilt" lines, CPU | 7, 3.0 s | 0, 0.4 s |
| No page | 2.5 % of a core | 2.6 % of a core |
| A save of `src/main.ts` until `dist/index.html` has it, no request | 0.13 to 0.20 s | 0.20 to 0.61 s |
| A page request sent at once after a save (`main.ts`, `style.css`, `index.html`) | the new page, 0.11 to 0.12 s | the new page, 0.11 to 0.14 s |
| A save of `content/balance.txt` until the open page reads it | 0.36 to 0.71 s | 0.36 to 0.69 s |

- The "rebuilt" line no longer counts builds that change nothing. The CPU reading shows there are none: one build costs
  about 0.4 s, and 60 s with the page open cost 0.85 s in all.
- The production build: all 1006 files of `node scripts/build.mjs --out <dir>` have the same SHA-256 before and after.
- A hidden tab was not measured (it is below, "The hidden tab").

### Decided without asking (D10)

1. **A plain file server with esbuild's watch, not a server in front of esbuild's.** esbuild's server builds on every
   request, not only for `balance.txt`: one page load made 7 builds. A front server that passes requests on would keep
   those. The brief's concern is an old page for a moment after a save. The page's request waits for a build, so it does
   not arise for a save made while no build runs: 9 of 9 requests sent right after a save got the new page. A request
   that arrives while a build from before the save still runs gets that build's page, and the next load is new.
   esbuild's server had the same limit. Criterion: the brief's four acceptance lines.
2. **A page load always builds (0.4 s), also when no source changed.** The alternative, comparing the times of every
   source file first, saves that once per load and can miss a file.
3. **The comparison reads the disk, not a memory of the last write**, because `npm run build` writes the same `dist/`.
   The next page load then puts the dev page back.
4. **The server listens on `0.0.0.0`, as esbuild's did**, so who can reach it did not change.
5. **A folder's address answers 404.** esbuild's server listed the folder. Nothing uses that.

### Review round 1 (2026-12-30): ACCEPT, 2 record items

- Record: decision 1 claimed that an old page never arises. Corrected above, and in the header of `scripts/dev.mjs`.
- Record: decision 4 was wrong: the server also answered over IPv6. The code now does what the text says. That is a
  code change, so the branch had a second round. After it, the server listens on `0.0.0.0` only, and a shorter run
  gave the same result.
- Noted by the reviewer: the three.js side file differs by checkout. Older than QM3: F338.

### Review round 2 (2026-12-30): ACCEPT, 1 record item

- Record: "Measured" did not say that its long run came before the listen change. Fixed above.

## The hidden tab (2026-12-30, after the merge)

Branch `chore/qm3-idle-tab`, from the owner's request to investigate QM3 and QM8 again: hidden and idle tabs must not
cause work, and the first record had not measured them. Scope item 3 is now built.

### What was left

With a tab open, the server built nothing and wrote nothing: the first record holds. Two things remained.

1. **A hidden tab asked for `balance.txt` once a second** (20 requests in 20 s, counted; a longer time was not measured).
   `src/ui/balancelive.ts` now asks only while the tab is shown, and at once when it is shown again (`whileShown`).
   The interval for a shown tab is the same.
2. **The server copied `content/balance.txt` on every event of its file watch.** Node's watch also reports a save of the
   same bytes, and a change of the file's times or permissions only. The copy now goes through `writeChanged`, and the "saved" line prints only when the bytes changed.

### Measured

A copy of `scripts/dev.mjs` on another port, with a line printed at each build esbuild starts, so a build that changes
nothing counts too. The page was the title in headless Chrome. CPU and bytes are the kernel's counters of the server
and of its esbuild process. "Handed to the disk" is what the kernel wrote for them; the drive's own writes were not
read. A headless tab cannot be hidden: the page was told that it is (its `visibilityState` and the event).

| State, 60 s each | Builds | Files changed in `dist/` | Written by the programs | Handed to the disk | CPU of a core | Requests |
|---|---|---|---|---|---|---|
| No tab | 0 | 0 | 0 | 0 | 1.4 % | 0 |
| Tab open on the title | 0 | 0 | 0 | 0 | 1.0 % | 60 |
| Tab hidden | 0 | 0 | 0 | 0 | 0.9 % | 0 (before: one a second) |
| Tab closed | 0 | 0 | 0 | 0 | 0.9 % | 0 |

- About 0.9 of each CPU reading is esbuild's own watch, which looks at the source files in turn. The node side is about
  0.1 %.
- One page load: 1 build. A save of `src/main.ts` reached `dist/` after 1.3 s with no request, and a request sent right
  after a save got the new page.
- A save of `content/balance.txt` reached the open tab after 1.0 s. A rule saved while the tab was hidden was read 12 ms
  after the tab was shown.
- The production build: all 1006 files of `node scripts/build.mjs --out <dir>` have the same SHA-256 with `main`'s
  `src/ui/balancelive.ts` and with the branch's. The call names the define itself, so the bundler leaves the new function
  out of a production page.
- One start of the server writes 64 MB (55 MB handed to the disk): the art, the environment art and the three.js file,
  the same bytes each time. Not changed: it is once per start, and it clears stale files.

### Decided without asking (D10)

- **The poll stays, and stops while hidden**, instead of a connection that the server pushes on. A push would save 60
  small requests a minute of a shown tab, about 0.1 % of a core, and add a protocol to keep. Criterion: zero builds, zero
  writes and under 5 % of a core with a tab open.

### Review round 1 (2026-12-30): FIX, 1 blocking item, 2 record items

- Blocking: the production page had grown by 236 bytes, the new function that it never calls. That is this brief's stop
  condition. Fixed as above. The table above is from before that fix. On the final code, 15 s a state: 0 builds, 0
  files, 0 bytes, 0.9 to 1.1 % of a core; the hidden tab asked for nothing, a rule saved meanwhile was read 13 ms after
  the tab was shown, and an open tab had a saved rule after 1.0 s.
- Record: the file watch does not report a file that was only read, as this record and the script said. Both corrected.
  The commit message of 2c5b7a8 keeps the wrong reason.
- Record: "for as long as it was open" was not measured. Corrected.

## Nothing written (2026-12-31)

Branch `chore/qm3-start-writes`. The owner, on the 64 MB that each start wrote: "we should address this seriously and fix
as best we should follow best practices no needlessly waste resources if we dont need to".

**Goal:** the dev server writes no file, and nothing that did not change is written or fetched twice. **Out of scope:** the
page's code, and what the production build makes. **Accept when:** 0 bytes from the server for a start, a page load and a
save of a source file; every file it serves has the bytes it had; every file of a production build is identical to main's.
**Gate profile:** `base`. **Stop:** a file of the production build differs.

### Built

1. **The dev server serves from memory** (`scripts/lib/output.mjs` `memoryOutput`, `scripts/dev.mjs`). The disk was only a
   way from the build to the server in one process. `dist/` now belongs to `npm run build` alone, which closes F337.
2. **The browser keeps what cannot change** (`scripts/lib/devserve.mjs`). A file named after its own content is served as
   `immutable`. The page, the rule file and an error are `no-store`. Everything was `no-cache` with nothing to compare
   by, so the browser fetched and stored every file again on each load.
3. **`scripts/build.mjs` writes a file only when its bytes changed**, and deletes its own stale files last (`diskOutput`).
   It used to delete its folders first and write all of them again. The page now never names a file that is not there yet.
4. `DEV_PORT` gives the dev server another port; 0 is a free one. The default is still 5173.
5. `tests/devserver.test.ts`: the real `scripts/dev.mjs` starts and serves with every write of its process forbidden
   (Node's permission model); the cache rule for each kind of file; the build's writes and deletions.

### Measured

A copy of main and a copy of the branch, on another port, one after the other. The bytes are the kernel's counters of the
server and its esbuild process, and of a headless Chrome with a new profile on the disk. "To the disk" is what the kernel
wrote for them; the drive's own writes were not read. One reading each.

| Event | Written before (to the disk) | Written after (to the disk) |
|---|---|---|
| Server: first start, no `dist/` | 53.8 MB (45.4) | 0 |
| Server: next start | 40.2 MB (32.7) | 0 |
| Server: three saves of `src/main.ts` | 38.2 MB (38.1) | 0 |
| Browser: first page load, a match on the range | 56.7 MB (49.1) | 40.3 MB (34.6) |
| Browser: second page load | 53.0 MB (49.5) | 13.5 MB (13.1) |
| Browser: third page load | 54.1 MB (49.4) | 1.7 MB (1.4) |
| `npm run build` again, nothing changed | not counted (all 1,006 files were written again) | 0 of 1,006 files |

- An earlier reading of main gave 62.9 MB for a first start and 41.6 MB for the next. The 64 MB above was a first start.
- The browser's second load is probably its compiled copy of the scripts. That was not looked into.
- Ready after a start: 358 and 378 ms before, 254 and 273 ms after.
- **Memory did not grow.** Node and esbuild together after page loads and saves: 757 and 677 MB before, 715 and 742 MB
  after. The files take about 53 MB of it. Most of the rest is esbuild and what each build of the page leaves behind.
- **The same bytes are served.** All 1,007 files that the old server wrote were asked of the new one, also after
  `npm run build` had run beside it. 1,006 were identical. The page differed by the name of the folder that the copy
  stood in, which its debugging data holds; from one folder name it is identical too.
- **The production build is the same**: 1,006 files, each with the SHA-256 of main's.

### Trade-offs

- `npm run dev` no longer leaves a build in `dist/`; `npm run build` makes one. No tool or test used it. Two texts named it:
  README.md (corrected) and CLAUDE.md "Parallel sessions", which still says that `npm run dev` writes `dist/`. CLAUDE.md
  changes on the owner's word only.
- The test that forbids file writes leans on Node's permission model. A later Node may forbid the network under it too,
  and the test would then fail without a fault. `.nvmrc` pins 24, where it does not.
- The page (12.7 MB with its debugging data) is sent whole on each load, as before.

### Decided without asking (D10)

- **Memory, not a folder of the server's own.** A folder would also close F337, but each save would still write the
  12.7 MB page. Criterion: 0 bytes written by the server.

### Review round 1 (2026-12-31): ACCEPT, 4 record items

- All four corrected, but for the line in CLAUDE.md, which waits for the owner.
- Noted, not changed: two code comments are out of date (`scripts/lib/writechanged.mjs` line 2, `src/ui/balancelive.ts`
  line 2: `dist/balance.txt`). On a disk that ignores letter case, a file renamed only in its case is deleted by one build
  and written by the next; every art name is lower case, and the deploy builds into an empty folder.
