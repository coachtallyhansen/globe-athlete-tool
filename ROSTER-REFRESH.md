# Roster refresh: required checks on every upload

Trigger: a new FinalForms current-year roster export provided in the Athlete Training Program project. Run this workflow every time, even if the user just says "here is the current roster". No scheduled monitor or independent ingestion service is installed.

## 1. Roster
- Import only current-year GHS 9–12 registrations from `Sports`. Exclude HDMS and non-athlete registrations; preserve historical training rows and previously verified stable profile IDs. Keep current athletes without a training row as directory-only, not ranked with a fabricated score.
- Match verified name, class year, and gender; apply only established aliases. Flag new, duplicate or ambiguous identities. Deduplicate the same sport in the same season (for example, boys/girls Wrestling registration duplication) but permit Cheer in both Fall and Winter. Display every distinct active sport.
- A sport absent from the current roster should no longer appear as current; do not delete the original photo or recorded test history. Flag conflicts with sport changes approved after the export instead of overwriting those newer changes.
- The existing training chart F:H is one sport per season for the official +0.1 per occupied season (maximum +0.3). If a student is registered in multiple sports in a single season, retain the verified existing representative sport if still valid or obtain a decision; never award extra credit for two sports in a single season. Only edit those sport slots when authorized and identity/range verified; never edit raw lifting or test values, bodyweight, GPA, or formulas as part of a roster upload.

## 2. Photos
- Inventory the latest available named originals in the current and prior season sports folders; check all active GHS athlete/sport pairs, not just newly added names. The roster governs photo authorization: an unambiguous exact named source (or established verified alias), matching active sport, and batch crop quality pass are sufficient to publish without asking the athletic director to approve each photo; verify identity by roster/filename, not facial recognition. Use the newest available photo for each current sport; keep last year's photo until a newer approved one exists. When unavailable, show a placeholder or another valid active sport; do not fabricate a match.
- Batch-crop reviewed named originals per [PHOTO-IMPORT.md](PHOTO-IMPORT.md). Check for missing/broken assets, multiple matches, obvious framing issues, outdated photos when a newer one exists, and source names needing correction. Actually crop and publish each unambiguous available candidate in the same refresh, after batch quality review. Ask the athletic director only about genuinely ambiguous matches, group photos, or unresolved roster identity. Report unavailable photos without delaying valid matches. Preserve existing good crops.

## 3. Scores and verification
- Compare all current training rows from the live training sheet and its sanitized public payload with every public snapshot row: overall, component stars, sport bonus, tests and lifts. The sheet is authoritative. Never double-add sport bonus. Preserve historic scores when a student drops a sport. Restrict the public snapshot to its established schema; no private source fields. Check formula-derived bonus against roster seasons, and flag no-data profiles and discrepancies.
- After authorized corrections, regenerate affected public snapshot chunks from the verified live data, refresh the directory and cache versions, and check the combined directory, profile and leaderboard. Check one affected profile and the same athlete on the published leaderboard, before and after live refresh. Confirm photo selection works and the newly cropped asset loads. Do not claim a deployment went live until verified.
- Record aggregate add/remove/sport changes, photo exceptions, score changes and unresolved issues for the athletic director. Do not expose private raw reports or CSV data.

## Repeatable audit helper

Run locally from repository root with Node:
```sh
node scripts/roster-audit.cjs /private/new-roster.csv 2026-27 /private/roster-audit.json /private/live-public-payload.json /private/photo-inventory.json
```
The last two inputs are optional, but are required to claim a full audit: supply a fresh sanitized public live payload (same schema as the existing backend), and fresh inventory as an array of `{name, sport, year, id?}` objects (year is the first calendar year of the photo's school year, sport matches app name). The script reports unmatched identities, participation deltas, duplicate registrations, approved photo availability including on-disk assets, previous-year fallback, newer or missing source candidates, stale snapshots and score/bonus mismatches. It is read-only and refuses to write the audit report into the public repo. Use the `photoImports` list to complete verified, unambiguous missing/newer portraits with the batch crop tool; do not stop after the audit or request individual approval. The report is private; review and apply roster/score corrections using existing import tools and authorization. A missing training row or prior-year fallback is an informational exception, not a scoring error. This is not a Drive watcher, upload interceptor, or automatic publishing service.

Test with `node scripts/roster-audit.test.cjs`.
