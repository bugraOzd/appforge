# AppForge

AppForge is an open-source, browser-based application builder for small data-bound apps. The goal: drag a filter, a table, a bar chart and a detail panel onto a canvas, bind them to a dataset, and get a working app where the widgets drive each other, without writing code.

The editor produces one versioned JSON document. A separate runtime renders the app from that document.

## Status

**Phase 0 (foundation) only.** The repository has the project scaffold, tooling, CI and the sample dataset. The editor, runtime and widgets do not exist yet. See [`SPEC.md`](SPEC.md) for the scope and phase plan.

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
