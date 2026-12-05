# Vector — complete archive & offline edition

This is the complete Vector (Nekki) preservation archive: the full playable game, all of its
JavaScript as readable source, and everything needed to rebuild the install from scratch without
touching the internet. It exists so this game can still be played and studied if it ever disappears.

> ## The museum rule — read this before changing anything
>
> **A museum does not repaint the painting.** This archive is a *record*, not a workspace.
>
> - **Do not edit the game.** `game/` is byte-identical to what Nekki serves, and
>   `manifest-sha256.txt` proves it. If a file in `game/` differs from its hash, it is broken, not improved.
> - **Do not "fix" or modernise the readable source.** `readable build/` is the same code with
>   whitespace — nothing was renamed, rewritten or refactored, and nothing should be.
> - **Do not clean up the junk.** The dead analytics endpoints, the unused modules, the odd duplicated
>   data tables — they are evidence of how the thing was actually built. Keep them.
> - **Add, never overwrite.** Notes, analysis, new findings go in new files beside the record.
>
> If you want to *change* the game, that is a different artefact with a different name. See
> **Clean-room** below.

---







## ▶ PLAY THE GAME — start here

**Terminal, one command. You need Git and Python 3 (already on macOS and Linux).**

```bash
git clone https://github.com/godman4242/vector-game-vault.git
cd vector-game-vault
python3 play.py
```

Your browser opens at `http://127.0.0.1:8080/game/`. **Nothing downloads** — the game is already in
this repo. Ctrl-C stops it; run it again any time, forever, with no network.

**No Git?** Green **Code** button → **Download ZIP** → unzip → open a terminal in the folder →
`python3 play.py`.

**If the clone says "repository not found"**, the repo is private — ask Kheshav to add you as a
collaborator.

### What you should see

Loading bar → **"PRESS ANY KEY"** → press any key → `Press a key: Jump — W or ↑` → **Space** twice →
**LEVEL 1-1** with TIME / BONUSES / TRICKS / COINS.

### Play the decompiled engine

The `decompiled/` and `decompiled-named/` trees are readable copies of the engine, not used by the
launcher by default. To run the game on the **readable, renamed** engine instead:

```bash
cp decompiled-named/*.js game/
python3 play.py
```

Verified: with all 67 decompiled modules swapped in, the game reaches **LEVEL 1-1 with zero
JavaScript errors**. `git checkout game/` puts the originals back.

---

---

## Visibility

Currently **PUBLIC at Kheshav's direction** so Mohammad can fork it; it goes private again
afterwards. Nothing here was published by the agent — the flip is Kheshav's call, both ways.

## This is the only repo

Earlier there were three (`vector-game-reference`, `vector-revival`, `vector-game-vault`). They are
merged into **this one**. Nothing is missing:

| Was | Now here as | Unique content absorbed |
|---|---|---|
| `vector-game-reference` | `game/` (superset) + `mirror-web.mjs` | the capture tool |
| `vector-revival` | `play.py`, manifests, `docs/` + `LICENSE` | the licence file |
| `vector-game-vault` | everything else | — |

`game/` here holds **1,596 files vs the old reference's 802** — a strict superset, verified file by
file (0 files existed only in the reference).

**On the word "revival":** nothing was revived. The game is alive and being sold; this is a
**preservation archive plus an offline player**, not a resurrection. That is why the repo is called
a vault.

## What is in here

| Path | What it is |
|---|---|
| `game/` | **1,596 files, 66 MB** — the complete game: all 209 playable levels, 673 images (622 WebP + 51 SVG), 547 audio tracks, 66 JS modules |
| `readable build/` | All 66 JavaScript modules, formatted as readable source (**not** decompiled — see below) |
| `manifest.txt` | The 1,596 file paths, generated from the game's own indexes |
| `manifest-sha256.txt` | SHA-256 of all 1,596 files — the integrity proof |
| `build-manifest.py` | How the manifest was derived (run it to regenerate) |
| `play.py` | Zero-dependency launcher: static server + MIME types + COOP/COEP |
| `docs/ARCHITECTURE.md` | How the game is built, measured from the real files |
| `docs/CAPTURE-NOTES.md` | The capture method, the traps, and the numbers |
| **`docs/SPEC-for-clean-room.md`** | **The behavioural spec — the ONLY thing that may cross to the rewrite** |
| **`docs/MECHANICS-DATA.md`** | **Every measured number a rewriter needs, no code** |

### On "decompiled code"

Worth stating plainly, because it matters for a clean-room rewrite:

**Vector was not decompiled, because it did not need to be.** It ships plain ES modules — readable
JavaScript, just formatted as very long lines. `readable build/` is the **same code with line breaks
added**. Nothing was reconstructed, renamed or inferred.

That makes it *better* as a reference than a decompile (a decompiler guesses; this is the actual
source the studio wrote), and it makes the clean-room picture unambiguous — see below.

---

## Clean-room: what Mohammad is doing, and what it means here

A clean-room rewrite produces a **new game** that behaves like this one, written from scratch by
someone who has not copied its code. The museum rule protects this archive; a clean room protects
the new work. They have to be kept apart or the new work inherits the old work's legal status.

**The split, concretely:**

| | This vault | The clean-room repo |
|---|---|---|
| Contains | Nekki's files, verbatim | **Zero** of Nekki's files |
| Code | The original, unchanged | Written fresh, from a written spec |
| Assets | Nekki's art and audio | New art and audio, or none |
| Visibility | **Private, forever** | Can be public |
| Purpose | Preserve what exists | Build something new |

**The rule that makes it clean:** the person writing the new code works from a **written description
of behaviour**, not from `readable build/`. Reading the original source and then writing "your own"
version is not clean-room — it is copying with extra steps, and it will not survive scrutiny.

So the practical order is:

1. Someone studies `readable build/` and writes a **spec** in plain language — mechanics, numbers,
   level layouts, control feel. No code, no identifiers, no structure copied.
2. That spec is handed to the person writing the clean-room version.
3. They write it without ever opening this repo.

**Do not** hand this vault to the person doing the clean-room rewrite and call it clean. It will not
be, and it will be obvious.

### ✅ What you CAN hand over

`docs/SPEC-for-clean-room.md` and `docs/MECHANICS-DATA.md`. Both were written *from* this archive and
contain **no code, no identifiers, no file names and no data structures** — only described behaviour
and measured numbers (209 levels, 130 move entries, six geometry measurements, the level-content
budgets).

Hand those two files to the clean-room author. Keep this repo closed to them. That is what makes the
rewrite clean, and it is the only thing that does.

---

## Verify the archive is intact

```bash
shasum -a 256 -c manifest-sha256.txt
```

Every line `OK` = byte-identical to the capture. **This is the museum rule in executable form.** A
failing line means the record was altered.

---

## Provenance

| | |
|---|---|
| Source | `https://vector.game/` — the official live build, read-only |
| Completeness | every asset named by the game's own indexes: 209/209 levels, 63/63 tricks, all items, all audio |
| Captured | 2026-12-05 |
| Method | static mirror + runtime completeness pass (see `docs/CAPTURE-NOTES.md`) |
| Authentication | none. No account, no cookies, no tokens |
| Files modified on Nekki's servers | **none** |
| Game code patched | **none** — the build already whitelists localhost |

**Vector is © Nekki Limited, all rights reserved.** This archive is an unofficial preservation copy
held privately. It is not affiliated with, endorsed by, or supported by Nekki, and it is not a
substitute for a licence. If Nekki asks for it to be removed, it comes down.

Official free-to-play version: **https://vector.game/** — if you enjoy it, play it there and support
the studio.

---
## ⚠️ What this code is NOT

**This is the shipped build, not the author's source.** Measured: **95.5% of declared names are
1–2 characters** (`a`, `b`, `e`, `t`) — the build is **minified**, which mangles every name a
human would recognise. **No source maps exist** (checked: 404 on the live origin).

The `readable build/` folder is the **same code with line breaks inserted** — verified
byte-identical after stripping whitespace. It is *not* deobfuscated, and no tool can fully
recover original names: that information was destroyed by the minifier and never shipped.

**What survives and IS usable:**
- **17,295 string literals** — engine and audio event names like `pickupFlash`, `sineOut`
- **3,671 readable property names** across the engine
- **All 209 level files** — fully readable JSON geometry
- **271 JSON data files** — every tuning table, readable
- **673 images + 547 audio files** — the complete asset set

**What does not:** local variable and function names. Reading this code is possible but slow;
it is a reverse-engineering job, not a code review.

---


