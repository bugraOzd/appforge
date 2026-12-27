# AppForge

AppForge is an open-source, browser-based application builder for small data-bound apps. Drag filters, tables, charts, metrics and a detail panel onto a canvas, bind them to a dataset, and get a working app where the widgets drive each other, without writing code.

The editor produces one versioned JSON document. A separate runtime renders the app from that document.

**Live demo: <https://bugraozd.github.io/appforge/>** (opens with a sample earthquake explorer; use **New app** to start from an empty canvas).

![Building the earthquake explorer from an empty canvas, then using it in Preview](docs/demo.gif)

The recording above is scripted, not a person using the app: `npm run record-demo` drives the production build in Chrome through the same steps a user takes (drag four widgets in, configure them, connect them with two variables, preview), at a pace that is easy to follow. It takes 51 seconds.

## What it does

- **Editor** (`src/editor`):
  - a palette to add widgets by dragging them onto the canvas or with an Add button;
  - a canvas (react-grid-layout) where widgets appear as summary cards that can be moved, resized, selected and deleted, with the mouse or the keyboard;
  - a property panel generated from each widget's zod props schema, with dataset and column pickers;
  - connections: each widget's read and write slots can be bound to a variable of the matching type, and new variables can be created from there;
  - filters on data widgets (Table, Chart, Metric, Pivot): each compares a column with a variable (is, contains, is one of, is between), and all of them must match. A new filter takes its column from the widget that writes the variable;
  - a variables list showing where each variable is used;
  - a datasets list to add, rename and remove datasets, change where each one's rows come from and how its CSV is read, and see whether it loads (see [Data sources](#data-sources));
  - a list of validation problems above the canvas that links to the widget each one is about;
  - a New app action that starts from an empty canvas (the sample dataset stays available);
  - undo and redo (buttons, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z), where quick edits to one widget's settings count as one step;
  - JSON export and import; an imported file is validated, and a file with problems is listed in plain language instead of being loaded;
  - autosave to the browser's `localStorage`. A reload restores the work. If the saved data cannot be read, the sample app opens with an explanation, and the unreadable data is kept under a separate key;
  - a Preview mode that renders the current document with the runtime;
  - a read-only Data mode to look through every row of a dataset (see [Data mode](#data-mode)).
- **Eight widgets**, registered in `src/runtime/registry.ts`: Filter, Table (sortable and virtualized, so only the rows in view are rendered), Chart (bar, line, area or pie; count, sum, average, minimum or maximum per group, optionally bucketed by day, ISO week or month; a pie keeps its seven largest groups and folds the rest into "Other"; clicking a group, or choosing it in the list above the chart, can write it to a variable that filters other widgets), Detail, Metric (one number over the filtered rows, such as a total, shown as a number, a percentage or an amount of money) Search (a text box; a filter on its variable matches every word typed in any column, ignoring case and accents) Range (from and to inputs for numbers or dates, hinting the column's smallest and largest values; either end can stay open) and Pivot (one row per group with its row count and the sum, average, minimum or maximum of chosen columns, a total row, sortable; choosing a group can filter other widgets). A widget that is not configured yet says which setting it needs.
- **Document** (`src/schema`): a versioned zod schema with `migrate` (which upgrades version 1 to 3 documents to the current version 4) and validation that reports every structural and reference error (dangling datasets, variables and layout entries, duplicate ids, unknown slots, slot and variable type mismatches, filters whose variable does not fit their operator) as a plain-language sentence naming the widget it is about.
- **Data** (`src/data`): CSV files and JSON at a URL, CSV files uploaded or pasted into the browser (or converted from a PDF, see [Converting a PDF](#converting-a-pdf)), and GraphQL endpoints (through urql), all behind one loader interface. The runtime does not know which one a dataset uses. A local GraphQL server in `server/` (graphql-yoga) serves the same earthquake data; see [GraphQL source](#graphql-source-local-only).

Work is saved only in the current browser. A build with [accounts](#accounts-optional) has registration and login, but saves nothing online yet. See [`SPEC.md`](SPEC.md) for the full scope and the phase plan.

## Architecture

Three parts share one contract: the editor writes an app document, the schema defines and validates it, and the runtime renders it. The runtime never imports from the editor (an ESLint rule enforces this and the other layer boundaries), so it can render a document on its own, as Preview does.

```mermaid
flowchart LR
  subgraph editor ["Editor (src/editor)"]
    direction TB
    ui["Palette, canvas,<br/>property panel"]
    estore[("Editor store<br/>document + undo history")]
    ui --> estore
  end

  subgraph schema ["Document (src/schema)"]
    doc["zod schema<br/>migrate + validate"]
  end

  subgraph runtime ["Runtime (src/runtime)"]
    direction TB
    registry["Widget registry"]
    rstore[("Runtime store<br/>variables + datasets")]
    widgets["Filter, Table,<br/>Chart, Detail"]
    registry --> widgets
    widgets <--> rstore
  end

  subgraph data ["Data (src/data)"]
    loaders["CSV, file, JSON and<br/>GraphQL loaders"]
  end

  estore -- "app document (JSON)" --> doc
  doc --> runtime
  estore <-- "autosave" --> storage[("localStorage")]
  ui -. "palette and property panel<br/>built from the registry" .-> registry
  rstore --> loaders
  loaders --> csv["public/data/earthquakes.csv"]
  loaders --> gql["server/ (graphql-yoga, local only)"]
  loaders --> files[("IndexedDB<br/>uploaded files")]
```

Widgets never read each other's state. They communicate only through variables in the runtime store: a widget's **write** slots set variables, and its **read** slots and **filters** follow them. Variables hold text, a list of texts, a range (`{ from, to }` of numbers or dates) or a row. In the sample app:

```mermaid
flowchart LR
  filter["Filter<br/>(field: magType)"] -- "writes value" --> magType(["magType<br/>string"])
  magType -- "filters magType" --> table["Table"]
  magType -- "filters magType" --> chart["Chart<br/>(count per day)"]
  table -- "writes selectedRow" --> selected(["selectedQuake<br/>row"])
  selected -- "read as row" --> detail["Detail"]
```

Both stores use Redux Toolkit, but they are separate: the editor's store holds the document and its undo history, and the runtime's store holds variable values and loaded datasets. A document is plain JSON, so undo keeps whole earlier documents rather than diffs.

## Getting started

Requires Node.js 22.22+, 24.15+ or 26+ (see `.nvmrc` for the version CI uses).

```sh
npm install
npm run dev
```

| Command                | What it does                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`          | Start the Vite dev server, without accounts                                          |
| `npm run dev:full`     | Start the editor with accounts, the API and its database (Docker)                    |
| `npm run build`        | Type-check and build for production into `dist/`                                     |
| `npm run preview`      | Serve the production build locally                                                   |
| `npm run server`       | Start the local GraphQL server (port 4000)                                           |
| `npm test`             | Run the tests once (Vitest)                                                          |
| `npm run test:watch`   | Run the tests in watch mode                                                          |
| `npm run lint`         | Lint with ESLint                                                                     |
| `npm run typecheck`    | Type-check with TypeScript                                                           |
| `npm run test:browser` | Browser tests of the editor and accounts; see [`api/README.md`](api/README.md#tests) |
| `npm run format`       | Format with Prettier                                                                 |
| `npm run format:check` | Check formatting without writing                                                     |
| `npm run fetch-data`   | Refresh the sample earthquake snapshot from USGS                                     |
| `npm run bench`        | Measure the table with 50,000 rows in Chrome                                         |
| `npm run record-demo`  | Record `docs/demo.gif` in Chrome (needs Google Chrome; ffmpeg for GIF)               |

## Accounts (optional)

With Docker, one command starts the editor with accounts, its API, a PostgreSQL database and a mail catcher:

```sh
docker compose up --wait
```

Then open <http://localhost:5173>, choose **Log in** and create an account. The mail with the link arrives at <http://localhost:8025>.

- **The editor needs no account.** It opens and works as before for guests, and also while the API cannot be reached. Going to the login page and back keeps the open app, its undo history and unsaved changes.
- **An account does not save apps yet.** Work stays in the current browser, logged in or not. Saving apps online is phase 12 of [`SPEC.md`](SPEC.md).
- **Your files still stay in your browser.** The API has no route that takes them.
- **Two builds.** `npm run dev` and `npm run build` make the app without accounts, which is also the live demo: the code for accounts is not part of it, and it calls no API. Setting `VITE_ACCOUNTS=true` adds them, as the Docker images do.
- **One origin.** The build with accounts has to be served from the same address as the API, at the root of that address, because of the login cookies. There are production images for this. They allow datasets from `https:` addresses only. [`api/README.md`](api/README.md#production-images) explains their Content-Security-Policy and its trade-off.
- **Not tried yet:** login with real Google and GitHub keys, and running the production images on a public server.

The API and the account pages come from [AuthTemplate](https://github.com/bugraOzd/auth-template), another project of mine. [`api/README.md`](api/README.md) says which version, what was changed, and how to run the tests.

## How to add a widget

A widget is one folder in `src/runtime/widgets/` and one line in `src/runtime/registry.ts`. Document validation, the editor's palette and its property panel all read the registry, so nothing in the editor changes. As an example, a widget that shows how many rows pass its filters:

1. Describe the widget's settings with a zod schema and register it with `defineWidget` (`src/runtime/widgets/count/index.ts`). `datasetProp()` tells the property panel to show a dataset picker (`columnProp()` would show a column picker). `reads` and `writes` declare the widget's slots and the variable type each one takes; `filterable: true` gives it a Filters list.

   ```ts
   import { z } from 'zod'
   import { defineWidget } from '../../defineWidget.tsx'
   import { datasetProp } from '../../propHints.ts'
   import { CountWidget } from './CountWidget.tsx'

   const propsSchema = z.object({ dataset: datasetProp() })

   export type CountProps = z.infer<typeof propsSchema>

   export const countWidget = defineWidget({
     label: 'Count',
     propsSchema,
     defaultProps: (): CountProps => ({ dataset: '' }),
     defaultSize: { w: 3, h: 2 },
     component: CountWidget,
     reads: {},
     writes: {},
     filterable: true,
   })
   ```

2. Write the component (`CountWidget.tsx`). It receives validated, typed `props`, the dataset's `rows` (already narrowed by its filters), the values of its read slots (`inputs`) and a `write(slot, value)` function for its write slots.

   ```tsx
   import type { WidgetComponentProps } from '../../widgetTypes.ts'
   import type { CountProps } from './index.ts'

   export function CountWidget({ rows }: WidgetComponentProps<CountProps>) {
     return <p>{rows.length.toLocaleString('en-US')} rows</p>
   }
   ```

3. Add it to the registry:

   ```ts
   export const registry: Readonly<Record<string, RegisteredWidget>> = {
     // ...the existing widgets
     count: countWidget,
   }
   ```

"Count" now appears in the palette, its property panel offers the dataset and a Filters list, and documents that use it are validated against its schema. Add tests next to the widget, as the existing ones do.

## Accessibility

- **Canvas:** every widget card is a Tab stop. Arrow keys move the focused card (Up and Down swap it with the card above or below), Shift + arrow keys resize it, Enter selects it and Delete removes it. A screen reader announces each new position or size, and focus moves to the next card after a delete instead of being lost.
- **Focus order:** widgets are drawn in reading order (top to bottom, left to right) in both the editor and the app, so Tab follows what is on screen. A "Skip to canvas" link (or "Skip to app" in Preview) is the first Tab stop.
- **Table:** the table body is a single Tab stop. Arrow keys, Page Up/Down, Home and End move between rows, Enter or Space selects a row, and the sortable headers are buttons that report their sort direction.
- **Labels and structure:** every control has a label, the page has header and main landmarks, and validation problems are attached to the widget card they are about.
- **Checks:** the test suite runs [axe-core](https://github.com/dequelabs/axe-core) on the editor (with and without a selected widget) and on Preview. jsdom cannot check colour contrast, so that rule was checked once in Chrome on the production build, with no violations. Automated checks find only some kinds of problems, so a manual pass with a screen reader is still worthwhile.

## Deployment

`.github/workflows/pages.yml` publishes the live demo to GitHub Pages. It runs after the CI workflow (format, lint, typecheck, test, build) succeeds on `main`, builds the commit CI tested with the Pages base path (`/appforge/`), and deploys it with GitHub's official Pages actions. Dataset URLs that start with `/` are resolved against that base path, so the same app document works locally and on Pages.

## Data sources

Use **Add dataset** in the Datasets list to bring in your own data, such as a bank-transaction export or a spreadsheet. A dataset can come from:

| Source      | What it reads                                                                                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upload file | A CSV file from your computer (pick it or drop it).                                                                                                                                               |
| Paste       | Cells copied from a spreadsheet, or CSV text. The first line holds the column names.                                                                                                              |
| From PDF    | The table in a text-based PDF, such as a bank statement, converted on your computer; see [Converting a PDF](#converting-a-pdf).                                                                   |
| CSV URL     | A CSV file at a URL.                                                                                                                                                                              |
| JSON URL    | JSON at a URL: the response itself, or the list at a dotted path such as `data.items`. Nested objects become dotted column names (`address.city`); deeper values and lists are kept as JSON text. |
| GraphQL     | An endpoint and a query; see [below](#graphql-source-local-only).                                                                                                                                 |

**Reading settings.** CSV files are written in many ways, so the dialog detects how a file is written and shows the result as settings you can change, with a preview of the first rows:

- the separator (comma, semicolon, tab or pipe);
- the decimal mark, so `1.234,56` can be read as a number;
- lines above the header, such as a title or account details;
- the text encoding (UTF-8, Windows-1254 for Turkish, Windows-1252 or ISO-8859-1 for Western European languages);
- the date order, so day-first (`31.12.2026`) or month-first (`12/31/2026`) dates become ISO dates that the Chart can group by day. A time without a time zone is read as UTC.

The settings can be changed later under **Reading settings** in the Datasets list. Thousands separators count only in strict groups of three, so IBANs and ids stay text.

**Your files stay in your browser.** An uploaded or pasted file is kept in the browser's IndexedDB. The app document, its autosave and its JSON export hold only the file's name and an id, never its rows. If you open an exported app in another browser, the dataset asks you to upload the file again. When the editor starts, stored files that the saved app no longer uses are deleted. If the browser does not allow IndexedDB (some private windows), the dialog says that files last only until the page is closed.

**JSON URLs and CORS.** The app runs in the browser, so it can read a URL from another site only if that server allows it (CORS). Many public APIs do; many private ones do not, and then loading fails with a message that says so. There is no proxy.

**Adding a source type** takes four steps, and the runtime does not change:

1. Add a variant to `datasetSourceSchema` in `src/schema/document.ts`. If documents of the current version cannot hold it, raise the version and add a step to `migrate`.
2. Write a `SourceLoader` for it in `src/data` that returns rows of plain values.
3. Add it to `SourceLoaders` and to the `switch` in `src/data/loader.ts`. TypeScript reports a missing case.
4. Give it fields in the Datasets list (`src/editor/datasets/SourceFields.tsx`) and, to create it, a tab in `AddDatasetDialog.tsx`.

## Converting a PDF

The **From PDF** tab of Add dataset turns the table in a PDF, such as a bank statement, into rows. The result can be added as a dataset or downloaded as a CSV or Excel (`.xlsx`) file.

**The PDF never leaves your computer.** It is read in the browser with [pdf.js](https://mozilla.github.io/pdf.js/), whose code is part of the app and loads from the app's own address the first time a PDF is opened. No PDF data is sent anywhere. A converted PDF is stored like an uploaded CSV file: the rows go to the browser's IndexedDB as CSV, the PDF itself is not kept, and the app document holds only the file's name.

How it works: a PDF has no rows or columns, only pieces of text drawn at positions. The converter groups text at the same height into lines and finds the columns where the lines leave a gap. It then:

- joins a wrapped description to the row above (a line right below a row, with an empty first column and no numbers);
- drops the table header repeated at the top of later pages, and one-line page footers such as "Page 1 of 3";
- passes lines above the table, such as the bank's name, to the CSV reader as lines to skip.

The result goes through the same [reading settings](#data-sources) and preview as a CSV file, so decimal commas and day-first dates are detected the same way. You can choose the pages to read, the column gap (raise it when one column splits in two, lower it when two columns merge), and whether wrapped lines are joined.

**Limits.** Only PDFs with selectable text work. A scanned PDF is a picture of text and would need OCR, which AppForge does not do; the dialog says so. Password-protected PDFs must be unlocked first. Tables with merged cells, or whose columns move from page to page, may need the column gap adjusted and may still not convert cleanly, so check the preview. The converter is tested with synthetic statements only.

## Data mode

**Data** (next to Edit and Preview) shows every row of a dataset without changing it:

- pick a dataset, and search for text in any column (rows that contain every word of the search are shown);
- sort by a column, scroll every row and move through them with the keyboard: this is the app's own Table widget, so large datasets stay smooth;
- **Column summary** lists, for each column, the kind of values it holds (number, date, text, yes/no or mixed), how many cells are empty, how many values are different, and the lowest and highest value of number and date columns;
- **Download CSV** and **Download Excel** save the rows that match the search, with dates and numbers as the app reads them.

Downloads are made in the browser; nothing is uploaded.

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

## How I used AI-assisted development

I wrote the product and technical spec ([`SPEC.md`](SPEC.md)) and the working rules for the AI ([`CLAUDE.md`](CLAUDE.md)): the architecture boundaries, the phase plan, the definition of done, and rules such as "check the current version of every library" and "do not claim numbers that were not measured".

[Claude Code](https://claude.com/claude-code) (Anthropic's coding agent, in the terminal) then implemented the project phase by phase: it stated its plan for each phase before writing code, then wrote the code, the tests, the scripts (data fetch, benchmark, demo recording), the CI and Pages workflows and this README, ran lint, typecheck, tests and build, and reported the results. It asked me when the spec was ambiguous or a decision was mine, for example how to deploy the demo. I reviewed every change, and the commits are kept small so each step can be read on its own.

No other AI tools were used.

## License

[MIT](LICENSE)
