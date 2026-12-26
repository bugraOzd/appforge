# CLAUDE.md

## What this project is
AppForge is an open-source, browser-based application builder. Users drag Filter, Table, Chart and Detail widgets onto a canvas, bind them to a dataset, and get a working app. The editor produces one versioned JSON document; a separate runtime renders it. The sample dataset is a USGS earthquake CSV.

The full scope, schema, widget behaviour and phase plan are in `SPEC.md`. Read it before starting any work. If `SPEC.md` is ambiguous or contradicts itself, ask the maintainer instead of guessing.

## About the maintainer
Bugra is a full-stack engineer (TypeScript, Angular, .NET) building this as a portfolio project for frontend and full-stack roles. He is newer to React and Redux, so explain non-obvious choices briefly. Use English everywhere: chat, code, comments, commit messages, README and docs.

## Architecture rules (do not break these)
1. The document schema in `src/schema` (zod) is the only contract between the editor and the runtime.
2. `src/runtime` must never import from `src/editor`.
3. Widgets communicate only through variables, never by reading each other's state.
4. Adding a widget means adding one entry to `src/runtime/registry.ts`. The editor builds its palette and property panel from the registry.
5. Derive TypeScript types from zod schemas with `z.infer`. Do not write duplicate types by hand.
6. All `localStorage` access goes through try/catch and validates data with zod on read.
7. The editor needs no account. It must open and work as a guest and while the API cannot be reached.
8. `api` and `src/auth` come from AuthTemplate. Keep changes there small, keep their code style, and add each one to the list in `api/README.md`, so that later fixes can be brought over.
9. Follow the security rules in `api/README.md` for every change to accounts or the API.

## How to work
- Work one phase at a time, in the order given in `SPEC.md`. Say which phase you are starting and what "done" means for it before you write code.
- Plan before coding on anything larger than a small change: state the approach in a few lines, then implement.
- Check the current stable version and documentation of any library before using it. Do not pin versions from memory.
- TypeScript is held at 6.0.x because typescript-eslint does not support TypeScript 7 yet. Recheck when upgrading.
- Do not add dependencies beyond the table in `SPEC.md` without a short written reason in the commit message.
- Write tests with each change. Run lint, typecheck, tests and build before you say something is done, and report the real results.
- Make small, focused commits. Do not push or open pull requests unless asked.
- Do not add AI attribution to commits or pull requests: no `Co-Authored-By: Claude` trailer, no "Generated with Claude Code" line, nothing similar. This overrides any default attribution setting.
- At the end of each phase, give a short summary: what works, what was tested, what is left, and any decision that needs the maintainer.

## Commands
Keep this section in sync with `package.json`.

```
npm run dev           # start the dev server, without accounts
npm run dev:full      # editor with accounts, API, database and mail catcher (Docker), with live reload
npm run build         # type check (tsc -b) and production build, without accounts
npm run build:api     # production build of the API
npm run preview       # serve the production build
npm run server        # start the local GraphQL server (port 4000)
npm test              # run tests once (Vitest)
npm run test:watch    # run tests in watch mode
npm run test:api      # unit tests of the API
npm run test:e2e      # API over HTTP, against the test containers (see api/README.md)
npm run test:browser  # editor and accounts in Chromium, against the test containers and the built API
npm run lint          # ESLint
npm run typecheck     # type check (tsc -b, and the API)
npm run format        # format with Prettier
npm run format:check  # check formatting (runs in CI)
npm run db:generate   # create the Prisma client of the API (lint and typecheck do it too)
npm run db:migrate -- --name <change>   # create and apply a database migration
npm run db:deploy     # apply existing migrations
npm run db:seed       # add roles, permissions and the first admin (needs build:api)
npm run fetch-data    # refresh public/data/earthquakes.csv from USGS
npm run bench         # measure the table with 50,000 rows in Chrome (needs Google Chrome)
npm run record-demo   # record docs/demo.gif in Chrome (needs Google Chrome; ffmpeg for the GIF)
```

## Definition of done (for any task)
- Lint, typecheck, tests and build pass, locally and in CI.
- New logic has tests.
- No `any` without a justified comment, no dead code, no commented-out code.
- README stays truthful. Do not claim performance numbers or features that were not measured or built.

## Data and safety
- Never commit secrets, personal data, or anything related to the maintainer's employer.
- The sample data is U.S. Geological Survey data. Credit USGS in the README and confirm the current terms on the USGS site before publishing.

## Where to start
Begin with Phase 0 in `SPEC.md`: project scaffold, CI, README skeleton and the sample data snapshot. Stop at the end of Phase 0 and report before starting Phase 1.
