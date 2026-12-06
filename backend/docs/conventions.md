# Backend conventions

Build settings, package management and code style for the .NET solution. The layers and projects are described in [architecture.md](architecture.md).

## Solution and SDK

- **Solution file:** `backend/WattWise.slnx`, the XML solution format that `dotnet new sln` produces by default since .NET 10. It is shorter than `.sln` and merges cleanly.
- **SDK version:** the root `mise.toml` installs the latest .NET SDK (`latest`). The root `global.json` pins the GA SDK (11.0.100), so the `dotnet` CLI, IDEs and CI agree on it:
  - `rollForward: latestFeature` accepts newer feature bands and patches of the same major.
  - `allowPrerelease: false`: .NET 11 is GA, so prerelease SDKs are not picked.
  - `test.runner: Microsoft.Testing.Platform` makes `dotnet test` use MTP (see [testing.md](testing.md)).
- **Why `global.json` is at the repo root:** the SDK looks for `global.json` from the current directory upward, not from the project's folder. Every command runs from the repo root ([development.md](../../docs/development.md)), so a file inside `backend/` would not be found.

## Shared build settings

`backend/Directory.Build.props` applies to every project, so individual `.csproj` files only hold what is specific to them (SDK, references, packages):

| Property                  | Value     | Why                                                                                                                                                                                                                                                          |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TargetFramework`         | `net11.0` | One target for the whole solution.                                                                                                                                                                                                                           |
| `Nullable`                | `enable`  | Nullable reference types everywhere.                                                                                                                                                                                                                         |
| `ImplicitUsings`          | `enable`  | SDK default usings.                                                                                                                                                                                                                                          |
| `AnalysisLevel`           | `latest`  | The built-in .NET analyzers at the default rule set of the current SDK. Individual rules are tuned in `.editorconfig`.                                                                                                                                       |
| `EnforceCodeStyleInBuild` | `true`    | `.editorconfig` code style (IDE rules) is reported during `dotnet build`, not only in the IDE.                                                                                                                                                               |
| `TreatWarningsAsErrors`   | `false`   | A project decision: warnings are reported but don't fail the build. Keep the build at 0 warnings anyway: CI builds with `-warnaserror`, so a warning fails the pull request. A rule that must block the build is set to `error` severity in `.editorconfig`. |

## Package management

Central package management: `backend/Directory.Packages.props` sets `ManagePackageVersionsCentrally` and holds one `PackageVersion` per NuGet package. A `.csproj` lists `<PackageReference Include="..." />` without a version. To add or bump a package, change the version in `Directory.Packages.props` only. The update policy (Renovate from E5C) is in "Dependency updates" in the root [technical.md](../../docs/technical.md).

`backend/nuget.config` clears every inherited package source and adds only nuget.org. This keeps restores the same on every machine and in CI, whatever feeds a developer has configured for other work. With one source, NuGet also doesn't raise NU1507, the warning about central package management with several sources.

## Code style

- **`.editorconfig`:** `backend/.editorconfig` comes from `dotnet new editorconfig`. It doesn't set `root = true`, so it layers on top of the repo-root `.editorconfig` (UTF-8 without BOM, LF, final newline, trimmed whitespace). It adds 4-space indentation for `*.cs`, keeps XML and project files at 2 spaces, and holds the C# code style and naming rules.
- **`dotnet format`** applies `.editorconfig` (whitespace, code style, analyzers). The solution must pass `dotnet format --verify-no-changes`. The pre-commit hook also runs it on staged `.cs` files; see "What happens when you commit" in the root [development.md](../../docs/development.md#what-happens-when-you-commit).
- **One type per file:** each class, record, struct, interface or enum goes in its own file named after it, as the .NET guidelines recommend. Only nested private types may share their parent's file.
- **Sealed by default:** every class is `sealed` unless it is designed as a base class (abstract, with the members meant for overriding). Sealing says the class is changed by editing it, not by deriving from it, lets the JIT devirtualize calls, and keeps an entity's construction under its own control. Removing `sealed` later breaks nothing; adding it later breaks every subclass. The Framework Design Guidelines' "don't seal without a reason" is aimed at reusable libraries, not app code.
- **Unused usings:** IDE0005 is a warning in `.editorconfig`, so `dotnet format --verify-no-changes` and the IDE report unused `using` directives. The build doesn't: on build IDE0005 needs `GenerateDocumentationFile`, so `Directory.Build.props` silences the compiler's `EnableGenerateDocumentationFile` hint instead. For Claude Code, the `backend-unused-usings` hook in `.claude/hooks/` checks each `.cs` file right after it is edited.
- **Build-breaking diagnostics:** most rules are warnings, but a few are set to `error` in `.editorconfig` because they guard correctness:
  - `CS8509` (switch expression doesn't cover every value): a new `ErrorType` must get its HTTP status in `ErrorTypeMapping` ([error-handling.md](error-handling.md#error-categories)). `CS8524` (unnamed enum values) is off, so such switches need no `_` arm, which would hide the missing case.
  - `MSG0001`–`MSG0005` (Mediator source generator: duplicate, invalid or missing handler, invalid message): a request without exactly one valid handler would only fail at runtime. These diagnostics have no source location, which `.editorconfig` severities need, so they are set in `backend/.globalconfig` (`is_global = true`), which applies to every project in the solution.
- **Service registration:** each class library (Application, Infrastructure) has one public entry point, `Add<Project>()` in its `DependencyInjection` class, and registers everything it owns there. A feature's registrations are a private method in that class (Infrastructure's `AddSchemaSteps()` and `AddIdentity()`), never a public extension in a file of their own. A host's `Program.cs` calls one entry point per project it references and never picks a library's features one by one; every host gets the whole library, and a service it never resolves costs nothing. A host's own setup (the Api's CORS, OpenAPI and endpoint modules, the Jobs host's Hangfire storage) stays in extensions in that host's project.
- **Strict JSON bodies** (`ReadingJsonOptions`, [consumption-api.md](features/consumption-api.md#import)). A copy of `JsonSerializerOptions.Strict` rejects unknown and duplicate members and a `null` for a non-null member, but not a `null` element of a collection: the endpoint checks those itself (the import's `series`). `JsonStringEnumConverter` reads names case-insensitively, so an enum that must be exact gets its own converter (as `EnergyType` and `ConflictPolicy` do). An endpoint that reads its body itself, as the import does, is invisible to the OpenAPI generator: it needs `.Accepts<T>("application/json")`, and the converted enums need a schema transformer that lists their values (`OpenApiServiceCollectionExtensions`).
- **JSON files** in `backend/` (`appsettings*.json`, `launchSettings.json`) are formatted by Prettier like the rest of the repo. `bin/`, `obj/` and `TestResults/` are listed in the root `.prettierignore`.
- **Ignored files:** `backend/.gitignore` comes from `dotnet new gitignore`, plus `appsettings.*.local.json` for local secret overrides.
