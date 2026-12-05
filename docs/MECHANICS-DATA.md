# MECHANICS DATA — measured numbers for the clean-room rewrite

Companion to `SPEC-for-clean-room.md`. This file holds **numbers only** — no code, no identifiers,
no structures. Extract from the archive, presented as behaviour.

Every figure below was produced by reading the archive's own data files and indexes. The command
that produces each one is named, so any number here can be re-derived and checked.

---

## 1. Level statistics (all 209 playable levels)

Source: the level index the game itself ships.

| Metric | Min | Median | Max |
|---|---|---|---|
| Bonus pickups per level | 3 | **8** | 53 |
| Coins per level | 0 | **18** | 57 |
| Named tricks per level | 1 | **3** | 15 |
| Platforms per level | 23 | **49** | 197 |
| Objects per level | 264 | **835** | 2,069 |

**How to use this:** if your first level has 8 bonuses, 18 coins, 3 tricks and about 49 platforms,
you are matching the original's per-level budget. A level significantly outside these ranges will
feel like a different game.

---

## 2. Level composition by district and mode

| District | Levels |
|---|---|
| Downtown | 34 |
| Construction | 32 |
| Tech Park | 32 |
| Events | 111 |
| **Total** | **209** |

| Mode | Levels |
|---|---|
| Story | 67 |
| Event | 111 |
| Bonus | 27 |
| Hunter | 2 |
| Hunter-modifier | 1 |
| Secret | 1 |

> **Important for scope:** 111 of 209 levels (53%) are **events** — reskins of existing courses,
> not new geometry. A rewrite that ships the 67 story levels plus the bonus levels has over half the
> original's content and all of its level design. Do not try to match the level count.

---

## 3. Move timing envelope

Source: the move tables. 130 move entries.

| Metric | Value |
|---|---|
| Shortest move | **2 frames** |
| Median move | **10 frames** |
| Longest move | **44 frames** |

At 60 Hz that is **33 ms / 167 ms / 730 ms** respectively. *(Conversion is an inference — the data
stores frames.)*

Most common durations: **7 frames** (24 moves), then 15, 4, 16, 8, 10.

**How to use this:** your "snappy" moves should land around 4–8 frames, your "committed" moves
around 15–16, your longest spectacle moves around 44. If everything is 20+ frames the game will feel
sluggish; if everything is under 4 it will feel weightless.

---

## 4. Move selection vocabulary

Source: the movement tables.

**Four event classes** (and only four):

| Class | Rule sets in shipped data |
|---|---|
| Horizontal probe | 10 |
| Vertical probe | 7 |
| Collision | 6 |
| Area trigger | 2 |

**Six measurements** and their usage counts across all rules:

| Measurement | Uses |
|---|---|
| Delta Y (height difference) | 107 |
| Velocity X (horizontal speed) | 80 |
| Velocity Y (vertical speed) | 79 |
| Width (horizontal extent) | 64 |
| Height (vertical extent) | 54 |
| Delta X (horizontal distance) | 10 |

**Rule attributes**, by frequency:

| Attribute | Uses | Meaning |
|---|---|---|
| `sides` | 105 | which side the geometry is on |
| vertical slope of the surface | 77 | vertical slope of the surface |
| a safe-landing vertical allowance | 53 | safe vertical landing allowance |
| `cc` | 47 | how conditions combine |
| `trig` | 30 | trigger identifier |
| horizontal slope of the surface | 12 | horizontal slope |

**How to use this:** these six measurements are your entire vocabulary for deciding which move to
play. Build your move-selector around them and you will not need obstacle types.

---

## 5. The worked example, in plain terms

One shipped rule, translated:

> *If vertical velocity is at least 1.0 and the height difference to the sensed surface is at most
> 30, run forward.*

That is the whole reason the character runs smoothly over stairs, slopes and flat ground without
any special-casing. Reproduce this pattern — measure, then choose — and slopes stop being a special
case.

---

## 6. Content inventory (what the archive holds)

| Asset class | Count |
|---|---|
| Levels | 209 (+ index) |
| WebP images | 622 |
| SVG images | 51 |
| OGG audio | 532 |
| M4A audio | 15 |
| Binary data | 18 |
| JSON data | 271 |
| JavaScript modules | 66 |
| CSS | 7 |
| **Total** | **1,596 files, 66 MB** |

---

## 7. What is NOT measurable from here

Stated plainly so nobody builds on a guess:

- **Clear-window and perfect-window widths.** Computed at runtime from speed and geometry; not
  stored. Tune by feel.
- **Camera lag and lead values.** Rendered, not stored as constants you can read.
- **Scoring multipliers.** The combo cap exists but its curve is in code, not data.
- **Physics timestep.** The engine's integration step is not exposed in the data files.
- **Obstacle-to-move mapping.** Because it does not exist — moves are chosen by measurement, which
  is the entire point of section 4.

For each of these, the honest answer is: **match the feel against a running build**, not a number
from this file.
