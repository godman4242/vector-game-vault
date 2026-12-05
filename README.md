# Vector — complete game archive & offline player

The complete Vector (Nekki) archive: the full playable game, all of its JavaScript, and everything
needed to run it on your own machine without a network connection.

- **1,596 game files / 66 MB** — every level, every image, every sound
- **All 66 JavaScript modules** that ship with the game
- **Runs offline** — a local static server is all it needs
- **No accounts, no tokens, no patching** — the build already accepts localhost

Nekki's live version: <https://vector.game/>. If you enjoy it, play it there and support the studio.

---

## ▶ Play it

You need **Git** and **Python 3**. Nothing else — no npm, no build step, no dependencies.

```bash
git clone https://github.com/godman4242/vector-game-vault.git
cd vector-game-vault
python3 play.py
```

Your browser opens at `http://127.0.0.1:8080/game/`. **Nothing downloads** — the game is already in
the repo. `Ctrl-C` stops it.

**No Git?** Green **Code** button → **Download ZIP** → unzip → open a terminal in the folder →
`python3 play.py`.

### What you should see

Loading bar → **"PRESS ANY KEY"** → press any key → `Press a key: Jump — W or ↑` → **Space** twice →
**LEVEL 1-1** with TIME / BONUSES / TRICKS / COINS.

Verified: with every external host blocked at the DNS level, the game still boots and the in-level
clock advances.

---

## What is in the repo

| Path | What it is |
|---|---|
| `game/` | **1,596 files, 66 MB** — the complete game: 209 levels, 622 WebP + 51 SVG images, 547 audio files, 66 JS modules, 271 JSON data tables |
| `source-readable/` | The 66 JS modules, reformatted with line breaks so they can be read |
| `decompiled/` | The same 66 modules, parsed and reprinted by a real JavaScript parser (prettier/babel) — the most readable structural view |
| `decompiled-named/` | The above, plus **571 identifiers** given human-readable names by scope analysis |
| `manifest.txt` | The 1,596 file paths, derived from the game's own indexes |
| `manifest-sha256.txt` | SHA-256 of all 1,596 files — the integrity record |
| `build-manifest.py` | How the manifest was derived; run it to regenerate |
| `play.py` | The launcher: a zero-dependency static server with the right MIME types |
| `mirror-web.mjs` | The capture tool used to mirror a site (`crawl` / `verify` / `serve`) |
| `docs/ARCHITECTURE.md` | How the game is built, measured from the real files |
| `docs/CAPTURE-NOTES.md` | The capture method, the traps, and the numbers |
| `docs/GAME-DESIGN-SPEC.md` | A behavioural description — mechanics, numbers, no code |
| `docs/MECHANICS-DATA.md` | Every measured number, no code |
| `archive/` | A historical record of the first, incomplete capture |

---

## About the code — read this before diving in

**The JavaScript is a minified build, not the studio's source.** This matters a lot if you plan to
read it.

Measured from the shipped files:

| | |
|---|---|
| Declared names that are 1–2 characters (`a`, `b`, `e`) | **95.0%** |
| Source maps published | **none** — 404 on the origin |
| Hex-escaped strings | 0 |
| Control-flow flattening | 0 |
| String-array rotation | 0 |

So it is **minification, not obfuscation**. That distinction is the good news: the structure is
intact, only the names were shortened. It is why the three readable trees can recover real control
flow rather than noise.

### The three readable trees

| Tree | What was done |
|---|---|
| `source-readable/` | Whitespace only. Same code, broken into lines. Nothing renamed. |
| `decompiled/` | Parsed by a real JS parser and reprinted. Structure is explicit; 66/66 modules verified **AST-identical** to the original. |
| `decompiled-named/` | The above plus 571 identifiers renamed using **scope analysis** (Babel), never regex. 67/67 modules verified AST-identical with names normalised. |

**Do not assume `decompiled/` and `source-readable/` hold the same thing.** They are different
formatting runs and differ file by file; `decompiled/` is the more structural view.

### What you can and cannot recover

✅ **Recoverable**

- All control flow — functions, branches, loops, classes, at real indentation
- **17,295 string literals** in the engine alone (event names like `pickupFlash`, `sineOut`)
- **3,671 readable property names** — property names are never minified
- All 209 level files — plain JSON geometry
- All 271 JSON tuning tables — every number
- 571 module-scope identifiers given human names

❌ **Not recoverable**

- **Every local variable and function name.** The minifier destroyed them and they were never
  published. No tool recovers them. 45.6% of identifier occurrences remain 1–2 characters.

It is a **reverse-engineering reference, not a working codebase.** You can follow the logic; you
cannot skim it like well-written source.

### Running the decompiled engine

`decompiled-named/` is not used by the launcher by default. To run the game on it instead:

```bash
cp decompiled-named/*.js game/
python3 play.py
```

Verified: with all 67 modules swapped in, the game reaches **LEVEL 1-1 with zero JavaScript errors**.
`git checkout game/` puts the originals back.

---

## Verify the archive

```bash
shasum -a 256 -c manifest-sha256.txt
```

Every line reads `OK` when the files are byte-identical to the capture. A failing line means a file
in `game/` has been altered.

If you intend to modify the game, do it in `decompiled-named/`, not in `game/` — `game/` is the
reference copy and the hashes are what prove it is intact.

---

## Provenance

| | |
|---|---|
| Source | `https://vector.game/` — the official live build, read only |
| Completeness | every asset named by the game's own indexes: 209/209 levels, 63/63 tricks, all items, all audio |
| Captured | 2026-12-05 |
| Method | static mirror plus a runtime completeness pass (see `docs/CAPTURE-NOTES.md`) |
| Authentication | none — no account, no cookies, no tokens |
| Files modified on the origin | none |
| Game code patched | none — the build already recognises `localhost` |

**Vector is © Nekki Limited, all rights reserved.** This is an unofficial copy for personal study
and play. It is not affiliated with, endorsed by, or supported by Nekki, and it is not a substitute
for a licence.

---

## Two caveats worth knowing

**1. The game contacts the network at startup, but does not need to.** It tries to fetch
`vassets.nekki.com` (ad/portal configuration), PostHog analytics, and a Playgama ad SDK. All of them
are optional: with every external host blocked the game runs normally.

**2. One endpoint 404s.** `POST /api/auth/token` is not part of the offline copy. The game handles it
and plays on.
