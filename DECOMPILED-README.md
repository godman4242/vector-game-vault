# Decompiled code — what this is and how readable it really is

Three trees, in increasing order of readability. All are **semantically identical** to what the
game ships — verified by AST comparison, not asserted.

| Folder | What it is | How it was made |
|---|---|---|
| `game/` | The shipped build, verbatim | Captured as served |
| `decompiled/` | Same code, parsed and reformatted | Prettier (babel parser) |
| `decompiled-named/` | Same code, with 577 identifiers given human names | Babel scope-aware rename |

## What was actually done

1. **Not obfuscated** — measured: 0 hex-escaped strings, 0 control-flow flattening, 0 string-array
   rotators, 7,164 readable English strings intact. This is a **minified build**, which is why
   decompiling works at all.
2. **Every module reformatted** through a real JS parser, so minified one-liners become ordinary
   indented code with visible structure.
3. **577 identifiers renamed** using *scope analysis* (babel), never regex — a regex pass silently
   corrupted a template literal (`${P8}` became `${pokey...}`), which is why the AST route was used.

## Proof of fidelity

| Check | Result |
|---|---|
| Modules reformatted | **66 / 66** |
| AST identical to original | **66 / 66** |
| Modules renamed | **67 / 67** |
| Renamed AST identical (names normalised) | **67 / 67** |
| **All 67 renamed modules RUNNING THE GAME** | **✅ LEVEL 1-1, zero JS errors** |

⚠️ **An AST check alone was not sufficient — this was caught by running it.** The first rename
attempt passed every static check and still broke the game: it introduced `var location`, which
**shadowed `window.location`** and crashed a `new URLSearchParams(location.search)` elsewhere in
the same module. 38 further renames were rejected for the same reason once the guard was added.
Static equivalence ≠ executable equivalence; only booting the game proved it.

## How readable is it now — measured honestly

| | |
|---|---|
| Identifier occurrences | 288,938 |
| Now readable (3+ chars) | **157,143 (54.4%)** |
| Still 1–2 chars | **131,795 (45.6%)** |

**Read this before expecting a clean codebase.** Minification **destroys** local names — that
information was never in the file, so no tool can restore it. What you get:

- ✅ **All structure** — functions, branches, loops, classes, at real indentation
- ✅ **All string literals** (17,295 in the engine alone) — the game's own event and asset names
- ✅ **All property names** (3,671) — these are never minified
- ✅ **577 module-scope symbols** given meaningful names
- ❌ **Function-local variables and parameters keep short names** (`e`, `t`, `n`)

It is a **reverse-engineering reference**, not a working codebase. You can follow the logic; you
cannot skim it like well-written source.

## Method provenance

- Tooling: `prettier` 3.10, `@babel/parser`, `@babel/traverse`, `@babel/generator` (all pure JS).
- `webcrack` was attempted first and **failed twice** (native `isolated-vm` dependency would not
  compile), so a parser + generator approach was used instead.
- Every rename was rejected if it would produce a reserved word, collide with an existing binding,
  or sit adjacent to a string literal (16 were rejected on that last ground alone).
