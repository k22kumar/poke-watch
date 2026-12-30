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
