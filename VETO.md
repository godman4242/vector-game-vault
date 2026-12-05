# Veto register — things deliberately NOT done to this archive

Recorded so nobody re-litigates them later, and so a future reader can tell
"unfinished" apart from "decided".

| Date | Tempting change | Why it was refused |
|---|---|---|
| 2026-12-05 | Patch the intro/legal gate so the "PRESS ANY KEY" screen is skipped | A keypress already clears it. Patching a gate that does not block is churn, and it edits the record. |
| 2026-12-05 | Minify/beautify `game/level.js` in place | Would break the hashes and the museum rule. `source-readable/` exists for readability; `game/` stays exact. |
| 2026-12-05 | Remove the dead analytics calls from `game/` | They fail harmlessly and they are evidence of how the build was wired. Record, not repair. |
| 2026-12-05 | Rename files to a tidy structure | Paths ARE the game's URL space. Renaming breaks serving. |
| 2026-12-05 | Hand this repo to the clean-room author as their reference | Reading the original source then writing "your own" is not clean-room. Only a written behavioural spec may cross. |
| 2026-12-05 | Make the repo public | It is a verbatim copy of a live commercial game. Private, permanently. |
