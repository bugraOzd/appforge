# AppForge

AppForge is an open-source, browser-based application builder for small data-bound apps. The goal: drag a filter, a table, a bar chart and a detail panel onto a canvas, bind them to a dataset, and get a working app where the widgets drive each other, without writing code.

The editor produces one versioned JSON document. A separate runtime renders the app from that document.

## Status

**Phase 5 (GraphQL and performance) done.** What exists today:

- A versioned app document defined with zod in `src/schema`, with `migrate` (which upgrades version 1 documents to the current version 2) and validation that reports every structural and reference error (dangling datasets, variables and layout entries, duplicate ids, unknown slots, slot and variable type mismatches) as a plain-language sentence naming the widget it is about.
- A runtime in `src/runtime` that renders a document on a 12-column grid, with its own Redux Toolkit store for variables and datasets.
- Four widgets registered in `src/runtime/registry.ts`: Filter, Table (sortable and virtualized, so only the rows in view are rendered; rows are selected by click, or with the arrow keys and Enter), bar Chart (count or average per group, optionally bucketed by day) and Detail. A widget that is not configured yet says which setting it needs.
- Dataset loaders in `src/data` behind one interface: CSV files, and GraphQL endpoints through urql. The runtime does not know which one a dataset uses.
- A local GraphQL server in `server/` (graphql-yoga) that serves the same earthquake data with filtering; see [GraphQL source](#graphql-source-local-only).
- An editor in `src/editor`, with its own Redux Toolkit store holding the document:
  - a palette to add widgets by dragging them onto the canvas or with an Add button;
  - a canvas (react-grid-layout) where widgets appear as summary cards that can be moved, resized, selected and deleted;
  - a property panel generated from each widget's zod props schema, with dataset and column pickers;
  - connections: each widget's read and write slots can be bound to a variable of the matching type, and new variables can be created from there;
  - a variables list showing where each variable is used;
  - a datasets list that switches a dataset between the CSV file and a GraphQL endpoint, and shows whether it loads;
  - a list of validation problems above the canvas that links to the widget each one is about;
  - a New app action that starts from an empty canvas (the sample dataset stays available);
  - undo and redo (buttons, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z), where quick edits to one widget's settings count as one step;
  - JSON export and import; an imported file is validated, and a file with problems is listed in plain language instead of being loaded;
  - autosave to the browser's `localStorage`. A reload restores the work. If the saved data cannot be read, the sample app opens with an explanation, and the unreadable data is kept under a separate key;
  - a Preview mode that renders the current document with the runtime.
- On the first visit the editor opens a sample earthquake explorer (`src/app/sampleDocument.ts`): a magType filter drives the table and the per-day chart, and the selected table row fills the detail panel. The same app can be built from New app using only the UI; an automated test does exactly that.

Not built yet: the polish phase (demo, accessibility pass, GitHub Pages deployment). Work is saved only in the current browser. See [`SPEC.md`](SPEC.md) for the scope and phase plan.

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
| `npm run server`       | Start the local GraphQL server (port 4000)       |
| `npm test`             | Run the tests once (Vitest)                      |
| `npm run test:watch`   | Run the tests in watch mode                      |
| `npm run lint`         | Lint with ESLint                                 |
| `npm run typecheck`    | Type-check with TypeScript                       |
| `npm run format`       | Format with Prettier                             |
| `npm run format:check` | Check formatting without writing                 |
| `npm run fetch-data`   | Refresh the sample earthquake snapshot from USGS |
| `npm run bench`        | Measure the table with 50,000 rows in Chrome     |

## GraphQL source (local only)

A dataset can load its rows from a CSV file or from a GraphQL endpoint. Both produce the same rows, so the same app document works with either; a test checks that the two loaders return identical rows for the sample data.

To try it, run the server and the app side by side:

```sh
npm run server   # http://localhost:4000/graphql; open it in a browser for GraphiQL
npm run dev
```

Then, in the editor's **Datasets** list, switch `earthquakes` from **CSV** to **GraphQL**. The endpoint and a query for every column are filled in. The query's first field must return a list of flat objects; each object becomes a row. The server's `earthquakes(filter: { magType, type, minMag, maxMag }, limit)` query can also narrow the dataset on the server.

`npm run server -- --rows 50000` serves a larger synthetic copy of the data (the snapshot repeated further back in time, with unique ids), which is useful for trying large datasets in the UI.

**Caveat:** GitHub Pages only serves static files, so the public demo keeps using the CSV file. The GraphQL source works only when you run the server yourself.

## Performance

The Table renders only the rows in view (plus 10 above and below), so its work does not grow with the dataset. `npm run bench` measures this: it builds the app, serves the production build and drives Google Chrome on a synthetic 50,000-row copy of the earthquake data, timing each action until the result is painted.

Measured on an Apple M2 (8 cores) with Chrome 159, median of 5 runs, before and after virtualization:

| Measure (50,000 rows)                 |     Before |      After |
| ------------------------------------- | ---------: | ---------: |
| Open Preview until the table is shown |   1,631 ms |     119 ms |
| Sort by `mag`, ascending              |   1,174 ms |      26 ms |
| Sort by `mag`, descending             |   1,334 ms |      15 ms |
| Filter to magType `ml`                |     964 ms |      69 ms |
| Filter back to All                    |   2,262 ms |      74 ms |
| Scrolling: median / worst frame       | 17 / 17 ms | 17 / 17 ms |
| Table rows in the page                |     50,000 |         37 |

Scrolling was already smooth before, because the browser scrolls a fully rendered table without running any JavaScript; virtualization keeps it that way while re-rendering rows. The timings include the Chart and Filter updating, since they read the same data. Numbers on other machines will differ; run `npm run bench` to measure your own.

## Sample data

`public/data/earthquakes.csv` is a committed snapshot of earthquakes of magnitude 2.5 and above over 30 days (2026-11-18 to 2026-12-18, 2,394 events). The app reads this file and never calls the live feed.

To refresh it, run `npm run fetch-data`. The script (`scripts/fetch-sample-data.mjs`) queries the [USGS FDSN event web service](https://earthquake.usgs.gov/fdsnws/event/1/) for the last 30 days and refuses to write a file over 1 MiB.

## Data source

Earthquake data: **U.S. Geological Survey**, [Earthquake Hazards Program](https://earthquake.usgs.gov/), via the [FDSN event web service](https://earthquake.usgs.gov/fdsnws/event/1/).

The USGS [copyrights and credits policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) states that "USGS-authored or produced data and information are considered to be in the U.S. Public Domain" and asks for credit as "U.S. Geological Survey". AppForge is not affiliated with or endorsed by the USGS.

## License

[MIT](LICENSE)
