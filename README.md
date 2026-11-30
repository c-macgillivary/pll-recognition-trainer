# PLL Recognition Trainer

Practise recognising PLL cases from two sides. Type the case on your keyboard, optionally
with the AUF, and get timed. Your stats show what's slow, and targeted practice drills it.

## Getting started

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:5173> and press **Space**.

## Training

Type the case name (`aa`, `gd`, `v`…); it's checked as soon as it's complete. Turn off
**Full name mode** (Settings → Input) to type just the letter instead: `g` for any G perm, `j`
for either J.

| Key | |
| --- | --- |
| Letters | The case |
| `f` / `j` | AUF: `f` = U', `j` = U, double tap (or `k`) = U2 |
| `Space` / `Enter` | Start, continue, or submit |
| `Enter` on an empty answer | Don't know |
| `Esc` | Pause |
| `m` after a wrong answer | It was a misclick |
| `Shift` `N` after a miss | Write in your notes for the case (`Esc` to leave) |
| `1` / `2` / `3` | Train / Stats / Settings |
| `` ` `` | Switch Random / Targeted |
| `[` / `]` | Previous / next section (Settings) or AUF filter (Stats) |
| `?` | List every shortcut |

**AUF** (optional, in Settings → Input, with full names on):

- **Pre-AUF**: the U turn before your algorithm, typed before the name: `j ga`
- **AUF**: the U turn after your algorithm, typed after the name, then `Space`: `ga f`
- Both together: `j ga f`

After a miss you see the hidden sides, the answer, and the recognition rule for what you saw.
If you hit the wrong key by accident, press `m` or tap **Misclick**. It then counts as a correct
answer with the time you took, or is left out of your stats (Settings → Input).

## Other features

- **On-screen buttons**: tap the case instead of typing it, optionally with pictures (on by
  default on phones and tablets; no AUFs while they're on)
- **Targeted practice**: deals the cases you're slow at or miss more often, tracking each case from
  every angle
- **Recognition groups**: practise only cases that look a certain way from the front two
  sides (bookends, double bars, lone lights…)
- **Sessions**: set a number of cases and get a summary at the end; `0` is endless
- **Your algorithms**: enter the algs you use, and the AUF answers match them
- **Notes**: write your own recognition cue for a case right after missing it; it comes back
  every time you miss that case (shared across devices with Google sync, and in backups)
- **Cube picture**: your colour scheme, cross colour(s), cube angle, and an option to move and
  turn the cube for each case, like a real solve (you choose how much)
- **Stats**: per case and per group, averages and your most common mix-ups
- **Backups**: export and import your settings and stats
- **Google sync**: optional, to keep everything in sync across devices
  ([setup](docs/google-sync-setup.md))

Your data is saved in your browser. It stays after closing the tab, but not in private windows.

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/c-macgillivary/pll-recognition-trainer/issues/new/choose),
or use **Settings → Feedback** in the app.

## Development

```bash
npm test        # unit tests
npm run build   # type-check and build to dist/
```

How the code works: [docs/architecture.md](docs/architecture.md).

## License

[MIT](LICENSE)
