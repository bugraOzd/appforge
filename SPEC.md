# AppForge: Product and Technical Spec

AppForge is an open-source, data-bound application builder that runs in the browser. A user drags a table, a filter, a chart and a detail panel onto a canvas, binds them to a dataset, and gets a working app in which the widgets filter each other. The editor produces one JSON document. A separate runtime renders the app from that document.

This file is the source of truth for scope, schema and phases. `CLAUDE.md` holds the working rules. If something here is ambiguous or contradicts itself, stop and ask the maintainer before building on a guess.

## 1. Purpose

- **Product goal:** let a non-technical person build a small data-bound app (filter, table, chart, detail) without writing code.
- **Portfolio goal:** demonstrate frontend skills relevant to application-builder and data-heavy frontend roles: TypeScript, React, state management, schema ownership, low-code tooling, data-heavy UI, testing and CI.
- **Non-goal:** replacing Retool, Appsmith or Metabase. AppForge is a small application builder built for learning and demonstration.

## 2. Scope

### In the MVP
- Editor: widget palette, drag-and-drop grid canvas, selection, property panel.
- Four widgets: Filter, Table, Chart (bar), Detail panel.
- Variable binding: a widget writes to a variable, other widgets read it. Filter feeds Table and Chart; the row selected in Table feeds Detail.
- Preview mode that renders the same document with the runtime, with no editor chrome.
- Undo and redo.
- JSON export and import, validated with zod.
- Autosave of the document to `localStorage`, versioned.
- A bundled sample dataset (USGS earthquakes, see section 6) and a sample app document that loads on first run.

### Out of the MVP
User accounts, server-side storage, multi-page apps, custom widget authoring, real-time collaboration, theming.

Accounts and server-side storage were added to the plan later, as phases 11 and 12. Both stay optional: the editor works without an account.

### Success criterion
From an empty canvas, a new user can build a filter-driven earthquake explorer in under two minutes. A 90-second screen recording of this goes in the README.

## 3. Architecture

Three parts, one contract.

1. **Editor** (`src/editor`): builds and edits the document. Owns editing state (selection, undo history). Never renders widgets itself except through the runtime.
2. **Document** (`src/schema`): a versioned, zod-validated JSON document. It is the only thing the editor and runtime share.
3. **Runtime** (`src/runtime`): reads a document and renders the app. Owns the widget registry, the variable store and data access. **The runtime must not import anything from `src/editor`.** Preview mode in the editor mounts the same runtime component.

A fourth part, the **data layer** (`src/data`), loads datasets for the runtime. Phase 1 reads CSV. Phase 5 adds a GraphQL source behind the same interface. Phase 7 adds local files, pasted text and JSON URLs behind that same interface.

Rule of thumb: if you are about to import across a boundary in the wrong direction, add a type to `src/schema` instead.

## 4. Document schema

Define the schema once with zod in `src/schema` and derive TypeScript types from it (`z.infer`). Do not hand-write duplicate types.

```json
{
  "version": 1,
  "datasets": [{ "id": "earthquakes", "source": "/data/earthquakes.csv" }],
  "variables": [
    { "id": "magType", "type": "string", "default": null },
    { "id": "selectedQuake", "type": "row", "default": null }
  ],
  "layout": [
    { "i": "w1", "x": 0, "y": 0, "w": 3, "h": 4 },
    { "i": "w2", "x": 3, "y": 0, "w": 6, "h": 6 }
  ],
  "widgets": [
    {
      "id": "w1",
      "type": "filter",
      "props": { "dataset": "earthquakes", "field": "magType" },
      "writes": { "value": "magType" }
    },
    {
      "id": "w2",
      "type": "table",
      "props": { "dataset": "earthquakes", "columns": ["time", "place", "mag", "depth"] },
      "reads": { "filter": "magType" },
      "writes": { "selectedRow": "selectedQuake" }
    }
  ]
}
```

Rules:
- `version` is an integer. Provide a `migrate(doc)` function that upgrades older versions, even if it is a no-op for now. Unknown versions fail validation with a clear message.
- `layout` entries follow react-grid-layout's shape and link to widgets by `i` = widget `id`.
- `variables` are the only communication channel between widgets. A widget never reads another widget's internal state.
- Variable `type` is one of `string` or `row`. A `row` variable holds one dataset row (an object) or `null`.
- A widget's `reads` maps an input slot to a variable id. A widget's `writes` maps an output slot to a variable id.
- Data widgets that read a `filter` slot compare a dataset column with the variable value. The column is `props.filterField`, which defaults to the variable id. A `null` variable value means "no filter".
- Validation must also check references: every `dataset`, variable id and layout `i` used must exist; widget ids must be unique. Return all errors, not just the first, in a form the UI can show.

## 5. Widgets and variables

| Widget | Props | Reads | Writes |
| --- | --- | --- | --- |
| Filter | `dataset`, `field` | none | `value` (string or null) |
| Table | `dataset`, `columns`, optional `filterField` | `filter` | `selectedRow` (row or null) |
| Chart (bar) | `dataset`, `groupBy` (`field`, optional `bucket: "day"`), `measure` (`count` or `{ avg: field }`), optional `filterField` | `filter` | none |
| Detail | `fields` (list of columns to show) | `row` | none |
| Metric (phase 9) | `dataset`, `measure`, `label`, `format`, `decimals` | `filters` | none |
| Search (phase 9) | optional `label` | none | `value` (string or null) |
| Range (phase 9) | `dataset`, `field`, `kind` (`number` or `date`) | none | `value` (range or null) |
| Pivot (phase 9) | `dataset`, `groupBy`, `values` (columns), `summary` (`sum`, `avg`, `min` or `max`) | `filters` | `selected` (string or null) |

From schema version 4 (phase 9), data widgets read a `filters` list instead of the single `filter` slot and `filterField`; the Chart gains `chartType` and a `selected` write slot. See phase 9.

Behaviour:
- **Filter:** shows the distinct values of `field` as a single-select list with an "All" entry. "All" writes `null`.
- **Table:** applies the `filter`, sorts by clicking headers, highlights the selected row, writes the clicked row to `selectedRow`. Keyboard users must be able to select rows.
- **Chart:** a bar chart of the measure per group. For the earthquake data, the default is count per day using the `time` column.
- **Detail:** shows the chosen fields of the `row` variable, or an empty state when it is `null`.

Add widgets through the registry in `src/runtime/registry.ts`: each entry holds the widget's zod props schema, a default props factory, the React component, and its read and write slots. The editor builds its palette and property panel from this registry, so adding a widget means adding one registry entry, not editing the editor.

## 6. Sample data

- **Source:** the USGS Earthquake Hazards Program catalog, CSV format. The feed's columns include `time`, `latitude`, `longitude`, `depth`, `mag`, `magType`, `place` and `type`.
- **Snapshot:** commit one static file at `public/data/earthquakes.csv`, covering roughly the last 30 days of earthquakes, kept under about 1 MB (use a minimum magnitude filter to control size). Do not fetch the live feed at runtime.
- **How to produce it:** add `scripts/fetch-sample-data.mjs` that downloads the CSV from the USGS event query service (`https://earthquake.usgs.gov/fdsnws/event/1/query` with `format=csv`, a `starttime`, and a `minmagnitude`). Check the current parameters in the USGS documentation before writing the script.
- **Attribution:** USGS data is generally described as public domain, but confirm the current terms on the USGS site before publishing. Add a "Data source" section to the README crediting the U.S. Geological Survey with a link.
- **No personal data:** never commit personal, private or employer-related data anywhere in the repo.

## 7. Technology

Check the current stable version and documentation of every library at install time. Do not pin versions from memory.

| Area | Choice | Notes |
| --- | --- | --- |
| App | React, TypeScript (strict), Vite | |
| UI components | Blueprint | Open-source React UI toolkit |
| Canvas grid | react-grid-layout | Layout maps directly to the document |
| Editor state | Redux Toolkit | Document slice plus undo/redo history |
| Runtime state | Redux Toolkit, a separate store | Keeps the runtime embeddable and independent |
| Validation | zod | |
| CSV | Papa Parse | |
| Chart | Recharts | |
| Tests | Vitest, React Testing Library | |
| CI and hosting | GitHub Actions, GitHub Pages | Set the Vite `base` for Pages |
| Phase 5 | graphql-yoga (server), urql (client) | See phase 5 for the Pages caveat |
| Phase 8 | pdfjs-dist, fflate | PDF text extraction (loaded lazily); zip container for `.xlsx` export |
| Phase 11 | NestJS, Prisma, PostgreSQL (API), React Router (client) | From AuthTemplate, which already uses them. Docker Compose runs the API, the database and a mail catcher |

Avoid adding dependencies beyond this table without a short written reason in the commit message.

## 8. Repository layout

```
appforge/
  CLAUDE.md
  SPEC.md
  README.md
  public/data/earthquakes.csv
  scripts/fetch-sample-data.mjs
  server/                  (phase 5)
  api/                     (phase 11) accounts and saved apps
  src/
    schema/                zod schema, types, migrate, validation
    runtime/               renderer, registry, widgets, variable store
    data/                  dataset loaders (csv, later graphql)
    editor/                canvas, palette, property panel, history, persistence
    auth/                  (phase 11) account pages and session, from AuthTemplate
    app/                   shell: routing between editor and preview, sample app, accounts
  e2e/                     (phase 11) browser tests
  .github/workflows/
```

## 9. Phases

Build phase by phase. At the end of each phase: all tests pass, CI is green, the README stays truthful, and the maintainer gets a short summary. Do not start the next phase without saying so.

### Phase 0: Foundation
- Vite React TypeScript project, strict mode, ESLint, Prettier, Vitest and React Testing Library.
- GitHub Actions: lint, typecheck, test, build on every push and pull request.
- `LICENSE` (MIT unless the maintainer says otherwise), `.gitignore`, README skeleton with the project's purpose and the data source section.
- `scripts/fetch-sample-data.mjs` and the committed snapshot.
- **Done when:** `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass locally and in CI.

### Phase 1: Schema and runtime
- zod schema, derived types, `migrate`, reference validation.
- Runtime renderer that takes a document and draws the app on a grid.
- Widget registry, variable store, CSV dataset loader.
- Minimal versions of all four widgets.
- A hard-coded sample document that renders a working Filter, Table and Detail.
- **Tests:** valid and invalid documents (including dangling references and duplicate ids), filter logic, variable propagation from Filter to Table to Detail.
- **Done when:** the sample document renders and the filter visibly drives the table and detail.

### Phase 2: Editor
- Canvas on react-grid-layout, palette to add widgets by drag, selection, delete.
- Property panel generated from each widget's registry schema.
- Redux document slice as the single editing state.
- Editing a document in the editor and switching to preview shows the same app.
- **Done when:** a user can place, move, resize, configure and delete widgets and see the result in preview.

### Phase 3: Bindings and chart
- UI to choose which variable a slot reads or writes, and to create variables.
- Chart widget with day bucketing and count or average measures.
- Show schema validation errors in the UI in plain language.
- **Done when:** the filter-driven earthquake explorer can be built from an empty canvas using only the UI.

### Phase 4: History and persistence
- Undo and redo (keyboard shortcuts included).
- JSON export and import; imports are validated and failures show a readable error list.
- Autosave to `localStorage` with the document version. All storage reads and writes are wrapped in try/catch because storage can be unavailable or full. Validate stored data with zod on load; on failure, fall back to the sample app and keep the bad data untouched.
- Preview mode toggle.
- **Done when:** a reload restores the work, and corrupted stored data never crashes the app.

### Phase 5: GraphQL and performance
- `server/`: a small graphql-yoga server that serves the earthquake dataset with filtering.
- Dataset `source` gains a type (`csv` or `graphql`) behind one loader interface; the runtime does not care which.
- Client with urql.
- Table virtualization so a 50k-row dataset stays smooth. Measure before and after, and write the numbers in the README.
- **Caveat:** GitHub Pages is static. The public demo keeps using CSV. The GraphQL source runs locally through a documented npm script. Say this honestly in the README.
- **Done when:** the same document works with either source and the performance claim in the README is measured, not guessed.

### Phase 6: Polish
- README: purpose, a 90-second demo GIF or video, architecture diagram (Mermaid), how to run, how to add a widget, data attribution, and a short "How I used AI-assisted development" note that says which tool did what.
- Accessibility pass: keyboard navigation of the canvas, table selection and focus order, labels on controls.
- GitHub Pages deployment workflow and a live demo link.
- **Done when:** a stranger can open the demo link, understand it from the README, and build an app in two minutes.

### Phase 7: Data sources
Goal: build apps on any tabular data, not only the earthquake sample (for example a bank-transaction export), without the data leaving the browser.
- Schema version 3. New dataset source types: `file` (a CSV file uploaded or pasted in the editor) and `json` (a JSON URL with an optional dotted `path` to the rows array). `csv` and `file` sources take optional parse options: delimiter, decimal mark, lines to skip above the header, text encoding and date order.
- **Rule: local files stay in the browser.** An uploaded or pasted file is kept in IndexedDB. The document holds only a reference (`fileId` and file name), never the rows, so exports and autosave never contain the user's data. A document opened in another browser asks for the file again. On startup, stored files that the restored document no longer references are deleted.
- The CSV parser is general, not tied to one bank's format: options are detected from the file and can be changed by hand, with a preview of the parsed rows.
- A document can hold several datasets. The Datasets panel can add, rename (widgets follow the new id) and remove datasets; removing a dataset that a widget uses is refused with an explanation.
- JSON rows: nested objects are flattened one level into dotted keys; deeper values and arrays become JSON text. A JSON URL must allow cross-origin requests (CORS); the README says so.
- Test fixtures are synthetic. Never commit real bank or personal data.
- **Done when:** a synthetic bank-style CSV (semicolons, decimal commas, preamble lines, day-first dates, a non-UTF-8 encoding) can be uploaded, previewed and used by all four widgets; pasted text and a JSON URL work the same way; older documents still open; exports contain no file rows.

### Phase 8: PDF conversion and Data view
Goal: turn a text-based PDF, such as a bank statement, into a table without the file leaving the browser, and let the user see every row of a dataset.
- **Rule: PDFs are read on the device.** pdf.js runs in the browser with its worker served from the app's own origin; no PDF data is sent anywhere.
- The Add dataset dialog gains a "From PDF" tab. Text positions are grouped into lines and columns; wrapped lines can be joined to the row above and repeated page headers are dropped. Options: page range, minimum column gap, join wrapped lines.
- The extracted table becomes CSV and goes through the Phase 7 pipeline (detected options, preview, `file` source in IndexedDB). No schema change: the document still holds only a file reference.
- The result can also be downloaded as CSV or Excel (`.xlsx`).
- A read-only Data mode, next to Edit and Preview: pick a dataset, search across columns, sort, scroll every row (virtualized), see a summary per column (type, empty cells, distinct values, min and max), and download the current view as CSV or `.xlsx`.
- Out of scope: scanned PDFs (OCR) and editing data.
- Test fixtures are synthetic PDFs built in the tests. Never commit real statements.
- **Done when:** a synthetic two-page bank-style PDF (preamble, decimal commas, day-first dates, wrapped descriptions, repeated header) converts to the right rows, downloads as CSV and `.xlsx`, and can be added as a dataset; Data mode shows, searches and sorts it; no network request carries PDF data.

### Phase 9: Aggregation, filters and analytics widgets
Goal: make a spending dashboard (or a richer earthquake explorer) possible: totals, several filters at once, and more ways to look at grouped data.
- **Measures and buckets:** a measure is `count` or one of `{ sum | avg | min | max: field }`. `groupBy.bucket` is `day`, `week` (ISO week, starting Monday, keyed by its Monday's date) or `month` (`YYYY-MM`), all in UTC. Existing `{ avg }` props stay valid.
- **Schema version 4: variable types.** Variable `type` adds `range` (`{ from, to }`, each a number, an ISO date text or `null` for an open end) and `list` (an array of strings; empty means no filter). A `number` type is left out until a widget writes one.
- **Schema version 4: several filters per widget.** Data widgets (Table, Chart, Metric, Pivot) replace the single `filter` read slot and `filterField` prop with a `filters` list on the widget: `[{ variable, field, op }]`, where `op` is `equals`, `in`, `contains` or `between`, and `field` is a column name or `*` (any column, for `contains`). Filters combine with AND. A variable that is `null` (or an empty list, or a range with both ends `null`) means no filter. `migrate` turns a version 3 `reads.filter` plus `filterField` into one `equals` entry. Validation checks that every filter variable exists, its type fits the `op` (`equals` and `contains`: string; `in`: list; `between`: range), the field is not empty, and `*` is used only with `contains`. In the editor, a new filter's column and operator come from the widget that writes the variable (a Filter proposes its field with `equals`, a Search proposes `*` with `contains`).
- **New widgets:**
  - **Metric:** one number (a measure over the filtered rows) with a label and a format (`number`, `currency` with a currency code, `percent`) and a number of decimals.
  - **Search:** a text box that writes a `string` variable as the user types (debounced). Bound with `contains`, it matches case-insensitively.
  - **Range:** `kind` is `number` or `date`; two inputs for the start and the end, prefilled with the column's minimum and maximum as hints; writes a `range` variable.
  - **Pivot:** groups rows by a column (with optional bucket) and shows the row count and one summary (sum, average, minimum or maximum) of each chosen value column, plus a total row computed over all rows; sortable; clicking a group writes its key to a `string` variable.
- **Chart:** gains `chartType`: `bar`, `line`, `area` or `pie`. An optional `selected` write slot receives the clicked group key; clicking it again writes `null`.
- Test fixtures stay synthetic.
- **Done when:** from a synthetic bank-style CSV, a dashboard with a total-spent Metric, a Search box, a month Range, a pie chart of sum per merchant, a Pivot and a Table can be built in the UI, and all widgets filter each other; version 3 documents open and behave as before; the earthquake sample still works.

### Phase 10: Data cleanup and Map
Goal: clean messy datasets (such as a PDF-converted statement) without editing the file, and show points on a map.
- **Schema version 5: dataset cleanup rules** stored on the dataset (rules only, never rows): rename columns, force a column's type (`number`, `date` or `text`; cells that do not convert become empty and are counted), and exclude rows (a column is empty, or contains a text). Applied after parsing, so widgets and Data mode see the cleaned rows. Edited in the Datasets panel with a live preview.
- **Map widget:** points from latitude and longitude columns, colour or size by a column, clicking a point writes `selectedRow`. The library (and map tiles, which need the network) is chosen with the maintainer at that step and added to section 7 with its reason.
- **Done when:** the summary and payment rows of a synthetic statement can be excluded and its amount column forced to numbers without editing the file; the earthquake map shows points and drives the Detail panel.

### Phase 11: Optional accounts
Goal: people can create an account and log in, while everyone else uses the editor as before.
- **Depends on** the React web app of [AuthTemplate](https://github.com/bugraOzd/auth-template) (its phase 11). It does not depend on phase 10 here.
- The template's API moves into `api/` as an npm workspace. The frontend stays where it is. `api/README.md` records the template commit it came from, because later fixes in the template have to be brought over by hand.
- The template's React auth pages move in: login, register, verify email, forgot and reset password, social login, profile. The admin pages stay out; the API keeps its routes for them.
- **Rule: the editor needs no account.** It opens without a login, and still opens when the API cannot be reached. Going to the login page and back loses no work.
- **Two builds.** The GitHub Pages demo is built without accounts: it shows no login and sends no request to an API. The full build is served from one origin together with the API, because the login cookies need that.
- **Content security policy:** the template allows requests to its own origin only. The full build also allows `https:` addresses, because JSON, CSV and GraphQL datasets load from any site. Trade-off: a script that got into the page could send data anywhere. Scripts are still allowed from the app's own origin only.
- **Tests:** the template's API tests run in CI here. Browser tests cover register, verify, login and logout, the editor without an account, and the editor while the API is down.
- **Done when:** one command starts the editor, API, database and mail catcher; a new user can register, verify and log in; the Pages build works as before and calls no API; the production images serve the full build with its policy, and URL datasets and PDF conversion work there.

### Phase 12: Saved apps
Goal: a logged-in user keeps several apps in their account and opens them on another computer.
- **API:** a `SavedApp` table (owner, name, document, revision, created and updated times) and routes to list, create, read, rename, update and delete. Every query is limited to the logged-in user. Another user's app answers 404, the same as one that does not exist.
- The API checks a document against `src/schema` and refuses one that is not an app document. Apps that are still incomplete can be saved. Limits: 256 KB per document and 100 apps per user.
- **Saving:** "Save to account" turns the current work into a saved app. After that, changes are saved online a few seconds after the last one, and the status in the toolbar says where the work is saved. While the API cannot be reached, changes stay in the browser and are sent later.
- **Two tabs or computers:** each update names the revision it is based on. If the stored one is newer, the API answers 409 and the user chooses which version to keep. Nothing is overwritten silently.
- **My apps:** a page to open, rename and delete saved apps. Logging in uploads nothing by itself.
- **Rule: local files still stay in the browser.** Only the file's name and id are saved online. On another computer the app asks for the file again, as an imported document does today. The startup cleanup, which today deletes every file the open document does not use, must keep the files of the user's other saved apps.
- **Shared computers:** logging out removes the local copy of account apps and their files, after a warning if something is not saved online yet. Work done without an account stays.
- Dataset addresses are part of the document, so a key inside a URL would be stored on the server. The editor says so when saving to the account.
- Out of scope: sharing apps with other users, public links and uploading dataset files.
- **Tests:** a second user can neither read, change nor delete an app; size and number limits; an old revision is refused; stored apps of an older document version open through `migrate`.
- **Done when:** a user can save two apps, open them in another browser, resolve a conflict between two tabs, and log out without leaving account apps behind.

## 10. Quality bar

- TypeScript strict. No `any` without a comment explaining why.
- Every phase ships with tests for its logic. Prefer testing behaviour through the UI with React Testing Library; unit-test pure functions (schema validation, filtering, bucketing).
- Small, focused commits with clear messages. English only for code, comments and docs.
- No dead code, no commented-out code, no TODOs without an issue or a note in this file.
- Keep components small. Keep the runtime free of editor imports.
- Never commit secrets, personal data or employer-related data.
