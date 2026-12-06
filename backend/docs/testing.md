# Backend testing

What each backend layer tests and where those tests live. The layers themselves are described in [architecture.md](architecture.md).

## What to test in each layer

Every layer gets unit tests for the code that needs no database or host, each of a different kind. What does need one is covered by integration and functional tests.

| Layer          | What to test                                                                                                                                                   | How                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain         | Entities, value objects and domain services: the cost engine, time-of-use zones, DST handling, pricing components.                                             | Unit tests. Pure: no mocks, no I/O. Most of the backend's tests live here.                                                                    |
| Application    | Use cases and handlers, validators, pipeline behaviors.                                                                                                        | Unit tests. The ports (repositories, external data sources) are replaced with fakes, so the tests check orchestration logic.                  |
| Infrastructure | Code that needs no database (normalization, password rules, settings validators, filters); EF Core mappings, migrations, repositories, external data adapters. | Unit tests for the first kind. Integration tests against a real PostgreSQL (Testcontainers) for the rest, with external HTTP sources stubbed. |
| Api            | Code that needs no host (error mapping, ProblemDetails customization, settings validators); endpoints, sign-in and permission checks.                          | Unit tests for the first kind. Functional tests through `WebApplicationFactory` and against a real PostgreSQL for the rest.                   |
| Jobs           | Each Hangfire job end to end; the host's wiring (recurring registration, dashboard access, request logging, worker count, settings validation).                | Functional tests through the Jobs host and a real PostgreSQL.                                                                                 |

Rules of thumb:

- Test a behavior in the lowest layer that reaches it. A higher layer tests only what it adds (wiring, status code, ProblemDetails `code`, permissions, real PostgreSQL behavior, stored rows), not the lower layer's rule again.
- Code that needs no database or host is unit tested in `WattWise.Infrastructure.Tests` or `WattWise.Api.Tests`, which reach `internal` types through `InternalsVisibleTo`. `WattWise.Cli.Tests` holds all Cli tests (below). Jobs has no unit project: its few hostless tests (such as `RequestLogLevelTests`) live in `WattWise.Jobs.IntegrationTests`. Use an integration test only for what a unit test can't reach.
- Test conditional logic and error paths, not coverage numbers.
- Endpoints should stay thin and delegate to handlers, so their behaviour is checked by functional tests.

## Test projects

| Project                                    | Kind          | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WattWise.Domain.Tests`                    | Unit          | Domain, including golden-case tests for the calculation engine.                                                                                                                                                                                                                                                                                                                                                                                           |
| `WattWise.Application.Tests`               | Unit          | Application handlers, validators and pipeline behaviors.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `WattWise.Infrastructure.Tests`            | Unit          | Infrastructure code that needs no database: normalization, password rules and hashing, settings validators, the span filter.                                                                                                                                                                                                                                                                                                                              |
| `WattWise.Infrastructure.IntegrationTests` | Integration   | Persistence, migrations and external adapters against PostgreSQL.                                                                                                                                                                                                                                                                                                                                                                                         |
| `WattWise.Api.Tests`                       | Unit          | Api code that needs no host: the error mapping and ProblemDetails customization, the CORS settings validator, the health response writer.                                                                                                                                                                                                                                                                                                                 |
| `WattWise.Api.IntegrationTests`            | Functional    | Endpoints, sign-in and permission checks through `WebApplicationFactory`, ProblemDetails mapping.                                                                                                                                                                                                                                                                                                                                                         |
| `WattWise.Jobs.IntegrationTests`           | Functional    | Each Hangfire job end to end against PostgreSQL with stubbed external sources (rows written, retries, idempotent re-runs), and the host's wiring: recurring registration, dashboard access, request logging, worker count, settings validation.                                                                                                                                                                                                           |
| `WattWise.Cli.Tests`                       | Unit, process | The Cli's internals (`InternalsVisibleTo`), plus a few process tests that run the built `WattWise.Cli.dll` against the shared PostgreSQL fixture and check the exit code, stdout and stderr, and that no secret is printed. The dll is found through the `CliOutputDirectory` assembly metadata (the default `bin/<Configuration>/<TargetFramework>` layout). Keep process tests few: exit code, output and secrets only; everything else is a unit test. |
| `WattWise.Testing`                         | Library       | Not a test project: the shared PostgreSQL and Mailpit fixtures, `TestHostFactory` and `Poll`, referenced by the three integration projects and `Cli.Tests`.                                                                                                                                                                                                                                                                                               |

## Shared PostgreSQL fixture

The integration and functional projects run against a real PostgreSQL started by Testcontainers. The fixture lives in `tests/WattWise.Testing` and sets the database up the way a deployment does, so tests see the same roles, schemas and privileges as production ([deploy/docs/postgres.md](../../deploy/docs/postgres.md)).

- **One container per test assembly.** `PostgresContainerFixture` is an xUnit assembly fixture, declared in each project's `AssemblyFixtures.cs`. It starts the same image as the compose files on a free loopback port, with superuser `admin`.
- **Bootstrap.** It runs `deploy/postgres/bootstrap.sql` with psql inside the container (the file is linked into the build output), then gives `cli`, `api` and `jobs` random passwords.
- **Migrations.** It applies them as `cli` with `-c role=owner`, through `DatabaseMigrator`, the same code `WattWise.Cli migrate` runs ([architecture.md](architecture.md#persistence)). The migrated `wattwise` database then serves only as a template.
- **A clean database per test class.** `DatabaseFixture` is a class fixture: it clones the template (`CREATE DATABASE … TEMPLATE wattwise`), re-applies the database-level grants the bootstrap makes, and drops the clone when the class is done. Test classes run in parallel, each on its own clone.
- **Access per role.** `RoleAccessTests` (Infrastructure.IntegrationTests) checks each role against the matrix in [postgres.md](../../deploy/docs/postgres.md#schemas-and-privileges): a probe table in every schema, data access where the role should have it, `permission denied` where it shouldn't, and no `CREATE TABLE` anywhere. A change to the grants changes that test in the same commit.
- **No 1Password here.** Host, port and passwords are generated per run and live only as long as the container, so the rule that connection settings come from 1Password doesn't apply. Each role's settings reach the code under test as the usual `Database:*` keys (`TestDatabase.ConfigurationFor(role)`).

Writing an integration test:

- Take `IClassFixture<DatabaseFixture>` and connect as the role the code under test uses: `api` for Api code, `jobs` for jobs, `cli` only for migration checks. `DatabaseFixture.BuildServices(role)` gives a service provider with `AddInfrastructure()` wired to the clone.
- ASP.NET Core Identity comes with `AddInfrastructure()`, so `BuildServices(role)` already has `UserManager`. To test expiry, swap the clock with `BuildServices(role, services => services.Replace(ServiceDescriptor.Singleton<IClock>(fakeClock)))`.
- Api tests start the host through `TestHostFactory<Program>` (`WattWise.Testing`, a `WebApplicationFactory` for any web host) with the clone's `api` settings. It runs as Development unless given an `environment`, e.g. `"Production"` to check what is hidden there.
- A test that expects the host to stop at start through `ValidateOnStart` passes `StartupFailureCapture.Decorate` to `TestHostFactory` and asserts with `capture.AssertValidationFailure(exception)`: the host runs on its own thread, so `CreateClient` can surface an `ObjectDisposedException` instead of the validation failure.
- Jobs tests start the Jobs host through the same `TestHostFactory<Program>`, with the clone's `jobs` settings. How to test a job, and why those classes run one host at a time, is in [jobs.md](jobs.md#testing-a-job).
- Tests need Docker running and usable without `sudo` ([setup.md](../../docs/setup.md)). The first run pulls the image.

Atomicity of `ITransactionRunner` is proven only in Infrastructure.IntegrationTests, with a fault injected into a step (a failing interceptor) and state read back in a new scope; a fake runner in Application.Tests proves call order. If `EnableRetryOnFailure` is ever turned on, every runner delegate has to be re-checked for being safe to run again.

## Shared Mailpit fixture

SMTP is never stubbed: email tests send over real SMTP to a Mailpit container and read the message back through Mailpit's API ([email.md](email.md#testing)).

- **`MailpitContainerFixture`** (`tests/WattWise.Testing`) starts the same image as the compose file on fixed free loopback ports, with the same start retries as the PostgreSQL fixture (rootless Docker with pasta), and the `wattwise.tests` label.
- **Settings and client.** It gives the `Smtp:*` keys that point at the container, and a small client over Mailpit's HTTP API that finds a message by its recipient. Tests use a unique recipient each, so they share the container.
- **Used by** `Email/SmtpEmailSender` tests in Infrastructure.IntegrationTests. The sender's failure paths are unit tests against a scripted in-process SMTP server (`ScriptedSmtpServer` in Infrastructure.Tests), because Mailpit can't be told to refuse or stall.
- **Jobs hosts** start with `SmtpTestSettings.Dummy` (StartTls, so it also passes in Production), plus valid `Links` settings; Api hosts need no `Smtp` settings; `TestHostEnvironment` stands in for the host environment in service providers built without a host.

## Testing the pipeline and error mapping

- **Pipeline (Application.Tests).** The test project references `Mediator.SourceGenerator` and calls `AddMediator` with the Application assembly, its own assembly and the same behaviors as the hosts, so tests run the real generated mediator. Test-only requests and handlers live in the test project; no sample use case ships in production code.
- **Error mapping (Api.IntegrationTests).** `TestHostFactory` takes an optional `Action<IServiceCollection>`, applied through `ConfigureTestServices`. `ErrorResponseTests` shares one host per class through `ApiHostFixture`, which uses that hook to register a test-only `IEndpointModule`, `TestErrorsEndpointModule` (endpoints that return each kind of `Error`, throw, or fail to bind), and, for the admin group, `TestAdminEndpointModule : IAdminEndpointModule` (a stand-in until a real admin endpoint exists), a `LogEventCollector` (a Serilog sink, picked up through `ReadFrom.Services`) and a `SpanCollector` (an OpenTelemetry processor). The tests assert only what the host adds to the unit-tested mapping: the ProblemDetails status and `code` through `ProblemDetailsAssertions` (validation's `errors` is pinned in `WattWise.Api.Tests`), that a 500 hides its message, and the framework's own 400, 404 and 405. A new error category adds a case to `ErrorTypeMappingTests` in `WattWise.Api.Tests` and a test to `ErrorResponseTests` ([error-handling.md](error-handling.md#how-to-add-)).
- **Log-leak tests use the Serilog sink.** Serilog clears the logging providers, so a `ListLoggerProvider` sees nothing in the Api hosts. A test that checks that nothing is logged (a body, a value, an address) reads the `LogEventCollector` sink and filters its events by the request's `traceparent` trace id, like the spans below.
- **Logs, traces and export (Api.IntegrationTests).** `RequestLoggingTests` use the same fixture to check that a request writes one log line and one server span, correlated by trace id, and that an exception gives one Error event and a Warning request line ([observability.md](observability.md)). Activity listeners are process-wide, so the `SpanCollector` also sees spans of other test hosts running in parallel: send a `traceparent` and filter collected spans and log events by its trace id, never assert on the whole list. The server span ends after the response is sent, so wait for it with `Poll.UntilAsync`. `ObservabilityValidationTests` check that a malformed OTLP endpoint stops the host. `OtlpExportTests` check that a valid one turns trace export on: `OtlpTestReceiver` is a local HTTP/2 server standing in for the collector, and the test asserts that it received a call to the trace service path (`/opentelemetry.proto.collector.trace.v1.TraceService/Export`), which tells the trace exporter from the log and metric ones.

## Writing tests that catch bugs

A test earns its place by failing for a realistic bug. The `backend-test-writer` and `backend-test-reviewer` Claude Code agents apply these rules.

Assertions:

- Expected values are literals from the spec or worked out by hand (with the arithmetic in a comment when it isn't obvious), never computed by production code or a copy of its logic.
- `NotNull`, `NotEmpty`, a count or "doesn't throw" is never the only check. Assert exact values, exact error codes (`Error.Code`, the ProblemDetails `code`) and exact stored state.
- Never fake the class under test. Fake only boundaries: `IClock` with NodaTime's `FakeClock`, external HTTP sources, SMTP and the ports in Application tests (hand-written fakes, no mocking library). Integration tests never fake `AppDbContext`, repositories or ASP.NET Core Identity.
- One behavior per test, arranged, acted and asserted in separate blocks. Names are sentences (`A_reset_link_sets_the_new_password_and_a_second_use_fails`). Plain xUnit `Assert`; every async call gets `TestContext.Current.CancellationToken`.
- A protected endpoint's 401 test asserts `WWW-Authenticate: Bearer`, not only the status: a handler's own defensive 401 (a missing `sub`) would otherwise pass the test without `RequireAuthorization`.
- One logical assert per test: one `Assert` call. A helper that checks one contract (such as `ProblemDetailsAssertions`) or one `Assert.Equal` on a tuple or record of the outcome counts as one. Precondition checks in Arrange are allowed.
- Variants of one rule go in a `[Theory]` that never branches on its arguments.
- Every reachable branch gets a happy and a sad path, argument guards included. A branch only a production change can reach is named as unreachable.
- An expected value that only the code gives is marked `// characterization: <file:line>` and needs the user's approval.
- No test that can only fail on a rename.
- **Faking time.** Our code takes `IClock` (`FakeClock` in tests). ASP.NET Core Identity's lockout and the Api's JWT lifetime check read a `TimeProvider` from DI; `AddInfrastructure()` registers `ClockTimeProvider` (over `IClock`) for it, so one `FakeClock` drives our code, Identity and the JWT. The hand-written `FixedTimeProvider` (Infrastructure.IntegrationTests) still replaces it in `LockoutTests`.

PostgreSQL integration tests (fixtures: [Shared PostgreSQL fixture](#shared-postgresql-fixture)):

- Never use EF Core InMemory, SQLite, `EnsureCreated` or a hand-built container, Respawn or `DbContext`; they differ from PostgreSQL in constraints, transactions, collation and types.
- Tests in a class share one clone, so each makes unique data (`AccountsTestSupport.UniqueEmail()`, fresh `Guid`s) and asserts on its own rows, never on whole-table counts.
- Run each step in its own scope, as requests do, and read stored state back through a new scope or provider, never the context that wrote it. Api tests assert both the HTTP response and the rows.
- Cover the PostgreSQL behavior the change touches:
  - unique and foreign-key violations map to the right error and status (409, 404, 422), not 500; until a use case maps a violation to an error, assert the SQLSTATE and the exact constraint name;
  - optimistic concurrency: two scopes load and both save (`SaveChangesBarrier`, `CommandBarrier`), exactly one wins;
  - a failure mid-use-case persists nothing;
  - `timestamptz` and NodaTime: `Instant` round trips at microsecond precision (PostgreSQL's limit), Europe/Vilnius local time on 23- and 25-hour DST days, zone boundaries at the exact minute;
  - case-sensitive text and collation in lookups and filters, ASP.NET Core Identity's normalized fields included;
  - `numeric` precision and rounding for money and energy amounts; `jsonb` mapping and queries, if used;
  - stable pagination (`ORDER BY` with a unique tie-breaker);
  - null, empty and missing values in requests and columns.

## Reading test output

When you grep test output, write the Microsoft.Testing.Platform output to a file (or use `--report-trx`) and grep that: grep on piped output once hid a flaky failure.

## Mutation testing

Stryker.NET (`dotnet-stryker`, a local tool: `dotnet tool restore`) changes the production code in small ways and checks that a test fails. A surviving mutant is behavior no test pins down. Settings are in `backend/stryker-config.json`.

- **What is mutated, which tests run.** One source project per run, with the tests that reach it: Domain and Application with their own test projects, Infrastructure with `Infrastructure.Tests` and `Infrastructure.IntegrationTests`, Api with `Api.Tests` only (its integration tests would need Docker for every mutant). Jobs has no run; its host wiring is checked by hand-mutating it in review. Migrations and generated files are excluded.
- **Commands.** Run each from the repo root; reports go to `backend/StrykerOutput/<Project>/reports/` (git-ignored; open `mutation-report.html`). The Infrastructure run needs Docker and takes minutes:

  ```bash
  dotnet stryker -f backend/stryker-config.json -O backend/StrykerOutput/Domain -p WattWise.Domain.csproj -tp backend/tests/WattWise.Domain.Tests/WattWise.Domain.Tests.csproj
  dotnet stryker -f backend/stryker-config.json -O backend/StrykerOutput/Application -p WattWise.Application.csproj -tp backend/tests/WattWise.Application.Tests/WattWise.Application.Tests.csproj
  dotnet stryker -f backend/stryker-config.json -O backend/StrykerOutput/Infrastructure -p WattWise.Infrastructure.csproj -tp backend/tests/WattWise.Infrastructure.Tests/WattWise.Infrastructure.Tests.csproj -tp backend/tests/WattWise.Infrastructure.IntegrationTests/WattWise.Infrastructure.IntegrationTests.csproj
  dotnet stryker -f backend/stryker-config.json -O backend/StrykerOutput/Api -p WattWise.Api.csproj -tp backend/tests/WattWise.Api.Tests/WattWise.Api.Tests.csproj
  ```

  Start Stryker from the repo root: started in `backend/`, it finds the `.slnx`, switches to solution mode and also runs the Docker integration tests.

- **Rules.**
  - A change that adds production code: add `--since:main` (files changed against `main`) or `--mutate "**/Pricing/*.cs"` (a glob, repeatable) to a run.
  - A test-only change (a rewrite) mutates nothing under `--since:main`: use a full run or `--mutate`, never `--since:main`.
  - In a git worktree `--since:main` mutates nothing either (the changed paths resolve into `.git/worktrees/`): scope a run with `--mutate <changed files>`.
  - Use a fresh `-O` output folder for each run. A run that reports 0 % with no killed mutants is a bad run: rerun it from a clean folder.
  - Api's scope runs `Api.Tests` only, so the authorization wiring (`PermissionPolicies`, `RequirePermission`, `EndpointModuleExtensions`) is covered by the integration tests alone; Stryker can't show a gap there.
  - A method with a guard written `is not { } x` loses all its mutants: Stryker's Safe Mode drops every mutant of a method that uses it (the mutated code fails with CS0165, use of an unassigned variable). Where mutation coverage matters, write the guard another way (`x is null`, then use `x`).
  - Every repository and read port has its own test in `Infrastructure.IntegrationTests`, whatever the handler tests above it cover: Application's run fakes the port, so only that test lets Stryker see the adapter.
  - Kill every killable survivor. Record accepted survivors, each with its reason, in the commit.
  - A change must not lower a project's score. The targets are the scores of 2026-11-02: Domain 88.46 %, Application 78.12 %, Infrastructure 57.42 %, Api 51.24 %.
  - `high`, `low` and `break` go under `stryker-config` in `stryker-config.json`; `high` 80 and `low` 60 are Stryker's defaults and only colour the report. A run exits with code 1 below `break`, the floor all four runs must meet: the lowest of their scores rounded down to a multiple of 5. Raise it when killed survivors lift the lowest score past the next multiple.

## Reference tests

Follow these when writing a test in the same project:

| Project                                    | Classes                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `WattWise.Domain.Tests`                    | `Accounts/AccountTests`                                                    |
| `WattWise.Application.Tests`               | `Pipeline/MediatorPipelineTests`                                           |
| `WattWise.Infrastructure.Tests`            | `Persistence/DatabaseSettingsValidatorTests`, `Accounts/PasswordRuleTests` |
| `WattWise.Infrastructure.IntegrationTests` | `Accounts/EmailLinkRedemptionTests`, `RoleAccessTests`                     |
| `WattWise.Api.Tests`                       | `ErrorHandling/ResultHttpExtensionsTests`                                  |
| `WattWise.Api.IntegrationTests`            | `ErrorResponseTests`, `CorsTests`                                          |
| `WattWise.Jobs.IntegrationTests`           | `NoOpJobTests`                                                             |

## Property-based tests

CsCheck generates inputs and shrinks a failing case. Use it where a rule must hold for all inputs, not for single examples:

- Domain calculations (totals, rounding, splitting an amount across periods never loses or invents a cent).
- DST and zone logic: any `Instant` maps to exactly one zone and local time, and back.
- Parsing and mapping round trips: `parse(format(x)) == x`.

Example-based tests of the known edge cases stay; a property adds the cases nobody listed. Properties use `Gen` and `.Sample(...)` inside a normal `[Fact]`. A failure prints a seed (e.g. `Seed = 0ABC...`); rerun that case by passing it as `seed: "0ABC..."` to `Sample`, then keep the seed as a regression test.

## External HTTP stubs

External HTTP sources are stubbed with WireMock.Net, an in-process HTTP server, so tests run the real `HttpClient` pipeline. It is added with E9's ESO grid plan ingestion, the first external source ([epics.md](../../docs/epics.md#e9-grid-plan-domain)).

## Framework

xUnit v3 running on Microsoft.Testing.Platform (MTP). The root `global.json` sets MTP as the test runner, so `dotnet test` uses it. Each test project is an executable (`OutputType Exe`) referencing `xunit.v3.mtp-v2`.
