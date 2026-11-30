# How the trainer works

Notes for working on the code. For using the trainer, see the [README](../README.md).

## Stack

Vite + React + TypeScript, no UI library. Everything runs in the browser; the build is a
static site in `dist/`. Tests use Vitest (`npm test`).

```
src/
  cube/        last-layer model, colours, the small cube simulator for personal algorithms
  lib/         input parsing, dealing and judging cases, stats, settings, storage
  sync/        optional Google sync (Firebase), loaded only when configured
  components/  React UI: the trainer, stats, settings, cube drawings
```

## The last-layer model (`src/cube/pll.ts`)

A PLL state is a permutation of the 4 last-layer corners and 4 edges (orientation is always
solved). Slots are numbered by side, clockwise from above: edges `0 UF, 1 UL, 2 UB, 3 UR`;
corner `d` sits between sides `d` and `d+1` (`0 UFL, 1 UBL, 2 UBR, 3 UFR`). `cp[i]` / `ep[i]`
hold the home slot of the piece in slot `i`, relative to the first two layers.

The 21 cases are hard-coded as the exact state each reference algorithm solves. Every one of
the 288 last-layer states is a case plus two numbers: `makeState(exact, x, y)` is the state
that needs pre-AUF `U^x`, then the algorithm, then `U^y`. So a shown state's answer is read
straight back from those numbers (`aufPairs`). Symmetric cases have several valid pairs: 2
for E and Z, 4 for H and the N perms.

`normalize` turns the whole layer so the fewest pieces move (G perms keep their block still);
that's only used for drawing diagrams with arrows.

## Personal algorithms (`src/cube/sim.ts`, `src/cube/algs.ts`)

The AUF after an algorithm depends on that algorithm (some G, J and R algs finish with the
layer turned), so a user's own algorithms are simulated: a 54-sticker cube applies the
inverse algorithm to a solved cube and reads off the last layer (`exactStateOf`). That gives
the case, the angle it starts from and how it ends, in one exact state. A test checks the
hard-coded table against this simulation for all 21 reference algorithms.

With several algorithms for a case, the union of their pre-AUF / AUF pairs is accepted.

## Recognition groups (`src/cube/recognition.ts`)

What the two visible sides show is a "view": 6 stickers (left face a b c, right face d e f;
c and d are the front corner), kept as colours relative to each other. All 288 states give 71
distinct views, and each view belongs to exactly one case, which is what makes two-sided
recognition possible.

Views are sorted into 9 groups (full bar, double lights, lights + bar, lone lights, double
bars, outside bar, inside bar, bookends, nothing). Each group has an ordered list of rules;
the first that matches names the case. Groups with a side (lights on the left / right, ...)
have their rules written for the left and mirrored for the right, which turns each case into
its mirror (Ga <-> Gc, ...). `recognition.test.ts` checks every view against the rules.

Targeted mode and practising selected groups deal views rather than cases (plain random mode
deals a case, then any angle of it). Each answer records its view (`v`), so targeted mode can
weight each view by how it has gone.

## Answers (`src/lib/input.ts`, `src/lib/trial.ts`)

Typed text is `[pre-AUF] case [AUF]`. The parser builds the list of every valid answer for
the current options (at most 6 × 21 × 6 strings) and looks the input up in it, which makes
ambiguity easy to handle: only F perm next to `f` keys can be read two ways, and then any
reading that is correct counts. An answer that could still grow (`ja` might become `j aa`)
waits a short grace period before submitting, timed from its last key.

With full name mode off, the answer is just the case's letter and AUFs are off.

Judging (`judge`): the case (or letter) must match; a typed pre-AUF must be one of the valid pre-AUFs;
a typed AUF must match the pre-AUF it goes with, or, when only the AUF is typed, the one for
the shortest pre-AUF.

## Timing (`src/components/Trainer.tsx`)

The clock starts on the animation frame where the case is painted and stops at the
keystroke's own `event.timeStamp`, so render and grace delays aren't counted. Pausing stores
the elapsed time and hides the case; resuming re-shows it and continues from there.

## Targeted mode (`src/lib/stats.ts`)

Each view (a case seen from one angle) gets a recency-weighted average of its recognition
time (a miss counts as a slow penalty time, a very slow correct answer is capped). The chance
of dealing a view is proportional to `(score / median score) ^ focus`, with a bonus for views
seen fewer than 3 times and a small floor so every view still comes up. Unseen views count as
hard. Answers recorded before views were saved (no `v`) don't count towards any view.

## Storage and sync (`src/lib/storage.ts`, `src/sync/`)

Settings, answers and notes live in `localStorage` (answers capped at 30,000, about 70 bytes
each). Export files are JSON `{ app, version, settings?, notes?, attempts? }` (notes go with the
settings); older versions are migrated
when read. The one exception is the phone and tablet notice (`src/lib/device.ts`): once it's
dismissed, that's kept in `sessionStorage`, so the notice comes back only in a new tab.

Google sync stores one Firestore document per user (`users/{uid}`): the settings (one copy for
computers, one for phones and tablets), answers and notes as gzipped JSON plus timestamps. Each sync runs in a transaction that merges the
browser's copy with the cloud copy (`mergeSnapshots`):

- answers from both sides are combined, duplicates dropped;
- the most recently changed settings win;
- notes (`src/lib/notes.ts`) are shared by every device and merged case by case, the newer
  edit of each note winning (a cleared note keeps its time, so clearing it syncs too);
- clearing or replacing stats records `resetAt`, and older answers from the other side are
  dropped unless they're in the copy that did it.

`firestore.rules` restricts each document to its owner. Setup is in
[google-sync-setup.md](google-sync-setup.md).
