# DampClock

A private, offline tracker that turns Awaab's Law into deadlines tenants can actually enforce.

## The problem
Awaab Ishak, aged two, died in 2020 after prolonged exposure to mould in his family's social home in Rochdale. His parents had complained for years. Awaab's Law (section 10A, Landlord and Tenant Act 1985, added by the Social Housing (Regulation) Act 2023) now makes English councils and housing associations investigate and fix serious damp and mould, and all emergency hazards, within fixed timescales. Phase 1 applies from 27 October 2025; phase 2 widens the hazards covered from 30 November 2026.

A law only protects people who can use it. Tenants rarely know the deadlines, can't easily count working days, and have no tidy record to show when a deadline was missed.

## What DampClock does
- Calculates each legal deadline from the date you reported the problem, skipping weekends and England bank holidays.
- Shows what is on track, due soon, overdue or met, with a live countdown.
- Keeps a dated evidence log (calls, visits, replies).
- Drafts a first report letter and an overdue/escalation letter citing the law, with your log attached.
- Prints an evidence pack (with photos), and exports/imports backups as JSON.
- Exports open deadlines to your calendar (.ics) with reminders.
- Stores photo evidence on your device (IndexedDB), resized, never uploaded.
- Shows a live dashboard, progress bar and a plain-English "What to do now" prompt for each case.
- Light, dark and automatic themes.
- Privacy by design: no server, no account, no tracking, no network requests. Data stays in your browser's localStorage.

## Run it
No build step. Open `index.html` in a browser (keep `deadlines.js` in the same folder).

## Publish it as a website (free)
1. Create a public GitHub repo and upload all files in this folder.
2. Go to Settings > Pages, set Source to Deploy from a branch, choose `main` and `/ (root)`, then Save.
3. After a minute your site is live at `https://<your-username>.github.io/<repo-name>/`.

```
node test.js     # runs the deadline-engine unit tests
```

## Layout
- `deadlines.js`: pure, dependency-free deadline engine and letter generator (browser and Node). Legal timescales are in one `RULES` object.
- `index.html`: the UI (vanilla JS, light/dark mode, responsive, print styles).
- `test.js`: unit tests including weekend and bank-holiday handling.

## The rules modelled
- Emergency hazard: investigate and make safe within 24 hours of the landlord becoming aware.
- Significant hazard: investigate within 10 working days (the day of awareness is day 0).
- Written summary within 3 working days of the investigation concluding (not needed if all work is finished in that time).
- Safety work within 5 working days of the investigation concluding.
- Begin, or take steps to begin, preventative work within 5 working days of the investigation concluding.
- Phase 2 hazard groups (excess cold, excess heat, falls, structural collapse, fire and explosions, electrical safety, hygiene) use the same clocks from 30 November 2026.

## Honest limitations
- **Verify the rules.** Timescales in `RULES` come from GOV.UK guidance (Awaab's Law: guidance for social landlords). The law is being phased in, so check the current guidance and update `RULES` if it changes. Pull requests welcome.
- The landlord's awareness date is assumed to be the date you reported it. Deadlines are counted to the end of the due day.
- Applies to social housing in England only. Scotland has its own 2026 regulations; private renters are not yet covered.
- Bank holidays are a hard-coded list to the end of 2027.
- Not legal advice. For help, contact Shelter, Citizens Advice or the Housing Ombudsman.
- Novelty: advice sites and letter templates exist, but we are not aware of a tool combining a working-day deadline calculator, evidence log and letters, fully offline. Check this yourself before claiming it as original.

## Roadmap
Scottish regulations, Welsh and other-language versions.

## Licence
MIT
