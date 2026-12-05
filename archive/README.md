# archive/ — historical records, not used to run anything

## `MANIFEST.sha256.802-file-capture`

The hash manifest from the **first, incomplete capture** (802 files). It is kept deliberately:

- it is the only surviving record of **which files the first pass missed**
- its 868 hashes still verify against those 802 files
- comparing it with the current `manifest-sha256.txt` (1,596 files) shows exactly what the
  second pass recovered — 794 files, including every level past the first few

Do not "clean this up". It is evidence of the bug that was found and fixed.
