# BEHAVIOURAL SPEC — Vector (Nekki)

**This file is the ONLY thing that may cross from the archive to the clean-room rewrite.**
It describes what the game *does*, in plain language and measured numbers. No code, no identifiers,
no file names, no data structures from the original implementation.

> **If you are the clean-room author: do not open `game/` or `source-readable/`.**
> Reading the original source first makes your work a derivative, not a clean-room rewrite.
> Everything you need is here or in `MECHANICS-DATA.md`.

Every number here is **measured from the archive**, and the method is named where it matters.
Where something is an inference rather than a measurement, it says so explicitly.

---

## 1. What kind of game this is

A 2D side-scrolling **parkour runner**, fixed side camera, automatic forward motion. The player
cannot control speed — only **what** to do and **when**.

Loop: **run → read the obstacle → choose the move → land → score → repeat.**

Failure is not death. A collision costs speed and breaks the combo; the player keeps moving. The
pressure is rhythm and precision, not a life bar.

Measured from the shipped level catalogue (209 levels): median **8 bonuses, 18 coins, 3 named
tricks** per level, over **49 platforms**. Late levels reach 53 bonuses and 197 platforms.

---

## 2. Controls — the real input surface

Measured from the game's own input tables: the running context binds exactly **five** controls.

| Control | Action |
|---|---|
| **Trick** (jump) | Jump / launch / trick trigger |
| **Up** | Climb, vault-up, wall launch |
| **Right** | Right-side variant |
| **Down** | Slide / crouch / fast-fall |
| **Left** | Left-side variant |

Keyboard: `W A S D` or arrows. Touch: upper-half tap = jump, lower-half = slide, swipe = direction.

**Design point that must be preserved:** left/right do **not** steer. Forward motion is always
rightward. The direction keys select which *side* of an obstacle you approach and which *variant*
plays. Making them steer destroys the game.

---

## 3. Architecture — movement contexts dispatching through detectors

This is the single most important structural decision, and worth copying.

**Measured:** the character is not a pile of `if` statements. It is **13 named movement contexts**,
each with its own key bindings and its own pool of moves:

`Run` · `Stand` · `StandFail` · `Gadgets` · `RunWithoutActions` · `FlyUp` · `LandVelocity` ·
`LandVelocityWallRun` · `BikeMove` · `BikeMoveSlopeUp` · `BikeMoveWithoutActions` · `BikeFastMove` ·
`BikeFastMoveWithoutActions`

Two things are worth noticing in that list:

1. **Landings are split by velocity**, separately for wall-run landings. Landing is not one state —
   a hard landing and a soft landing are different contexts with different move pools. That is where
   the weight comes from.
2. **There is a whole second family for a bike.** Mounted movement is a parallel context tree, not a
   flag on the runner. If the rewrite skips vehicles, this costs nothing; if it adds them, copy the
   pattern rather than special-casing.

### Moves are chosen by MEASURING GEOMETRY, not by obstacle type

This is the key insight and the thing most likely to be got wrong.

The game never asks *"what kind of obstacle is this?"* — there is no obstacle-type enum driving
animation choice. Instead, when a control is pressed, a **sensor** is cast and its **measurements**
select the move.

**Measured:** move selection runs through **four event classes**, and there are only four:

| Event class | Detector sets | Meaning |
|---|---|---|
| **Horizontal probe** | 10 | something is ahead on the ground plane |
| **Vertical probe** | 7 | something above/below |
| **Collision** | 6 | contact already happened |
| **Area trigger** | 2 | the player is standing inside a region |

**The six measurements** those probes produce, with how often the shipped data uses them:

| Measurement | Uses | What it is |
|---|---|---|
| **Delta Y** | 107 | height difference to the sensed surface |
| **Velocity X** | 80 | current horizontal speed |
| **Velocity Y** | 79 | current vertical speed |
| **Width** | 64 | horizontal extent of what was sensed |
| **Height** | 54 | vertical extent |
| **Delta X** | 10 | horizontal distance to it |

A rule then says: "if velocity-Y is above 1.0 and the height delta is under 30, play this move."
That single rule is *why the character runs forward on stairs, slopes and flat ground with no
special-casing.*

**Rule attributes** seen in the data, in frequency order: `sides` (105 — which side the geometry is
on), vertical slope of the surface (77 — vertical slope), a safe-landing vertical allowance (53 — a safe vertical landing allowance), `cc` (47 —
condition combination), `trig` (30 — trigger name), horizontal slope of the surface (12).

**Why this matters for a rewrite:** if you model obstacles as typed objects with a switch statement,
you will need a new type for every variation and the game will feel brittle. If you model them as
geometry you *measure*, 15 moves cover everything the original's 130 entries cover. Copy the
measurement model, not the move list.

- Some detectors run **on press**, some **every frame** while held. Continuous detection is what
  lets a single held control produce a different move as the ground changes under the player.
- Each candidate move carries a **priority**, so ties resolve deterministically rather than by
  insertion order.
- A move's **frame count** is its duration.

**Measured:** 130 move entries across the move pools. Durations run **2 to 44 frames**, median **10**
— at 60 Hz that is roughly **33 ms to 730 ms, median about 167 ms**. (The archive stores durations in
frames, not milliseconds, so treat that conversion as an inference, not a reading.)

### Committed moves cannot be cancelled

Long moves lock input until they finish. This is what gives decisions weight — you cannot mash out
of a bad call. Blending states smoothly instead of switching discretely is the most common
reimplementation bug: **the animation blends, the state does not.**

---

## 4. Timing — the feel

Each obstacle has a **clear window** and a **perfect window** inside it.

- Too early → the move finishes before the obstacle. Collision. No trick.
- Inside clear window → obstacle cleared, trick at base value.
- Inside perfect window → maximum value, fastest animation variant.
- Too late → collision, speed loss, combo reset.

**The window is anchored to the obstacle reaching the player**, not to a fixed timer. A slower
approach therefore gives a longer wall-clock window at the same difficulty — which is what keeps the
game fair on slow devices. This is not optional.

*Inference, labelled:* the perfect band sits in roughly the middle half of the clear window. The
archive exposes move durations but not the window widths, which are computed at runtime from speed
and obstacle geometry. Tune this by feel against a running build; do not trust a number from here.

---

## 5. Move families

Measured: **87 unlockable tricks** plus the supporting move entries, clustering into five
obstacle-answering families:

| Family | Answers |
|---|---|
| **Jump** | a low gap or low bar |
| **Vault** | a waist-high solid (railing, bench, car roof) |
| **Slide** | a high bar with clearance underneath |
| **Wall run / wall slide** | a vertical surface beside the path |
| **Aerial trick** | open air after a launch |

Direction keys select the variant within a family.

**A rewriter does not need 130 move entries.** 12–20 well-tuned moves covering the five families
reproduces the feel. The rest is content volume. Spend the effort on windows and landing weight, not
on move count.

**Chaining:** a move may chain into another without touching ground. A chain is a **combo** and
multiplies trick score; it breaks on collision, on dropped input, or on landing with no input.

---

## 6. Scoring

Three independent per-level axes, tracked separately because they reward different behaviour:

| Axis | Earned by | Rewards |
|---|---|---|
| **Bonuses** | the level's designated bonus pickups | exploration, route choice |
| **Tricks** | landing a named move on its intended obstacle | execution |
| **Coins** | loose coins along the path | thoroughness |

Completing all three usually needs three different routes through the same level. **That is the
replay hook and it is deliberate** — do not merge the axes into one score.

Combo multiplier: consecutive tricks multiply trick value, resetting on collision. Keep the cap low
(single digits) — it rewards clean play without becoming a score-chase.

---

## 7. Levels and progression — measured

| | |
|---|---|
| Playable levels | **209** |
| Districts | **4** — Downtown (34), Construction (32), Tech Park (32), Events (111) |
| Modes | STORY 67 · EVENT 111 · BONUS 27 · HUNTER 2 · HUNTERMOD 1 · SECRET 1 |
| Platforms per level | median 49, max 197 |
| Objects per level | median 835, max 2,069 |

Each level **declares which tricks it teaches**, and the game will not open a level until its trick
is unlocked.

**Copy this:** progression and teaching are one system, not two. The difficulty curve is authored in
the level data rather than left to emerge.

Restart is **instant, unprompted, penalty-free**. That is a mechanic, not a convenience: a two-second
retry loop is what makes a 90-second level replayable twenty times.

---

## 8. Presentation — what makes it feel good rather than merely work

The parts a functionally-correct rewrite usually gets wrong:

1. **Camera lag and lead.** The camera trails slightly and leads slightly. No lag feels rigid; no
   lead means the player cannot see what is coming.
2. **Visible speed.** Foreground parallax, motion blur, a widening field of view at speed.
3. **Landing weight.** Every landing has a compression frame and a dust puff. A landing without
   weight reads as a bug.
4. **Audio is the timing cue.** Sound confirms the perfect window *before* the score changes. Audio
   and input must be tight or the game feels unfair.
5. **The character never stops dead.** Even on failure, momentum carries briefly. Stopping instantly
   is the one thing that kills flow.

---

## 9. Scope guidance

**Minimum to feel like the original:** the five-control surface · movement contexts with detectors
and committed moves · clear + perfect windows · three-axis scoring and combo · instant restart · one
district (15–20 levels) with trick-gating · the five presentation details in section 8.

**Deliberately out of scope:** 130 move entries · seasonal event skins (111 of 209 levels are
events — reskins, not new geometry) · clip recorder and social sharing · accounts, leaderboards,
cloud saves · harder mode (a parameter change on the same courses) · vehicles.

**Where to spend effort:** timing windows and landing weight. A rewrite with every move but flat
landings will be worse than one with 15 moves that feels right.

---

## 10. What this spec deliberately excludes

No code, variable names, function names, or file names. No serialisation formats, engine
architecture internals, or asset dimensions. No implementation detail of how obstacles or levels are
stored.

`MECHANICS-DATA.md` carries the measured numbers so the rewrite can be tuned against reality.
Numbers are facts about behaviour; they are not expressions of the original's code.

---

## 11. State of the code you are NOT being given (and why it matters)

If someone hands you the archive anyway, know what you are getting:

- **It is the shipped build, minified.** 95.5% of declared identifiers are one or two characters.
  No source maps exist — the original names were destroyed by the build and were never published.
- **The readable copy is a reformat, not a deobfuscation.** Identical code, line breaks inserted.
- **Everything behavioural is still legible**: 17,295 string literals, 3,671 property names, all 209
  level files, all 271 tuning tables, all assets.

The reason this matters for you: **the archive is excellent as a data reference and poor as a code
reference.** Use the numbers in `MECHANICS-DATA.md` — which came from the *data files*, not the code,
and are fully trustworthy — rather than trying to reconstruct logic from mangled JavaScript.

This is also why a clean-room rewrite is the right call rather than a de-minification effort: the
information needed to recover the original isn't in the files, so any attempt to "restore" it would
be invention wearing the costume of recovery.
