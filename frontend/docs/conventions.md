# Frontend conventions

Code style, naming and lint rules for `frontend/`, `admin/` and the `@wattwise/*` packages. The rules shared by every project (Prettier, the pre-commit hook) are under "Code style" in [technical.md](../../docs/technical.md#cross-cutting).

## Lint

ESLint runs once from the root `eslint.config.js` across both apps and every package:

- typescript-eslint `strictTypeChecked` + `stylisticTypeChecked`, `@eslint-react` (`eslint-plugin-react` doesn't support ESLint 10), `eslint-plugin-react-hooks`, and `eslint-config-prettier` last.
- ESLint runs on TypeScript 6 while `tsc` is TypeScript 7; why, and what to watch for, is in [known-issues.md](../../docs/known-issues.md).
- `pnpm lint` runs ESLint with a 4 GB heap (`node --max-old-space-size=4096`, so it works on every OS). Node's default heap is about a quarter of the RAM, capped at 4 GB, and a full typed run of the repo peaks near 2.7 GB: on an 8 GB machine the default (about 2 GB) runs out of memory. 4 GB is what a 16 GB machine gets by default. lint-staged and the Claude lint hook check single files and keep the default.

Three more checks guard the look ([style.md](style.md#donts), [theme.md](theme.md)):

- **Structural checks** (`no-restricted-syntax` in the root config, one shared selector list for `frontend/src`, `admin/src` and `packages/*/src`, **test files included**): the const-arrow rule of [Files and naming](#files-and-naming); the MUI props [v9 removed](theme.md#mui-v9); an import or re-export from `@mui/icons-material` that isn't `@mui/icons-material/<Name>Rounded` (the barrel too); and any `palette.mode` access.
- **No literal style** (`wattwise/no-literal-style`, a local rule in `eslint/rules/no-literal-style.js`): fails on a literal colour (hex, `rgb`/`hsl` and other CSS colour functions, named colours as a colour property or JSX attribute value), box or text shadow, and font family, also as `box-shadow:` or `font-family:` in a CSS string. `none`, `inherit`, `currentColor`, `transparent`, MUI palette names, numbers (indexes into `theme.shadows`) and colour functions fed by a channel token (`` `rgba(${…mainChannel} / 0.12)` ``) pass. It covers the same three folders except `packages/ui/src/theme/`, where the tokens live, each app's `src/app/pwa-manifest.ts` (build-time data read by `vite.config.ts`, whose colours are fixed by "Browser colours" in [architecture.md](architecture.md#appearance), not a mode token), and test files (`*.test.ts`, `*.test.tsx`, `testing/`, `testing.ts`).
- **Rule tests** are in `eslint/style-rules.test.js`, run from the repo root by `pnpm test` (`eslint/vitest.config.js`). A lint-text test (ESLint's `lintText`) needs a path of a real file in the folder it checks, because the typed rules read the project; a virtual path fails with "file not found by the project service".
- **One list per rule.** In flat config a later block that sets the same rule replaces the earlier block's options for overlapping files, so a new structural check joins the one shared `no-restricted-syntax` list.

An import from `vite.config.ts` into `src/` carries the `.ts` extension, or `pnpm build` warns about `configLoader: 'native'`.

## Code style

- **KISS.** The simplest code that meets the story: no option, layer or abstraction nobody needs yet.
- **DRY.** One place per rule or piece of code. A second use moves it down to the shared folder or package ([structure.md](structure.md#where-things-go)); don't copy it.

## Files and naming

- File and folder names are kebab-case: `plan-card.tsx`, `use-plan-filter.ts`, `plans-slice.ts`. Component names inside stay PascalCase.
- One component per file, named after the file.
- **Arrow functions with a default export.** A file whose only export is a function (component, hook or helper) declares it as a `const` arrow function and ends with `export default Name`; importers use `import Name from '...'`, and lazy routes read `.default`. A package's `index.ts` re-exports defaults as `export { default as Name } from './name'`.
- **Several exports in one file** (`lib/i18n.ts`, `config/routes.ts`, `router.tsx`, a package's `create-i18n.ts`) use named exports, and exported functions there are still const arrows: `export const createI18n = (...) => {...}`. Exported types and interfaces stay named.
- **Enforced in part.** ESLint (`no-restricted-syntax`) rejects exported function declarations. That a single-function file uses the default export is checked in review. Non-exported helpers may be declarations.
- A generic arrow in `.tsx` needs `extends` (or a trailing comma, `<T,>`) so it isn't parsed as JSX: `const IconMenu = <Key extends string>(...) => {`.
- **No barrel files** (`index.ts` re-exports) inside an app. Import from the file itself. Packages are imported through their entry point ("Consumed from source" in [architecture.md](architecture.md#shared-packages)).
- Imports inside an app use the `@/` alias for `src/` (`@/features/plans/components/plan-card`); relative imports only within the same feature folder.

## Import rules

The root `eslint.config.js` checks the import rules of [structure.md](structure.md#import-direction) for both apps with `eslint-plugin-import-x` (`eslint-plugin-import` doesn't support ESLint 10):

- A TypeScript import resolver that reads the tsconfig `paths`, so the rules see through `@/` and the `@wattwise/*` source exports. Without it they silently skip those imports.
- `import-x/no-restricted-paths` zones: shared folders can't import `features/` or `app/`, except `testing/` importing `app/provider.tsx`; features can't import `app/`; and no feature can import another. One exception: `lib/i18n.ts` may import `features/<f>/locales/*.json`, and nothing else from a feature (see "Translations" in [structure.md](structure.md#translations)). The feature zones are generated from each app's `src/features/` listing, so a new feature is covered without editing the config. Further zones hold the package graph, and keep the packages from importing an app and one app from importing the other.
- `no-restricted-imports` by package name for the same graph. A zone silently skips an import the resolver can't follow, and a workspace package that isn't a declared dependency isn't guaranteed to resolve; the by-name rule doesn't depend on resolution.
- `import-x/no-cycle`.
- `no-restricted-imports` for `useSelector` and `useDispatch` from `react-redux`, off for `stores/hooks.ts`.
