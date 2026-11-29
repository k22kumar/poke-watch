# Design ledger

What the game is meant to be, and where each mechanic stands. Task DL fills this skeleton (`docs/tasks/DL.md`).

Rules for this file:
- Keep it to about 300 lines.
- Point to records. Never copy a number that lives in code, a test or another doc: name where it lives.
- Write the owner's words as the owner said them, with the date.
- A mechanic the owner has not played in its present form is **hypothesis** or **built-unplayed**, never
  **validated**.
- Change an entry's status only on the owner's word (`/design`, D21).

## Vision

The owner's words. Empty until DL asks.

## Status key

| Status | Meaning |
|---|---|
| idea | Heard, not yet examined. |
| hypothesis | Examined: the experience it should give is written down; not built. |
| experiment | Built behind a default-off flag, waiting for the owner to play it. |
| validated | The owner played it in its present form and kept it. |
| production | Validated, promoted: the flag is gone and tests pin its behaviour. |
| built-unplayed | Shipped or merged, but the owner has not played it in its present form. |
| parked | Kept for later; nobody works on it. |
| rejected | The owner decided against it. |
| superseded | Replaced by a newer entry or decision (named). |

## Systems

| System | Status | Rests on | Code | Pinned by | Decided in | Open questions |
|---|---|---|---|---|---|---|

## Active experiments

| Id | Flag | Hypothesis (owner's words) | What to look for | Decide-by | Feedback (dated) | Verdict |
|---|---|---|---|---|---|---|

## Parked ideas

## Rejected and superseded

One line each: what, why, the date, and what replaced it.

## The owner's own experiments

Things the owner made or tried themselves. Their files are the owner's (`docs/OWNER_PATHS`, D23).
