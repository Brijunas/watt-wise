# Frontend testing

How `frontend/`, `admin/` and the `@wattwise/*` packages are tested and where the tests live. The folders named here are described in [structure.md](structure.md); the commands are in [development.md](../../docs/development.md#running-a-single-test).

## Tools

- **Unit and component tests:** Vitest with React Testing Library, in every app and package. The shared Vitest config is under "Configuration" in [architecture.md](architecture.md#shared-packages).
- **API in tests:** MSW handlers stand in for the backend.
- **Property-based tests:** fast-check ([below](#property-based-tests)).
- **Accessibility:** vitest-axe ([below](#accessibility-tests)).
- **Mutation testing:** StrykerJS ([below](#mutation-testing)).
- **End to end:** Playwright in `frontend/e2e/` ([below](#end-to-end)). It runs locally against the Development stack with `mise run e2e` ([development.md](../../docs/development.md)), not in CI. A story's `/smoke-check` still drives the real system by hand.

## Where tests go

- Unit and component tests sit next to the file: `plan-card.test.tsx` beside `plan-card.tsx`.
- A route's integration test sits next to its route module in `app/routes/`.
- `testing/test-utils.tsx` renders through `AppProvider` from `app/provider.tsx` with a fresh store, so tests use the real provider tree instead of a copy. It takes `session` (`signedIn` or `signedOut`; omitted, the store starts `restoring`) and `language`; `renderRoutesAt(routes, path, { width, session, language })` renders the `routes` it is given (route tests import them from `../router`) in a memory router.
- `renderRoutesAt` raises Testing Library's `asyncUtilTimeout` to 4000 ms for every test that calls it (`setup.ts` restores Testing Library's default, 1000 ms, after each test; a test that builds its own router calls `raiseRouteAsyncUtilTimeout()` from `test-utils.tsx`): the first test in a file pays the cold import of the lazy route module, which can pass 1000 ms on a small machine under the parallel recursive `pnpm test`. It stays below Vitest's 5000 ms test timeout.
- MSW handlers live in `testing/mocks/handlers/`, one file per API resource, so features and routes reuse them. `testing/mocks/server.ts` is the `msw/node` server; `testing/setup.ts` (Vitest `setupFiles`) starts it with unhandled requests failing the test, resets handlers and runs RTL `cleanup` after each test. The API base URL is the fixed `https://api.test` from `testing/runtime-config.ts` ([architecture.md](architecture.md#runtime-config)), and the handlers build their URLs from `env.apiBaseUrl`.
- The deferred-answer and ProblemDetails helpers, `createGate` and `problemResponse`, come from `@wattwise/core/testing` (`msw` is a peer of core); each app's `testing/mocks/handlers/` still holds its own handlers.
- A test that depends on the screen width stubs `matchMedia` with `createMatchMedia({ width })` from `@wattwise/ui/testing` (in an app, through `stubMatchMedia({ width })` in `testing/match-media.ts`): 360 for a phone (bottom bar), 900 for the rail (600 and 1199 are its edges), 1366 for the drawer, and 1920 and 2560 for the content caps. Layout that changes with the breakpoint therefore uses `useMediaQuery`, not CSS `display`, so jsdom renders only the variant under test; a label shown or hidden inside one component may use CSS `display`, and its test reads the emitted CSS rule.
- jsdom limits: it ignores media queries in `getComputedStyle` and doesn't see the cascade, so a responsive or overriding style is read from the emitted CSS rule (`cssFor` in `packages/ui/src/testing/theme-test-utils.tsx`). `enhanceHighContrast` turns some `styleOverrides.root` values into arrays, so tests read them through that file's merge helper `rootStyle`. A Stack zeroes its children's margin-top with a more specific selector, so an override test on a Stack child uses padding. `createTheme(theme, { components: undefined })` crashes, so test helpers leave the key out.
- The locale key check is under "Translations" in [structure.md](structure.md#translations). `flattenKeys` from `@wattwise/i18n/testing` ignores the plural suffixes (`_zero`, `_one`, `_two`, `_few`, `_many`, `_other`), so Lithuanian's extra forms don't fail the parity check.
- Each app's `src/app/font-build.test.ts` builds the app and fails if a Roboto file is in the output.
- Playwright end-to-end tests go in `<app>/e2e/` (today only `frontend/e2e/`); `pnpm test` doesn't run them (Vitest includes only `src/**/*.test.{ts,tsx}`).

## Writing tests that catch bugs

- **Lowest layer that reaches the behaviour.** A pure rule gets a unit test, a component's behaviour a component test, a flow across screens a route test.
- **Both languages.** Every UI test runs in LT and EN. Expectations are literals written by hand, never values read from the locale files.
- **Query like a user.** `getByRole` and labels, `userEvent`. No snapshots; a test id is the last resort.
- **Breakpoints.** A layout that changes with the width is tested at 360 first, then at 900.
- **Mocks.** `vi.mock` of internal modules is allowed. Fake only the boundaries: MSW for the Api, `createGate` for races.
- **Races.** A late answer after navigation, unmount or sign-out changes nothing ([architecture.md](architecture.md#session)); each such path has a `createGate` test. After unmount a late answer shows only as an unhandled rejection (`refetch` on an unmounted query rejects), so a race test registers an `unhandledRejection` spy and removes it in `afterEach`. Every mounted-guard gets a late-answer test, because StrykerJS doesn't remove sub-conditions such as `|| !mountedRef.current`, so a 100% score can miss them.
- **Errors.** Every mapped ProblemDetails error path shows its localized message.

## Property-based tests

fast-check covers a pure rule that must hold for all inputs: zod schemas against the backend's limits, formatters, plural selection, parsing. When a run fails, keep the failing seed as a plain regression example next to the property.

## Parser corpus

The ESO parser's tests ([consumption.md](../../backend/docs/features/consumption.md#parser-s76)) start with `// @vitest-environment node`: fflate under jsdom sees `Uint8Array`s of another realm, and the corpus files are read with `node:fs`. They run under `TZ=UTC` and `TZ=Europe/Vilnius` alike.

- **Layout.** `src/features/consumption/fixtures/eso/corpus/` holds one file per known failure or fix; the manifest `fixtures/eso/corpus.ts` is plain data, an array of `{ file, expect }` with the status, error, question or fix kinds and, for a parsed file, the series count, resolutions and reading counts. It imports types only and nothing Vite-specific, so a Playwright suite can import it too.
- **Adding a case.** Put the file in `corpus/` and its entry in `corpus.ts`; `corpus.test.ts` gives each entry a named test and the Playwright suite a case ([below](#adding-an-incident-file)), so nothing else changes.
- **Route tests.** jsdom has no `Worker`, so the import screen's tests replace `parse-eso-file-in-worker` with `vi.mock`, returning canned `EsoParseResult`s.
- **Binary files.** The ZIPs and the windows-1257, UTF-16 and CRLF files keep their exact bytes: `.gitattributes` marks `corpus/**` as `-text`, so git never converts their line endings. These binary files (CRLF, legacy encodings, ZIPs) come from a one-off generator script kept in a scratchpad, not from Edit or Write: the one sanctioned exception to "write files with Edit or Write only".
- **Memory and size guards.** A guard around a library callback (fflate's `unzip` filter, say) survives mutation unless a test mocks the library and asserts what the callback returns.

## End to end

`frontend/e2e/` holds the Playwright suite of the import's bad-file corpus. It has its own `tsconfig.json` (`pnpm typecheck` runs it after the app's) and reads its settings (`APP_URL`, `API_BASE_URL`, `E2E_USER_EMAIL`, `E2E_USER_PASSWORD`) from `frontend/e2e/.env.op.development` through `mise run e2e`; a missing setting fails inside a fixture with its name, so `playwright test --list` needs none.

- **One case per manifest entry.** `import-corpus.spec.ts` reads `corpus.ts`: each file goes through the real import screen as the smoke user, in its own `e2e-` object that is deleted afterwards, and the stored readings are read back through the Api. A `questions` entry makes two cases, one per answer.
- **What each case checks.** The expected series is `parseEsoFile`'s result in Node, checked against the manifest entry first. A failing file shows its error text with the focus on it and stores nothing; an interpretive file asks and stores nothing before the answer; a parsed file (and a question's answered parse) redirects with its notice and stores the series slot by slot (start, resolution, kWh in thousandths, quality, source) and the permitted power. The texts come from the locale files at run time and the locators are roles and accessible names.
- **One signed-in page.** Playwright runs one worker with one signed-in context per worker: rotating refresh tokens forbid a shared `storageState`. The browser signs in once per run through the sign-in page and every test reuses that page, which signs in again after a lost refresh rotation; the suite's Api calls use a session of their own.
- **Oracles.** The expected readings come from the parser run in Node; there are no sidecar files. A removal dialog must show, and nothing is stored before Continue. Error groups are checked with exact text. Every object starts at 10 kW, so a failed or powerless file must leave the power alone. The removal rule is the e2e's own copy, never a production predicate as the oracle.
- **No trace, no unit tests.** There is no Playwright trace, because it would record the password and the tokens. The suite has no Vitest or StrykerJS of its own. `@playwright/test` is a caret range in the catalog. Each run first deletes the leftover objects named `e2e-…` and touches nothing else; that sweep also deletes another run's objects, so two runs at once (another worktree, say) interfere.

### Adding an incident file

Anonymise the file as the [fixtures README](../src/features/consumption/fixtures/eso/README.md) says, put it in `src/features/consumption/fixtures/eso/corpus/` and add its entry to `corpus.ts`. That adds one Vitest case and one Playwright case (two for a question); nothing else changes.

## Accessibility tests

Rules and tools are in [accessibility.md](accessibility.md). Each new page, and each `@wattwise/ui` component in every state that changes its markup, gets a `vitest-axe` test. `toHaveNoViolations` is registered once in the root `vitest.setup.js` (through `vitest.base.js`); each workspace holds its typings in `src/vitest-axe.d.ts`. jsdom can't check contrast.

## Mutation testing

StrykerJS (the Vitest runner) checks that the tests fail when the code changes. The `frontend-test-reviewer` agent runs it scoped to the changed files and treats a surviving mutant as a should-fix unless it is equivalent.

- Run `TZ=UTC pnpm --filter <workspace> mutation [--mutate src/<file>.ts]`; `TZ=UTC` because the devices dates test fails in Stryker's dry run on an EET machine otherwise. For `@wattwise/ui` add `--concurrency 4 --timeoutMS 60000 --timeoutFactor 4` (the default concurrency timed out). Pass several files as one comma-separated `--mutate "a,b"`, because only the last `--mutate` flag counts, and pass production files only (or add `!**/*.test.ts`): a `src/<dir>/*.ts` glob also mutates the tests. Before reporting a survivor, the reviewer checks the report's JSON itself (`coveredBy`, `killedBy`, the exact literal and column). The config is the root `stryker.config.json`: it mutates `src/**/*.{ts,tsx}` except tests, `testing/` files and `generated/`, so pass `--mutate` explicitly to mutate a `testing.ts`. Thresholds are 80 (high), 60 (low) and 50 (break). Reports go to `<workspace>/reports/mutation/mutation.html`.
- **Run it alone.** `inPlace: true` mutates the source files in place and restores them afterwards, so no other edit, build or test run may go on at the same time: nothing else runs `pnpm test`, `pnpm lint` or `format:check`, and a reviewer reads from a saved diff snapshot or after the run, because the in-place mutants and `// @ts-nocheck` lines would show as false findings.
- **After a killed run** restore every file from `<workspace>/.stryker-tmp/backup-*/` (copy over the tree), then delete `.stryker-tmp`, and check `git status`; a leftover `stryker-setup-*.js` is git-ignored.
