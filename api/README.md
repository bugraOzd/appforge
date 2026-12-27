# AppForge API

Accounts for AppForge: registration, email verification, login, password reset, login with Google and GitHub, roles and an audit log. NestJS with Prisma and PostgreSQL. The editor works without it.

## Where it comes from

This folder, `src/auth` and the Docker files come from [AuthTemplate](https://github.com/bugraOzd/auth-template), commit [`6cd6ba4`](https://github.com/bugraOzd/auth-template/commit/6cd6ba4bc654515c525ce8cdd6c7812b5962d5b2), as its command line tool creates a project with `--web react --no-admin-ui`. Later fixes there do not arrive here by themselves. To bring them over, compare that commit with a newer one, apply what changed, and update the commit in this file. Both folders keep the code style of the template (their own `.prettierrc`), so that its patches fit.

The template documents the design: the [routes](https://github.com/bugraOzd/auth-template/blob/6cd6ba4bc654515c525ce8cdd6c7812b5962d5b2/README.md#api), the [threat model](https://github.com/bugraOzd/auth-template/blob/6cd6ba4bc654515c525ce8cdd6c7812b5962d5b2/docs/SECURITY.md) and the [deployment](https://github.com/bugraOzd/auth-template/blob/6cd6ba4bc654515c525ce8cdd6c7812b5962d5b2/docs/deployment.md).

What differs from the template:

| Where                                          | What                                                                                     | Why                                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `api`                                          | npm instead of pnpm, and paths for one folder less                                       | An npm workspace of this repository                                            |
| `api/src/mail`                                 | Name, colors and logo. The test compares them with `index.html` and `src/app/accounts`   | Looks like AppForge                                                            |
| `src/auth/session/start.ts`                    | After a login or logout in another tab, asks the API again instead of reloading the page | A reload drops the undo history and open dialogs of the editor                 |
| `src/auth/pages/message-pages.tsx`             | "Try again" asks the API again instead of reloading the page                             | The same, for work that the browser cannot save                                |
| `src/auth`, tests                              | Import what they use from Vitest, and need no Node.js types                              | This repository has no global test functions                                   |
| `nginx.conf.template`, Content-Security-Policy | Allows requests to every `https:` address, and styles only from files                    | Datasets load from any site. The template needs inline styles only for Angular |
| `nginx.conf.template`, `/assets/`              | Sends `.mjs` files as JavaScript                                                         | nginx does not know the ending, and browsers then refuse the pdf.js worker     |
| `compose.yaml`                                 | Works without a `.env` file                                                              | One command starts everything                                                  |

The admin pages are not included. The API keeps their routes, for users, roles and the audit log.

## Run it

`docker compose up --wait` in the root of the repository starts the editor, the API, the database and a mail catcher. `npm run dev:full` does the same with live reload.

| Address                        | What it is                                    |
| ------------------------------ | --------------------------------------------- |
| http://localhost:5173          | The editor, with accounts                     |
| http://localhost:8025          | Mailpit. All mails arrive here, none are sent |
| http://localhost:3000/api/docs | Every route of the API                        |

To change a setting, copy `.env.example` to `.env`. For Google or GitHub, create an OAuth client with the callback URL `http://localhost:5173/api/auth/google/callback` or `…/github/callback`, and set its ID and secret there. The tests use a stand-in for both providers. Login with real keys has not been tried.

If a port is taken, for example by another PostgreSQL, set `POSTGRES_PORT` in `.env`.

## Tests

```sh
docker compose --profile test up --detach --wait postgres-test mailpit-test
npm run test:api       # unit
npm run test:e2e       # over HTTP, against a real PostgreSQL and Mailpit
npm run build:api      # test:browser runs the built API
npx playwright install chromium   # once
npm run test:browser   # the editor and the account pages, in Chromium
```

Each run creates its own database and drops it at the end. With `WEB_IMAGE`, the browser tests use the production image of the web app, as CI does (see `e2e/playwright.config.ts`).

## Production images

`compose.production.yaml` is an example for one server. It needs a PostgreSQL database, a mail server, a proxy in front that ends TLS, and a `.env.production` as in the [deployment guide](https://github.com/bugraOzd/auth-template/blob/6cd6ba4bc654515c525ce8cdd6c7812b5962d5b2/docs/deployment.md#1-configure) of the template.

```sh
docker compose -f compose.production.yaml build
docker compose -f compose.production.yaml run --rm migrate
docker compose -f compose.production.yaml up --detach --wait
```

CI builds and starts these images. They have not run on a public server.

nginx serves the editor and passes `/api` on, so both share one origin. The login needs that, because its cookies are `SameSite=Lax` and the API allows no other origin.

**Content-Security-Policy.** Scripts, workers and styles load only from the app's own origin. Requests may go to every `https:` address, because CSV, JSON and GraphQL datasets load from any site. The template allows its own origin only.

- **What this costs:** if an attacker got a script into the page, it could send data anywhere. It still could not read the session, which is in httpOnly cookies, but it could act as the user while the page is open.
- **What still protects:** `script-src 'self'` stops scripts from other sites and inline scripts.
- **What does not work:** datasets from `http:` addresses, also the local GraphQL server of this repository. They work in development, which has no policy.

## Security rules

1. Every route needs a session unless it has `@Public()`. List a new route in `test/support/routes.ts` with who may use it.
2. A session is not enough for data that belongs to someone. Put the user ID from `@CurrentSession()` into the query, never one from the request.
3. Validate every input with `validated()` and a `z.strictObject()`.
4. No tokens in the web app, no own cryptography, and no tokens or passwords stored as plain text.
5. Answers must not show whether an email address has an account.
6. No secrets or full email addresses in logs, in the audit log or in Git.
7. Read settings through `APP_CONFIG`, not `process.env`.

## License

MIT, like the rest of the repository. `LICENSE-TEMPLATE` is the license text of AuthTemplate, which has to stay here.
