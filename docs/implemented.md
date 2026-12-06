# Watt-Wise — Implemented epics

Finished epics, moved here from [epics.md](epics.md) when their last story ships. They are kept for history because commits and pull requests refer to their story IDs; the specs, not this file, describe the current state.

## E1. Repository scaffolding and tooling

Scaffolds the repository structure and the shared JavaScript tooling only. No application is created here: `frontend/`, `admin/` and `backend/` exist as placeholder folders, and the real apps and solution are created in E2 and E3. Delivers the pnpm workspace, root `tsconfig.base.json`, ESLint and Prettier configs, the Husky pre-commit hook with lint-staged, the four shared package skeletons, placeholder `deploy/` and `.github/workflows/` folders and the top-level README. Done when `pnpm install`, `pnpm lint` and `pnpm test` are green on the skeleton and the Commands section of `CLAUDE.md` lists the commands that exist.

### Stories

- **S1.1 Root workspace and git hygiene.** `pnpm-workspace.yaml` listing `frontend`, `admin`, `packages/*`; root `package.json` with `engines` floors and `lint`, `format`, `test`, `build` scripts fanning out with `pnpm -r`; root `mise.toml` providing node (latest LTS), pnpm (latest) and dotnet; `.gitignore`, `.editorconfig`; pnpm enforced via `only-allow pnpm` and `engineStrict` in `pnpm-workspace.yaml`. Done: `pnpm install` succeeds.
- **S1.2 Shared TypeScript, ESLint and Prettier configs and pre-commit hook.** Root `tsconfig.base.json` (strict), ESLint flat config with TypeScript (typescript-eslint, type-checked), React (`@eslint-react`), React Hooks and Prettier integration, Prettier config, and the Husky pre-commit hook running one root `lint-staged.config.js` (ESLint and Prettier on staged files). `lint` and `format` run once from the root. TypeScript 7 provides `tsc` and TypeScript 6 is installed as `typescript` for the lint tooling; see `docs/known-issues.md`. Done: `pnpm lint` and `pnpm format:check` run cleanly, and a commit with a lint error is rejected locally.
- **S1.3 Shared packages skeleton.** `packages/ui`, `core`, `i18n`, `api-client` as `@wattwise/<name>`, `private: true`, entry `src/index.ts` exposed through `exports`, no build step, `tsconfig.json` extending the base, a `vitest.config.js` merging the shared root `vitest.base.js`, `test` and `typecheck` scripts, and one trivial passing test each. Vitest is a root devDependency. No `peerDependencies` yet: the rule that framework libs are peers is recorded in `docs/technical.md`, and each E3 story adds a peer (plus a devDependency for tests) when a package first imports it. `api-client` holds a placeholder export until E3 wires codegen. Done: `pnpm test` and `pnpm typecheck` pass.
- **S1.4 Frontend folder.** `frontend/` created as an empty placeholder with a short README stating the app is created in E3. No `package.json`, so the workspace ignores it.
- **S1.5 Admin folder.** `admin/` created the same way as S1.4.
- **S1.6 Backend folder.** `backend/` created as an empty placeholder with a short README stating the solution is created in E2.
- **S1.7 Placeholder folders and docs.** `deploy/` and `.github/workflows/` with a short README each; top-level `README.md` describing the layout and linking to `docs/setup.md` for setup and checks.
- **S1.8 Fill in CLAUDE.md Commands.** Replace the placeholder with the pnpm commands that exist after this epic, including how to run a single test in a package. Done: every listed command has been executed and works. Delivered as `docs/development.md`, which `CLAUDE.md` imports in its Commands section; the same story made `docs/setup.md` first-time setup only and moved this epic here.

## E2. Backend foundation

Creates `backend/WattWise.slnx` with all `src/` and `tests/` projects, `Directory.Build.props` and central package management, `.editorconfig`, the built-in analyzers (warnings reported, not fatal), and C# formatting added to the existing pre-commit hook. Clean Architecture skeleton with the Domain ← Application ← Infrastructure ← hosts dependency direction enforced. EF Core code-first on PostgreSQL 18.6 with the initial migration. MediatR-style pipeline with the FluentValidation behavior, RFC 9457 ProblemDetails, Serilog + OpenTelemetry, `/health`, OpenAPI + Scalar in non-production. Testcontainers base for integration tests. Hangfire Postgres storage wired into `WattWise.Jobs` with a no-op job and its integration test. Extends `docs/development.md` with the dotnet commands.

### Stories

- **S2.1 Solution and project skeleton.** The developer runs the `dotnet new` scaffolder for `WattWise.slnx`, the five `src/` projects and the five `tests/` projects (Domain.Tests, Application.Tests, Infrastructure.IntegrationTests, Api.IntegrationTests, Jobs.IntegrationTests) so the project format matches the current SDK. Claude then wires project references enforcing Domain ← Application ← Infrastructure ← hosts, adds `Directory.Build.props` (.NET 11, nullable, implicit usings, analyzers, `TreatWarningsAsErrors` off), `Directory.Packages.props` for central package versions, a `global.json` that agrees with the dotnet version in root `mise.toml` (or rolls forward), `.editorconfig` for C# style and a backend `.gitignore`. Api and Jobs are empty hosts that start and stop; one trivial xUnit test per test project. Done: `dotnet build`, `dotnet format --verify-no-changes`, `dotnet test` green.
- **S2.3 Development database, roles and persistence foundation.**
  - `deploy/docker-compose.development.yml` runs PostgreSQL 18.6 (named volume; bind addresses, ports and credentials from 1Password) and pgAdmin.
  - `deploy/postgres/bootstrap.sql`, run by hand once as `admin` (documented in setup.md), creates the least-privilege roles (`admin`, `owner`, `cli`, `api`, `hangfire`, `backup`), the `wattwise` database, the `app` and `hangfire` schemas, default privileges and hardening, as described in [deploy/docs/postgres.md](../deploy/docs/postgres.md).
  - Every connection field (host, port, database, user, password, options) lives in the role's item in the `Watt Wise Development` 1Password vault, and so do the stack's bind addresses and ports and the Api listen URL. Nothing about connections is in the repo. An admin sets role passwords once with psql `\password`, and each app gets only its own role's fields through `op run` and its committed `.env.<environment>` reference file next to the project.
  - `WattWise.Infrastructure` gets `AppDbContext` (schema `app`), the Npgsql provider, NodaTime mapping, snake_case naming, the initial empty migration, and a design-time factory so `dotnet ef` works from the repo (`dotnet-ef` in the root tool manifest).
  - The new `WattWise.Cli` console app (System.CommandLine) has a `migrate` command and is the only thing that applies migrations; the Api never migrates.
  - Done: following the setup.md steps (`docker compose up`, bootstrap, `\password` per role, `WattWise.Cli migrate`), then the Api starts as `api`, giving a migrated database whose objects belong to `owner` and where each role can do only what it should.
- **S2.4 Integration test base.** Shared fixture starting PostgreSQL 18.6 via Testcontainers, running `deploy/postgres/bootstrap.sql`, applying migrations as `cli` through `DatabaseMigrator`, the Infrastructure code `WattWise.Cli migrate` runs, and giving each test class a clean database, used by Infrastructure.IntegrationTests, Api.IntegrationTests and Jobs.IntegrationTests. One Infrastructure test proves the database round trip. `WebApplicationFactory` for Api. One end-to-end test hitting a trivial endpoint proves the wiring. Done: `dotnet test` runs against a real container.
- **S2.5 Request pipeline.** Use cases are Mediator requests (`martinothamar/Mediator`, source-generated, MIT; why in [architecture.md](../backend/docs/architecture.md#request-handling)) with one handler each in Application, returning `Result<T>`. Pipeline behaviors for logging and FluentValidation validation; a validation failure is returned as a `Validation` error, not thrown. No sample endpoint: Application.Tests runs the generated mediator and the real behaviors on test-only requests. Done: an invalid request produces a validation error through the pipeline.
- **S2.6 Error handling and ProblemDetails.** `Result` errors (validation, not-found, unauthorized) and unexpected exceptions mapped to RFC 9457 ProblemDetails with an RFC 9110 `type`, a `code` and a `traceId`, including status-code-only responses such as routing 404s. A test endpoint module in Api.IntegrationTests covers each mapping. Done: every API error response is ProblemDetails.
- **S2.12 Schema and database access review.** Re-evaluate and plan properly the schemas, the database roles and which host reaches which data (Api, Jobs, Cli). The trigger: the `hangfire` role that the Jobs host connects as has no access to the `app` schema, yet jobs are meant to run Application use cases that read and write app data ([architecture.md](../backend/docs/architecture.md#hosts), [postgres.md](../deploy/docs/postgres.md)). Include the Jobs connection budget: Hangfire's pool plus EF Core's must stay under the role's limit ([jobs.md](../backend/docs/jobs.md#sizing)). Plan the model before choosing a fix, then write it into `deploy/docs/postgres.md`, `backend/docs/architecture.md` and `deploy/postgres/bootstrap.sql` and implement it. Done: the access model is documented, and a test proves each host's role reaches exactly the data it needs. Delivered as: `hangfire` renamed to `jobs` with data rights on `app` and `hangfire`, EF's history moved to a `migrations` schema no app role can reach, and per-role connection limits and `MaxPoolSize` dropped in favour of the defaults, so there is no pool budget to keep; `RoleAccessTests` checks the matrix.

## E3. Frontend foundation (frontend + admin + shared packages)

Creates the `frontend/` and `admin/` Vite React TypeScript apps in the workspace. Both PWAs booting with the app shell cached. MUI CSS-variables theme with light/dark/auto, choice in `localStorage` and applied before first paint. React Router shell, RTK Query store. Packages `@wattwise/ui`, `@wattwise/core`, `@wattwise/i18n` (LT/EN) and `@wattwise/api-client` with the `@rtk-query/codegen-openapi` pipeline from the API's OpenAPI document. Vitest + React Testing Library set up in every app and package. Extends `docs/development.md` with the app commands. Runs after E2 because the API client is generated from the real OpenAPI document.

### Stories

- **S3.1 Create the two Vite apps.** `frontend/` and `admin/` as Vite React TypeScript workspace members, a pnpm catalog for their shared versions, the `@/` alias, one smoke test each, and the import rules of `frontend/docs/structure.md` in the root ESLint config.
- **S3.2 Pre-commit hook covers the apps.** Confirmed lint-staged lints and formats staged files in both apps; no config change was needed.
- **S3.3 MUI theme with light/dark/auto.** The CSS-variables theme, `AppThemeProvider` and `ModeSwitch` in `@wattwise/ui`, the `@wattwise/ui/vite` plugin that inlines the before-first-paint script, and `createI18n` with a `common` LT/EN namespace.
- **S3.4 App shell and routing.** React Router 8 in data mode with lazy routes and paths in `config/routes.ts`, the router-free `AppShell` and `NotFound`, the `createMatchMedia` test fake and the `shell` namespace.
- **S3.5 i18n detection and language switch.** Stored choice, then browser, then Lithuanian; typed keys and app namespaces; `LanguageSwitch`; each app's `locales/`.
- **S3.6 RTK Query store and generated API client.** `GET /api/v1/about`, the build-time OpenAPI document, the generated client in `@wattwise/api-client` (`pnpm generate:api`), the base query and store factory in `@wattwise/core`, each app's store, MSW in tests and an `about` page.
- **S3.7 Forms foundation.** zod helpers and encoded validation-message keys in `@wattwise/core`, the shared `validation` namespace, and `FormTextField`/`FormPasswordField` in `@wattwise/ui`, with a test-only demo form.
- **S3.8 PWA.** `vite-plugin-pwa` in both apps: manifest, generated icons, app-shell precaching, a network-only `/api` rule and the `UpdatePrompt`. Lighthouse dropped its installability audit, so it was checked in the browser.
- **S3.9 Runtime API config.** The API base URL comes from a runtime `/config.js` instead of the build, so one image runs in every environment; each app's dev server gets its settings from 1Password through `.env.op.development`. Decided after research, recorded in technical.md.
- **S3.10 App commands in development.md.** The app dev, build, preview, icon and single-test commands, each run and checked.

## E4. Accounts and authentication

ASP.NET Core Identity with email and password: an account signs in only after confirming its email, and a forgotten password is reset through an emailed link. JWT access token plus a rotating refresh token in an httpOnly cookie; each sign-in is a session the user can see and end, one device at a time or everywhere at once ([security.md](security.md)). Transactional email over SMTP: Mailpit in Development and Testing, Brevo in Staging and Production ([technical.md](technical.md#cross-cutting)). Roles with permissions on the account; the `Admin` role's `admin.access` permission guards `/api/v1/admin`, and the role is granted with a `WattWise.Cli` command. Sign-up, sign-in, password and device pages with protected routes in the frontend; sign-in in the admin app. The account model leaves room for OAuth logins later without exposing them. Rate limiting on the `/api/v1/auth` endpoints and how the Hangfire dashboard is reached stay in E6. The backend stories (S4.2–S4.7) build on E2 and S4.1; the app stories (S4.8–S4.10) need E3's routing, forms, i18n and generated API client. Every story puts its code in the `Accounts/` folders, adds its section to [backend/docs/features/accounts.md](../backend/docs/features/accounts.md) and uses its [vocabulary](../backend/docs/features/accounts.md#vocabulary).

### Stories

- **S4.1 Account model.** ASP.NET Core Identity on `AppDbContext`: the `Account`, roles with permissions, single-use hashed email-link tokens.
- **S4.2 Email sending and S4.3 Registration and confirmation.** The `IEmailSender` port with LT/EN Fluid + MJML templates over MailKit; the email outbox sent by the Jobs host; `/auth/register`, `/auth/confirm-email` and `/auth/resend-confirmation`.
- **S4.4 Sign-in, refresh and sign-out; S4.5 Password reset and change; S4.6 Sessions.** The 15-minute JWT and rotating refresh token in an httpOnly cookie, `/me`, the password endpoints, and the session list and ending endpoints.
- **S4.7 Admin role and permission.** The `admin.access` permission guarding `/api/v1/admin` and the `WattWise.Cli admin grant|revoke` commands.
- **S4.8 Token handling in the clients.** The session in `@wattwise/core`: token in memory, restore, refresh and retry inside a Web Lock.
- **S4.9 Frontend account pages.** Sign-up, confirmation, sign-in, password reset and change, and the devices page, with protected routes.
- **S4.10 Admin app sign-in.** Sign-in and sign-out in `admin/`, an `admin.access` guard from `/me`, a no-access page, and the forgot-password link to the frontend through the new `FRONTEND_URL` setting. The shared sign-in pieces moved to `@wattwise/ui` and `@wattwise/core`.

## E5A. Visual identity

Brings both apps to the look in [style.md](../frontend/docs/style.md) and the shell in [layout.md](../frontend/docs/layout.md): the logo palette in light and dark, a glow the user can switch off, Red Hat Display everywhere, the user's logo, and Material 3 breakpoints with a rail and capped content. E5A builds the MUI theme in `@wattwise/ui` from style.md and moves both apps onto it, following MUI's own guides ([theme.md](../frontend/docs/theme.md#mui): tokens and variants in the theme, nothing styled per component); every story wrote MUI v9 code ([theme.md](../frontend/docs/theme.md#mui-v9)). The results, chart and state patterns in layout.md are built by the epics that own those screens (E8, E14).

### Stories

- **S5A.1 Design tokens and font.** The light and dark palettes, gradients, glow, shape and type tokens as the MUI theme, and Red Hat Display.
- **S5A.2 Glow switch.** The user's glow on/off choice, applied through `data-glow` and kept across visits.
- **S5A.3 Logo.** The user's logo as the `WwLogo` component, in lockups for light, dark and mono.
- **S5A.4 App shell layout.** The shell: bottom bar, rail and drawer, capped content with a side column, and the minimal signed-out app bar.
- **S5A.5 Existing pages in the new look.** Every existing page and the update prompt use only mapped MUI components, variants and `Ww` components: `h1` titles, cards for account pages, Settings and about, themed Alerts and Snackbar, outlined secondary buttons, and one primary button per form.
- **S5A.6 Component variants.** The custom variants (highlighted card, segmented choice, chips, typography) in the theme.
- **S5A.8 Themed @wattwise/ui components.** The `Ww` components styled through the theme's slots, with their types registered in `mui-augmentation.ts`.

## E5B. Development environment

Made running Watt-Wise the same on every machine: in containers by default, including on the developer's laptop vidar, with the host-run flow kept as an option. It delivered the pull request workflow (the first CI), the Docker images of api, jobs, cli, frontend and admin with a `dev` and a runtime target, a one-command `setup`, the containerized Development stack with an automated first start, VS Code debugging, and tethys, the dev VM on saturn that runs Development remotely ([technical.md](technical.md#hosting-and-operations)). The toolchain stays on the host: Claude, Codex, Orca, the pre-commit hook, Testcontainers and the IDE need it. The social card image was dropped for good.

### Stories

- **S5B.1 Pull request workflow.** The first CI: the checks on every PR to `main`, whose ruleset requires the `ci` check.
- **S5B.2 Backend images.** A `Dockerfile` for the Api, Jobs host and Cli with a `dev` and a non-root runtime target, on Azure Linux 4.0.
- **S5B.3 Frontend images.** A `Dockerfile` for `frontend/` and `admin/`: a runtime image built once for every environment, configured at start.
- **S5B.4 Setup installer.** `./setup` set up a Fedora machine that has only git and Docker. Superseded by the OS-independent setup: `./setup` is gone, replaced by `mise run setup` ([setup.md](setup.md)).
- **S5B.5 Containerized development stack.** The Api, Jobs host and both web apps run in the Compose stack from the `dev` targets with the tree bind-mounted.
- **S5B.6 Automated first start.** `db-init` and `cli` one-shots set up the database, migrate and seed on the first `up`.
- **S5B.7 VS Code debugging.** Attach configs for the Api and Jobs containers and browser configs for the two apps.
- **S5B.8 Dev VM tethys.** `deploy/provision/dev-vm.sh` provisioned the dev VM; it was reached over SSH only. Superseded by the OS-independent setup: the script and its CI check are deleted, hardening a remote machine is its owner's job, and the remote-machine guidance stays in [environments.md](../deploy/docs/environments.md#a-remote-machine).

## E7. Consumption objects and ESO import

Any number of consumption objects per account, with create, rename and delete, and the import of one Mano ESO file at a time (a `.csv`, or a `.zip` holding exactly one). The browser parses the file, leaves out personal and unneeded data after a notice, fixes only what is lossless and asks about anything that changes meaning; the Api takes compact JSON series, reports a dry run and commits under the chosen conflict policy in one transaction. The readings of both energy types can be listed, added, edited and deleted. The rules are in [product.md](product.md#consumption-data), [technical.md](technical.md#data), [security.md](security.md#consumption-import), [consumption.md](../backend/docs/features/consumption.md) and [consumption-api.md](../backend/docs/features/consumption-api.md). The import has no upload rate or size limits until S6.1 in E6; a production incident adds its anonymised file to the corpus ([testing.md](../frontend/docs/testing.md#adding-an-incident-file)).

### Stories

- **S7.1 ESO export and consumption model.** The format, the readings model and the anonymised fixtures, documented in `consumption.md`.
- **S7.2 Consumption objects.** The `ConsumptionObject` aggregate and its list, create, update and delete endpoints.
- **S7.3 Import endpoint.** The `Reading` entity, the pure `ReadingImportPlanner` and `POST /consumption-objects/{id}/imports` with `dryRun` and a conflict policy.
- **S7.4 Readings API.** List in pages with a cursor, add, edit, delete one and delete a range, all under the object's row lock.
- **S7.5 Consumption objects pages.** The Consumption destination, the objects list and each object's page.
- **S7.6 ESO parser and bad-file corpus.** `parseEsoFile`, pure and in a Web Worker, and the corpus of known bad files with its manifest.
- **S7.7 Import flow.** The import screen: a progress circle, the questions as dialogs, the redirect and the error panel.
- **S7.8 Readings page.** The readings region on the object's page: range, day groups, load more, add, edit and delete.
- **S7.9 Playwright bad-file suite.** A local Playwright suite in `frontend/e2e/` (`mise run e2e`) that feeds every corpus entry through the import screen on the Development stack and reads the stored readings back through the Api.
