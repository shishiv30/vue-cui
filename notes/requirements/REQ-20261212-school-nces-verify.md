# REQ-20261212: verify school data against NCES

Status: done (2026-12-12)

## Goal

Check `data/schools/<st>.csv` against official NCES files and merge into one final dataset.

## Decisions (user)

- Closed in NCES: keep row, add `nces_status`.
- Address and coords: NCES wins.
- Name: NCES wins on real renames; ours kept when only format differs.
- Grades, level, mode: keep ours (samples favored ours).
- Id: keep our `id`; NCES id in `nces_id`.
- New columns: `locale`, `teachers`, `student_teacher_ratio` (public only).

## Result

157,684 rows (+6,173). Name/address/coord diffs 0. Remaining diffs are intended. Samples: `data/schools-diff/samples.md` (git-ignored).

## Open

- NCES all-caps text is title-cased: "Po Box", "Mcdonough".
- 757 NCES schools skipped (no coords yet); territories as/gu/mp/vi not merged.
