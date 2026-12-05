# Frontend structure

How code is laid out inside `frontend/` and `admin/`, and how they and the shared `@wattwise/*` packages depend on each other. Both apps use the same structure: Bulletproof React's feature folders with the Redux Toolkit store conventions inside them. The stack and how the packages are built are in [architecture.md](architecture.md); naming and the lint rules that enforce the import rules below are in [conventions.md](conventions.md); tests in [testing.md](testing.md).

## Layout

```
<app>/src/
├── main.tsx             entry point Vite's index.html loads; creates the store, renders AppProvider around App
├── app/                 composition root: wires features together; only main.tsx and testing/ import it
│   ├── app.tsx          root component: the router
│   ├── provider.tsx     AppProvider: store (passed in as a prop), theme and i18n providers
│   ├── router.tsx       createBrowserRouter, lazy route modules
│   └── routes/          one module per route, layout routes (guards); composes features into pages
├── features/
│   └── <feature>/       one business area (see "Features")
│       ├── api/         hooks and selectors over the generated client
│       ├── components/  the feature's UI
│       ├── hooks/       the feature's other hooks
│       ├── locales/     lt.json, en.json: text only this feature shows
│       ├── model/       createSlice files for client state the feature owns
│       ├── schemas/     zod schemas for the feature's forms
│       ├── types/
│       └── utils/
├── components/          app-only shared UI (layouts, app shell pieces)
├── hooks/               app-only shared hooks
├── stores/              root reducer, store function, hooks.ts with the typed hooks
├── lib/                 app-level setup of a library, e.g. lib/i18n.ts registers the app's namespaces
├── locales/             lt.json, en.json: app-wide text no feature owns (nav labels), the `app` namespace
├── config/              env.ts (the runtime config from /config.js), routes.ts (route paths), other constants
├── types/               app-wide types not owned by one feature
├── utils/               app-wide pure helpers, e.g. utils/format-kwh.ts
├── assets/              app-wide static files
└── testing/             test-utils.tsx, mocks/ (MSW server, handlers/<resource>.ts)
```

A feature creates only the subfolders it needs. A subfolder that would hold one file isn't created; the file sits directly in the feature folder until a second one joins it. A hook that wraps a generated endpoint hook or reads the RTK Query cache goes in `api/`; any other hook goes in `hooks/`.

## Features

- **One feature per route section:** the pages under one route prefix belong together. The backend's endpoint groups don't decide it: the sessions endpoints sit in the `/api/v1/auth` group, yet the devices pages are their own feature. A demo or a single page is a feature like any other.
- **Expected first features.** `frontend`: `accounts` (sign-up, confirmation, sign-in, password reset and change), `devices` (sessions), `settings` (the Settings page, linking to change password and devices), `plans`, `consumption` (the Consumption destination: `/consumption`, `/consumption/:id` and, until S7.7, the stub `/consumption/:id/import`; its `parser/` folder is the ESO file parser, run in a Web Worker). `admin`: `accounts` (sign-in and the no-access page), `catalog-review`. Jobs are watched in the Hangfire dashboard, not in the admin app ([technical.md](../../docs/technical.md#admin-application)).
- **Shared sign-in pieces.** Both apps use `SignInFields`, `AccountPage`, `useErrorText` and `useMounted` from `@wattwise/ui`, and `readReturnTo` (the return-to check) from `@wattwise/core`.
- **Worked example (S4.9 sign-in):**

```
packages/ui/src/auth/sign-in-fields.tsx     props only: control, onSubmit, busy, error and link slots; text from the `auth` namespace
packages/core/src/errors/error-messages.ts  ProblemDetails error code -> `errors` key (errorMessage); shared by both apps
packages/ui/src/auth/account-page.tsx       the narrow column of every account page, holding a card with the page's h1
packages/ui/src/hooks/use-error-text.ts     errorMessage + the `errors` namespace -> text
packages/core/src/validation/sign-in-schema.ts
frontend/src/
├── config/routes.ts                        paths.signIn, paths.devices, ...
├── app/routes/
│   ├── protected-layout.tsx                no session -> paths.signIn with state.from, then back to the requested page
│   ├── sign-in.tsx                         redirects a signed-in session to `from`, else renders SignInForm
│   ├── sign-in.test.tsx                    the route's integration test, MSW for the API
│   └── change-password.tsx                 renders ChangePasswordForm inside protected-layout
├── features/accounts/
│   ├── components/sign-in-form.tsx         SignInFields wired to the generated signIn mutation; errors via useErrorText
│   ├── schemas/sign-up-schema.ts           the other forms' zod schemas sit beside it
│   ├── utils/read-sign-in-state.ts         router state -> notice; the path check is readReturnTo (core)
│   └── locales/                            en.json, lt.json: the `accounts` namespace
├── features/consumption/
│   ├── parser/                             a self-contained pure module (no React): the ESO file parser and its Web Worker
│   └── fixtures/                           test data: anonymised ESO exports and the bad-file corpus
├── features/devices/                       the devices page
├── features/settings/                      the Settings page: links to change password and devices
└── testing/mocks/handlers/auth.ts          shared by the accounts tests and the route tests (its helpers come from `@wattwise/core/testing`)
```

## Import direction

Code flows one way: **shared → features → app**. "Shared folders" means every folder in `src/` except `app/` and `features/`.

| From            | May import                                                                        |
| --------------- | --------------------------------------------------------------------------------- |
| `main.tsx`      | `app/`, `stores/`                                                                 |
| `app/`          | everything in the app, `@wattwise/*`                                              |
| `features/<f>/` | its own files, the shared folders, `@wattwise/*`                                  |
| `testing/`      | the shared folders, `app/provider.tsx`, `@wattwise/*`; used only by tests         |
| shared folders  | other shared folders, `@wattwise/*`; `lib/i18n.ts` also the features' locale JSON |

- **No cross-feature imports.** `features/a` never imports `features/b`. When a page needs both, the route module in `app/routes/` composes them. When a feature's component needs another feature's behaviour, the route passes it in as a prop or slot.
- **Data shared between features goes through RTK Query**, not imports: a mutation's tags invalidate the other feature's queries.
- **Links and redirects use `config/routes.ts`**, never `app/router.tsx`, so features can link to any page without importing `app/`.
- **Promote, don't reach across.** Code a second feature needs moves down to a shared folder; code the other app needs moves to a `@wattwise/*` package, following the graph below.

The packages never import an app, and import each other only in this direction, so there are no cycles:

| Package                | May import                            |
| ---------------------- | ------------------------------------- |
| `@wattwise/i18n`       | no other package                      |
| `@wattwise/core`       | `i18n` (message keys and their types) |
| `@wattwise/api-client` | `core` (the base query)               |
| `@wattwise/ui`         | `core`, `i18n`; never `api-client`    |

Because `i18n` imports nothing, `core` → `i18n` can't close a cycle. `core` never imports `api-client`: its store factory receives the API slice as a parameter (for its middleware and `util.resetApiState`), and its token refresh calls the refresh endpoint with `fetch` instead of through a generated endpoint. `ui` stays free of data fetching: a component both apps need takes data and callbacks as props, and each app's feature connects it to the API. It doesn't import React Router either: a component that links, such as `AppShell`, takes the link component and the paths as props.

## Where things go

| Thing                           | Place                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generic or themed UI            | `@wattwise/ui`. Only layouts and pieces used by one app go in `<app>/src/components/`; the look is in [style.md](style.md).                                                |
| A page                          | A route module in `app/routes/` that renders feature components. Pages hold no business logic.                                                                             |
| Route guards                    | Layout routes in `app/routes/` that check the session from `@wattwise/core` (and, in admin, the `admin.access` permission from `/me`). Guards are not route loaders.       |
| A component used by one feature | `features/<f>/components/`                                                                                                                                                 |
| Endpoints                       | Generated into `@wattwise/api-client`. Never call `createApi` in an app.                                                                                                   |
| Cache tags                      | `@wattwise/api-client`: tag types and `providesTags`/`invalidatesTags` with IDs, in one enhanced-API file next to the generated code.                                      |
| Data shaping for one feature    | `features/<f>/api/`: selectors, `selectFromResult` and composed hooks. Features never call `enhanceEndpoints`; it changes the one shared API.                              |
| Client-only state               | A `createSlice` file in `features/<f>/model/`, injected into the root reducer (see "Store").                                                                               |
| Form state                      | react-hook-form, never Redux. Schema in `features/<f>/schemas/`; shared zod helpers in `@wattwise/core`.                                                                   |
| API error messages              | Every ProblemDetails error code maps to an i18n key in `@wattwise/core`; the text is in `@wattwise/i18n`. Features add behaviour, not text.                                |
| Text both apps show             | `@wattwise/i18n`, one namespace per topic (`common`, `shell`, `errors`, `auth`…). A shared namespace is never named after a feature, so it can't collide with a feature's. |
| Text only one feature shows     | `features/<f>/locales/`, namespace named after the feature. Registered in `lib/i18n.ts` (see "Translations").                                                              |
| Text only one app shows         | `locales/`, the `app` namespace: text of the app's shell that no feature owns, such as nav labels.                                                                         |
| Env, route paths, constants     | `config/`                                                                                                                                                                  |
| Static files                    | With the feature that uses them, or `assets/` when shared.                                                                                                                 |

Tags live in the package because they are part of the API contract: both apps need the same ones, and a mutation must invalidate another feature's query whichever lazy routes have loaded.

## Translations

- **No literal text in components.** Every text the user sees comes from a namespace, in both Lithuanian and English; a component never holds it as a string literal.
- **One instance per app, made in `lib/i18n.ts`.** `createAppI18n()` calls `createI18n` from `@wattwise/i18n` with the app's namespaces: `app` from `locales/` and one per feature from `features/<f>/locales/`. The JSON is imported statically and bundled, so the instance is ready synchronously and no component waits for text. `main.tsx` uses the instance the module exports; `testing/test-utils.tsx` calls `createAppI18n()` for a fresh one per test.
- **Keys are type-checked.** `@wattwise/i18n` declares its namespaces in i18next's `ResourceNamespaceMap`, and `lib/i18n.ts` adds the app's to the same interface with `declare module 'i18next'`, typed from the English file. A key that doesn't exist fails `pnpm typecheck`. Name the namespace in `useTranslation('<namespace>')`; without one, keys come from `common`.
- **Both languages have the same keys.** `lib/i18n.test.ts` compares every pair of locale files with `flattenKeys` from `@wattwise/i18n/testing`; a new namespace is added to that test.
- **Plurals use i18next suffixes.** Lithuanian has `_one`, `_few`, `_many` and `_other`; English `_one` and `_other`. The key check ignores the suffixes.
- **Register.** Lithuanian uses the polite "jūs": imperative in body text, infinitive on buttons. Remove a key when its last use goes. The step-by-step is the `frontend-translations` skill.
- **Detection, the stored choice and `<html lang>`** belong to `@wattwise/i18n` ([architecture.md](architecture.md#i18n)); the switch is `LanguageSwitch` in `@wattwise/ui`. Language names shown in the switch are endonyms from `languageNames`, not translated.

## Store

- `@wattwise/core` provides the store factory, the base query and the session slice; `@wattwise/api-client` provides the single API slice. Each app owns its `RootState` and typed hooks because the two apps' state differs.
- **The store factory takes the API slice and the API base URL as parameters.** Each app reads the URL in `config/env.ts` and passes it in; the factory sets it, with the per-store refresh state and the API slice's reset action, as the thunk extra argument (`StoreExtra`) and the base query reads `api.extra.baseUrl`, so configuration stays out of the state. `core` never reads `import.meta.env`; the URL comes from the runtime config ([architecture.md](architecture.md#runtime-config)).
- **The session lives in the store.** The access token is kept in `core`'s session slice, never in a module variable, so a fresh store per test starts in `restoring`; how it is restored, refreshed and cleared is under [Session](architecture.md#session). Redux DevTools would show the token, so the factory takes a `devTools` flag and each app passes `import.meta.env.DEV` ([security.md](../../docs/security.md#tokens)).
- `stores/` holds:
  - the root reducer, `combineSlices(api, sessionSlice).withLazyLoadedSlices<LazyLoadedSlices>()`, with `RootState` derived from it;
  - the app's store function, which calls the `@wattwise/core` factory with that reducer, the API slice, the base URL and the `devTools` flag, and the `AppStore` and `AppDispatch` types;
  - `hooks.ts` with `useAppDispatch` and `useAppSelector`, made from `react-redux`'s hooks with `.withTypes()`. It is the only file that imports `useDispatch` or `useSelector`; everything else uses the typed hooks.
- Features import the typed hooks from `stores/`, which keeps the one-way rule.
- A feature slice extends `LazyLoadedSlices` with `declare module` and injects itself with `const injected = slice.injectInto(rootReducer)`, so the root reducer never imports a feature.
- A lazy slice is missing from the state until its module has run, so `RootState` types it as optional. A feature reads its state only through `injected.selectors` or `injected.selectSlice`, which fall back to the initial state, never through `state.<feature>`.
- `main.tsx` calls the store function once, dispatches `restoreSession()` and renders `<AppProvider store={store}><App /></AppProvider>`. Tests create a fresh store per test with the same function and pass it the same way.

## Why this structure

Chosen in October 2026 over Feature-Sliced Design v2.1 and the plain Redux Style Guide layout:

- **Feature-Sliced Design** checks the architecture with its own linter (Steiger) and leaves the most room to grow, but its layer vocabulary (feature, entity, widget) costs more than an MVP with a thin admin app needs, it has no Redux guide, and it requires an `index.ts` barrel per slice.
- **The Redux layout** covers only state: it has no import boundaries and nothing on routes, forms, i18n or tests.
- **Bulletproof React** keeps the one-way rule with folder names a newcomer reads in minutes. Its known gap, shared UI that needs feature behaviour, is closed by construction here: `@wattwise/ui` can't import an app, so behaviour comes in through props or slots.

Moving to Feature-Sliced Design later stays cheap: `app/routes/` maps to its `pages`, `features/` to `features`, and the shared folders to `shared`.
