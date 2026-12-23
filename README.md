# Pin High

Golf GPS, scorecard and stats as a home-screen web app. No framework, no build step for the app itself.

- `app.js` screens and map, `geo.js` all the maths (tested), `seed.js` home course card, `sw.js` offline support. Bump `V` in `sw.js` whenever an app file changes.
- `coach.js` round reports and practice priorities (tested). Your own scores never go in this repo: it is public.
- `uk/` is generated: one file per UK and Irish course from OpenStreetMap. To refresh it, run the "Build golf course maps" action.
- Saved data lives in `localStorage` under `ph_*`. Never rename those keys without a migration.
- Tests: `node --test tests/*.test.mjs`

Course data © OpenStreetMap contributors (ODbL). Imagery © Esri. Heights: Mapzen/AWS terrain tiles. Weather: Open-Meteo.
