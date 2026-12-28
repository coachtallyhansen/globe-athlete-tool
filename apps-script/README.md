# Globe Athlete Tool — Live Google Sheet connection

This keeps the master spreadsheet private while exposing only the sanitized athlete fields needed by the public site.

## One-time setup

1. Open the **Athlete Training 2026-27** Google Sheet.
2. Choose **Extensions → Apps Script**.
3. Replace the default `Code.gs` contents with the repository file `apps-script/Code.gs`.
4. In Apps Script, open **Project Settings → Script properties** and add:
   - Property: `SPREADSHEET_ID`
   - Value: the spreadsheet ID from the Sheet URL (the text between `/d/` and `/edit`).
5. Choose **Deploy → New deployment → Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Authorize the script when Google prompts you.
7. Copy the deployment URL ending in `/exec`.
8. Put only that public `/exec` URL into `config.js` as `window.ATHLETE_DATA_URL`.

## What the public endpoint exposes

- Athlete name, grade/year, gender
- Official Overall / Academics / Athleticism / Strength scores
- GPA **range only**, never exact GPA
- Best valid test/lift performances and paired stars
- 1000 lbs Club total
- Public sport names if/when they exist in the source columns
- Sport bonus or a clearly labeled inferred bonus

It does **not** expose weight, exact GPA, notes, or the spreadsheet ID.

## Refresh behavior

The web app checks the live endpoint on page load, once per minute while open, and when the user returns to the tab. The endpoint caches for about 30 seconds to avoid unnecessary Sheet reads.

If the endpoint is unavailable, the preview continues using its bundled snapshot and shows a `SNAPSHOT` badge instead of `LIVE SHEET`.

## Sport change requests

Students can request one official sport change per Fall, Winter or Spring season, including removal. Requests share the existing Web App Pending Scores sheet and require a coach/admin approval. The submitted and reviewed values are sport icons (or `__NONE__` for removal); column O stores the original sport while pending, preventing stale requests from overwriting a later change. Approved requests update only the season sport column (F–H) and use the existing score log. The existing spreadsheet formulas recalculate the bonus. No schema migration is required.

Deploy the updated `Code.gs` to the existing web app before testing. Test with a real linked student and coach only after deployment; do not approve a test request unless the intended official sport change is authorized. Student sport history lists rejection notes; after a coach approves, refresh or sign in again to refresh the primary sport options. The available sports reflect the current school roster by gender and season; update `SPORT_CHOICES` if new offerings are added.
