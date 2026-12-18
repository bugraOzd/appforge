# AppForge

AppForge is an open-source, browser-based application builder for small data-bound apps. The goal: drag a filter, a table, a bar chart and a detail panel onto a canvas, bind them to a dataset, and get a working app where the widgets drive each other, without writing code.

The editor produces one versioned JSON document. A separate runtime renders the app from that document.

## Status

**Phase 4 (history and persistence) done.** What exists today:

- A versioned app document defined with zod in `src/schema`, with `migrate` and validation that reports every structural and reference error (dangling datasets, variables and layout entries, duplicate ids, unknown slots, slot and variable type mismatches) as a plain-language sentence naming the widget it is about.
- A runtime in `src/runtime` that renders a document on a 12-column grid, with its own Redux Toolkit store for variables and datasets.
- Four widgets registered in `src/runtime/registry.ts`: Filter, Table (sortable, click or keyboard row selection), bar Chart (count or average per group, optionally bucketed by day) and Detail. A widget that is not configured yet says which setting it needs.
- A CSV dataset loader in `src/data`.
- An editor in `src/editor`, with its own Redux Toolkit store holding the document:
  - a palette to add widgets by dragging them onto the canvas or with an Add button;
  - a canvas (react-grid-layout) where widgets appear as summary cards that can be moved, resized, selected and deleted;
  - a property panel generated from each widget's zod props schema, with dataset and column pickers;
  - connections: each widget's read and write slots can be bound to a variable of the matching type, and new variables can be created from there;
  - a variables list showing where each variable is used;
  - a list of validation problems above the canvas that links to the widget each one is about;
  - a New app action that starts from an empty canvas (the sample dataset stays available);
  - undo and redo (buttons, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z), where quick edits to one widget's settings count as one step;
  - JSON export and import; an imported file is validated, and a file with problems is listed in plain language instead of being loaded;
  - autosave to the browser's `localStorage`. A reload restores the work. If the saved data cannot be read, the sample app opens with an explanation, and the unreadable data is kept under a separate key;
  - a Preview mode that renders the current document with the runtime.
- On the first visit the editor opens a sample earthquake explorer (`src/app/sampleDocument.ts`): a magType filter drives the table and the per-day chart, and the selected table row fills the detail panel. The same app can be built from New app using only the UI; an automated test does exactly that.

Not built yet: the GraphQL data source and table virtualization (Phase 5), and the polish phase (demo, accessibility pass, GitHub Pages deployment). Work is saved only in the current browser. See [`SPEC.md`](SPEC.md) for the scope and phase plan.

## Getting started

Requires Node.js 22.22+, 24.15+ or 26+ (see `.nvmrc` for the version CI uses).

```sh
npm install
npm run dev
```

| Command                | What it does                                     |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | Start the Vite dev server                        |
| `npm run build`        | Type-check and build for production into `dist/` |
| `npm run preview`      | Serve the production build locally               |
| `npm test`             | Run the tests once (Vitest)                      |
| `npm run test:watch`   | Run the tests in watch mode                      |
| `npm run lint`         | Lint with ESLint                                 |
| `npm run typecheck`    | Type-check with TypeScript                       |
| `npm run format`       | Format with Prettier                             |
| `npm run format:check` | Check formatting without writing                 |
| `npm run fetch-data`   | Refresh the sample earthquake snapshot from USGS |

## Sample data

`public/data/earthquakes.csv` is a committed snapshot of earthquakes of magnitude 2.5 and above over 30 days (2026-11-18 to 2026-12-18, 2,394 events). The app reads this file and never calls the live feed.

To refresh it, run `npm run fetch-data`. The script (`scripts/fetch-sample-data.mjs`) queries the [USGS FDSN event web service](https://earthquake.usgs.gov/fdsnws/event/1/) for the last 30 days and refuses to write a file over 1 MiB.

## Data source

Earthquake data: **U.S. Geological Survey**, [Earthquake Hazards Program](https://earthquake.usgs.gov/), via the [FDSN event web service](https://earthquake.usgs.gov/fdsnws/event/1/).

The USGS [copyrights and credits policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) states that "USGS-authored or produced data and information are considered to be in the U.S. Public Domain" and asks for credit as "U.S. Geological Survey". AppForge is not affiliated with or endorsed by the USGS.

## License

[MIT](LICENSE)
