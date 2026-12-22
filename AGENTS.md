# Repository Guidelines

A Vietnamese family-tree site: React 19, built with Vite, data in Firebase Firestore, hosted on GitHub Pages.

## Structure

- `src/App.jsx`: puts the screens together. `src/useRoute.js`: which screen, person and panel is open, kept in the browser history so that Back works. `src/useExpanded.js`: whose children are shown on the tree. `src/components/useTreeView.js`: scrolling and zooming of the tree. `src/components/`: one file per part of the screen. `src/styles.css`: all styles; see `DESIGN.md`.
- `src/lib/`: plain functions without React or Firebase: `family.js` (lookups, search, forms of address), `treeLayout.js` (places the open branches, sideways or downwards), `plaque.js` (the shape of a tile), `lunar.js` (Vietnamese lunar calendar), `anniversaries.js` (list and calendar file of ngày giỗ), `memberForm.js` (edit form and order of siblings), `storage.js` (small values kept on the device), `username.js` (sign-in names), `convertTree.js` (old nested tree to one record per person).
- `src/motifs/`: ornaments, written by `node scripts/draw-motifs.mjs`; do not edit them by hand.
- `src/export/`: the whole tree or several branches as PDF (a page each) or PNG. `layout.js` places everyone, `exportTree.js` draws, `pdf.js` writes the file. `dataFiles.js` writes CSV and GEDCOM.
- `src/data/`: `store.js` is the only file that talks to Firebase; `useDatabase.js` chooses between the database, the old tree and the bundled copy.
- `family_tree.json`: the data transcribed from the PDF, in the old nested format; also the bundled copy. See `docs/genealogy-data.md`.
- `firestore.rules`: who may write, and what a valid person is. Publishing them is a manual step.
- `docs/admin.md`: admin use and Firebase setup. `docs/members.md`: database fields and the switch from the old tree.
- `.github/workflows/deploy.yml`: tests, builds and deploys on pushes to `main`, or by hand from Actions.

## Commands

- `npm install`, then `npm run dev`: http://127.0.0.1:8000. Without `.env.local` (see `.env.example`) it shows the bundled copy.
- `npm test`: data, layout, kinship, calendar and form checks.
- `npm run test:rules`: security rules on the Firestore emulator. Needs Java 25 or later.
- `npm run test:app`: the whole site in a browser against the emulators. Also needs Playwright with Chromium (`npm install --no-save playwright`). `SCREENSHOTS=<folder>` keeps pictures.
- `npm run build`: writes `dist/`.

To try editing by hand without touching real data, run `npx firebase-tools emulators:start --project demo-giapha`, add an account and its `admins` document in the emulator (see `tests/app.browser.mjs`), and open `http://127.0.0.1:8000/?emulator`.

## Style

Two-space indentation, semicolons, double quotes. Components in PascalCase files, everything else camelCase; CSS classes in kebab-case. Use the CSS variables for colours. Keep Vietnamese text with its diacritics, and keep existing IDs such as `gen2_nguyen_van_luong`.

## Commits and pull requests

Short imperative subjects, such as `Add GitHub Pages deployment workflow`. PRs explain the change, list the checks that were run, and include screenshots for visual changes. Never commit keys; use `.env.local` locally and repository secrets on GitHub. Everything deployed is public, so check genealogy edits for unintended personal information.
