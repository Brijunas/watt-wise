# Consumption

A consumption object is a place whose electricity use the user tracks (a home, a summer house), and its readings are the energy taken from or returned to the grid in each 15-minute or hourly slot. The readings come from an import of the Mano ESO export or from the user's own edits. This doc holds the model, the conflict rules and the ESO export format with the parser's rules; the endpoints are in [consumption-api.md](consumption-api.md). What the product promises is in [product.md](../../../docs/product.md#consumption-data), the security rules in [security.md](../../../docs/security.md#consumption-import) and the whole-system data decisions in [technical.md](../../../docs/technical.md#data). The stories S7.2 to S7.4 build the backend, S7.6 and S7.7 the browser side ([epics.md](../../../docs/epics.md)).

## Vocabulary

| Write                                                     | Meaning                                                                                                          | Don't write                                  |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| consumption object; `Consumption` for folders and the doc | a named place of an account whose readings are kept                                                              | "meter", "site", "home"                      |
| reading                                                   | the kWh of one slot of one energy type of one object                                                             | "row", "record", "data point"                |
| series                                                    | the readings of one energy type over a range at one resolution, as the import sends them                         |                                              |
| energy type `P+` / `P-`                                   | `P+` is energy taken from the grid (consumption); `P-` is energy returned to the grid (a prosumer's solar plant) | "generation", "export", "import"             |
| resolution                                                | the length of a reading's slot: 15 or 60 minutes                                                                 | "granularity", "interval"                    |
| source                                                    | `imported` (written by an import) or `manual` (added or edited by the user)                                      |                                              |
| quality                                                   | `measured` (ESO's `Faktinis`) or `estimated` (ESO's `Prognozuotas`)                                              | "forecast", "actual"                         |
| permitted power                                           | the object's `Leistinoji galia, kW`: the power its grid connection allows, optional                              | "contracted power", "capacity"               |
| import                                                    | one request that writes the series of one file to one object                                                     | "upload" (the file never leaves the browser) |
| dry run                                                   | an import with `dryRun` set: it counts and writes nothing                                                        | "preview", "simulation"                      |
| conflict policy                                           | what an import or a manual add does with a stored reading that differs: `overwrite` or `fillMissing`             | "merge mode"                                 |

## Where the code lives

The feature's word is `Consumption` in every project ([architecture.md](../architecture.md#folders)): a `Consumption/` folder in Domain, Application, Infrastructure and Api, and the same in the test projects. The browser side lives in the frontend's `consumption` feature ([structure.md](../../../frontend/docs/structure.md#features)); the parser is in its `parser/` folder ([below](#parser-s76)).

S7.2's types:

- **Domain:** `ConsumptionObject` (`Create`, `Update`, `NormalizeName`).
- **Application:** `ListConsumptionObjectsQuery`, `CreateConsumptionObjectCommand`, `UpdateConsumptionObjectCommand` and `DeleteConsumptionObjectCommand` with their handlers, a validator for the create and the update, `ConsumptionObjectSummary`, `ConsumptionErrors`, the ports `IConsumptionObjectRepository` and `IConsumptionQueries`, and `UniqueConflictException` (beside `ConcurrencyConflictException`).
- **Infrastructure:** `ConsumptionObjectConfiguration`, `ConsumptionObjectRepository` and `ConsumptionQueries`; `UnitOfWork` turns a PostgreSQL unique violation into `UniqueConflictException`.
- **Api:** `ConsumptionEndpointModule` with `CreateConsumptionObjectRequest`, `UpdateConsumptionObjectRequest` and `ConsumptionObjectResponse`.

S7.3's types:

- **Domain:** `Reading` (`Create`), the enums `EnergyType` (with `EnergyTypeCodes` for `P+` and `P-`), `ReadingSource`, `ReadingQuality` and `ConflictPolicy`, `ImportSeries` (`SlotStart`, the one place an index becomes a UTC instant), `ImportBounds`, and the pure `ReadingImportPlanner` that returns an `ImportPlan` with its `ImportSample`s; `ConsumptionObject.SetPermittedPower`.
- **Application:** `ImportReadingsCommand` with `ImportReadingsCommandHandler`, `ImportReadingsCommandValidator` and `ImportSeriesValidator`, `ImportSummary`, `PermittedPowerChange`, the port `IReadingRepository` and `IConsumptionObjectRepository.GetForUpdateAsync`.
- **Infrastructure:** `ReadingConfiguration`, `ReadingColumnText` (the text of the enum columns, shared by EF and the bulk insert), `ReadingRepository` (a parameterized delete and a binary `COPY` on the transaction's connection) and the `FOR UPDATE` read of `ConsumptionObjectRepository`.
- **Api:** the import endpoint in `ConsumptionEndpointModule`, `ImportReadingsRequest`, `ImportSeriesRequest`, `ImportReadingsResponse`, `ImportSampleResponse`, `PermittedPowerChangeResponse`, the `Json/` folder (`ReadingJsonOptions`, the converters of the energy type, the conflict policy, the source, UTC times and the capped arrays) and a schema transformer in `OpenApi/` that gives those enums their values.

S7.4's types:

- **Domain:** the pure `ManualReadingPlanner` (`PlanAdd`) with its `ManualReadingPlan` and `ManualReadingOutcome`, and `ReadingRange` (Vilnius days to a UTC span, the zone's one constant).
- **Application:** `ListReadingsQuery`, `AddReadingCommand`, `EditReadingCommand`, `DeleteReadingCommand` and `DeleteReadingRangeCommand`, each with a handler and a validator, the results `ReadingSummary`, `ReadingsPage`, `ReadingExtent` and `AddedReading`, `ConsumptionErrors.ReadingNotFound`, and the new members of `IReadingRepository` (`UpdateKwhAsync`, `DeleteAsync`, `DeleteRangeAsync`) and `IConsumptionQueries` (`GetReadingsPageAsync`, `CountReadingsAsync`, `GetReadingExtentAsync`). `ReadingQueryText` parses the query values for validators and handlers alike.
- **Infrastructure:** the new members in `ReadingRepository` (`ExecuteUpdate` and `ExecuteDelete`) and `ConsumptionQueries` (a keyset page over the primary key).
- **Api:** the readings endpoints in `ConsumptionEndpointModule`, `AddReadingRequest`, `EditReadingRequest`, `ReadingResponse`, `ReadingsPageResponse`, `AddReadingResponse` and `DeleteReadingRangeResponse`, `ReadingBody` (the strict body reader), the `ReadingQualityJsonConverter` and `ManualReadingOutcomeJsonConverter`; `ImportJsonOptions` became `ReadingJsonOptions`, which the import, add and edit bodies share.

## Model

- **`ConsumptionObject`**: id, account id, name, normalized name and permitted power (kW, plain `numeric` with no precision, nullable). Another aggregate of the account; deleting the account or the object deletes its readings. The table `app.consumption_objects` has a foreign key to the account with cascade delete and a unique index on account id and normalized name.
- **`Reading`**: object id, energy type, UTC start (`timestamptz`), duration (15 or 60 minutes), kWh (`numeric(12,3)`), source and quality. The key is object, energy type and UTC start, and readings of one object and energy type never overlap: an hour is never stored at two resolutions.
- **The table `app.readings`:** columns `object_id`, `energy_type` (text `P+` or `P-`), `start_utc`, `duration_minutes` (`smallint`), `kwh`, `source` (`imported` or `manual`) and `quality` (`measured` or `estimated`), primary key (`object_id`, `energy_type`, `start_utc`). Its foreign key to `consumption_objects` cascades on delete, so deleting an object or the account deletes its readings. Check constraints: the duration is 15 or 60, the start is a whole multiple of the duration since the epoch, kWh is at least 0, and the energy type, source and quality are among their stored values.
- **No overlap is kept in code.** An hour and its quarters have different keys, so the key can't stop them overlapping, and an exclusion constraint would need the `btree_gist` extension (a privilege and bootstrap change). Instead every write of readings runs in a transaction that first locks the object's row (`SELECT … FOR UPDATE`), and plans against the readings read after the lock. Two imports of one object run one after the other, and an update or delete of the object waits for the import.
- Readings are stored at the resolution they arrive in, never summed or split. Time is UTC in storage; Europe/Vilnius days exist only at the edges (range dates of the readings endpoints, the ESO file's offsets).
- Both tables are in the regenerated `Initial` migration ([architecture.md](../architecture.md#persistence)).

## Bounds and names

- kWh is at least 0 with at most 3 decimals (by value) and at most 999999999.999, the bound of `numeric(12,3)`.
- One import spans at most 37 months. A start is aligned to its resolution (a quarter hour or an hour).
- A range of the readings endpoints is at most 37 months of Vilnius days, with days from year 1 to 9000 and a manual reading's start from year 1 up to the end of year 9000 in Vilnius (`ReadingRange.IsValidStart`, so every stored reading is listable and no value leaves NodaTime's, `DateTimeOffset`'s or PostgreSQL's range); a list page holds at most 1000 readings.
- The name is trimmed, 1 to 60 characters, and unique per account ignoring case. The 60 counts UTF-16 code units (C#'s string length, the same as a JavaScript string's `length`, so the frontend's `maxLength` agrees); PostgreSQL's `varchar(60)` counts code points, so a valid name always fits. Uniqueness is on the **normalized name**: the trimmed name in NFKC form, lowercased invariantly, computed in .NET (`ConsumptionObject.NormalizeName`) so it doesn't depend on the database's locale. The column has no length limit, because NFKC can lengthen a name. A create or rename onto a taken name answers `Consumption.NameTaken`; a race between two requests is caught by the unique index and answers the same. A rename that only changes the case of the object's own name succeeds.
- Permitted power is greater than 0 with at most 3 decimals (by value: `1.500` is fine), or empty (`null`). It is stored as an unbounded `numeric`, so a large value is valid and never a 500.
- `permittedPowerKw` is read with strict number handling: a quoted number (`"5"`) is a 400, and the OpenAPI schema says `number`, not `number | string`. This is an attribute on the request properties, not a change to the Api's JSON settings. The same attribute on the response record changes nothing on output; it is there only so the OpenAPI schema says `number`.
- Validation messages never repeat the submitted value ([security.md](../../../docs/security.md)).

## Conflict rules

- A dry run counts and writes nothing. The commit recomputes everything and applies the policy in one transaction; a failure part-way through rolls it back. A dry run is a snapshot read without a lock, so the commit's counts may differ if the readings changed in between.
- **One planner for both.** The dry run and the commit run the same pure `ReadingImportPlanner` (the handler's `PlanAsync`): the dry run on a plain read with no transaction and no lock, the commit after it has locked the object's row, so a dry run shows what the commit would write if nothing changed. For each series the commit then writes with one `DELETE` of the replaced starts (EF's `Contains` on an array, which Npgsql sends as `= ANY`) and one binary `COPY` of the new readings, both on the transaction's connection, and changes the permitted power with the same `SaveChanges`. The manual add has no dry run and uses the `ManualReadingPlanner` instead (`PlanAdd`), then the same delete and `COPY` under the same lock.
- **Identical readings** (equal kWh by value; for mixed resolutions the sum of the quarters) are never asked about and never rewritten.
- **Differing readings** follow the policy. `overwrite` replaces the stored value and is the UI's default; `fillMissing` keeps stored readings and writes only the slots with none. An overwritten reading takes the file's source (`imported`) and quality.
- **Finer always wins** when an hour and its quarters carry the same energy; the rules for mixed resolutions are below.
- **Permitted power** is filled when the object has none and updated when the file's value differs, under either policy (the policy is about readings). The summary reports the change, and the user can edit the power at any time.
- A manual add follows its own rule, not the planner's: see Readings in [consumption-api.md](consumption-api.md#readings).

How the planner counts ([`ReadingImportPlanner`](#where-the-code-lives), per series):

- **Counts are in file readings**, the non-null slots. A `null` slot counts as nothing, and a stored reading in a `null` slot stays, except as the next rule says for a stored hour.
- **Same resolution:** equal kWh is identical and not written; a different kWh is differing and the policy decides; an empty slot is new and written.
- **File quarters over a stored hour** (also an hour a series only partly covers, at its edge): the hour is compared with the sum of the file's non-null quarters in it. Equal sums: finer wins whatever the policy, the hour is replaced by the quarters, which count as identical and are written; a stored `manual` hour is replaced by `imported` quarters and is not counted as a manual edit, since the energy is unchanged. Different sums: each quarter counts as differing; `overwrite` swaps the hour for the quarters, `fillMissing` keeps the hour. A stored hour that the file's quarters cover only in part (some quarters `null`, or the series ending inside the hour) is compared with the sum of the file's non-null quarters and, when replaced (an equal sum, or `overwrite` on a different one), is replaced as a whole by those quarters.
- **A file hour over stored quarters** (1 to 4 present): compared with the sum of the quarters present. Equal: identical, the quarters stay and nothing is written. Different: the hour counts as 1 differing; `overwrite` deletes the quarters and writes the hour, `fillMissing` keeps them.
- **Manual edits:** a differing group counts in `differingManualReadings` (by the same units as `differingReadings`) when any stored reading in it has the source `manual`. An identical group is never counted, whatever its source.
- **Samples:** the first 5 differing groups in time order, `P+` before `P-`. A group of mixed resolutions is shown at the hour, with the stored sum or hour against the file's sum or hour. `storedSource` is `manual` when any stored reading of the group is.

## ESO export format and parser rules

Nothing public documents the Mano ESO export; this section records what the owner's real exports showed. The raw exports never enter git; the anonymised fixtures are in `frontend/src/features/consumption/fixtures/eso/`, with the bad-file corpus in its `corpus/` folder.

**Kinds.** Only `Valandiniai` (hourly or 15-minute) is accepted. The parser tells the kinds apart by their header and rejects the other two with guidance to export "Valandiniai" in Mano ESO:

- `Dieniniai` (daily, by tariff zone) has a `Produkto rūšis` column and daily timestamps.
- `Suminiai` (monthly, by billing product code) has a `Priskaitymo periodas` column with no offset, and its data rows are one field longer than its header.

**Delivery.** A ZIP named `EE_suvartojimo_duomenys[<from>-<to>].zip` holds exactly one CSV, which unzips to about 30 MB for a one-year 15-minute file. The browser accepts the ZIP or the CSV.

**Layout.** UTF-8 with a BOM, LF line endings, `;` as the delimiter and the header on line 1 with no preamble. `Valandiniai` quotes every field, empty ones included (`""` for `Skaitiklio nr.`); `Dieniniai` leaves some unquoted, so the parser does real quote handling. Numbers use a decimal point with exactly 3 decimals.

**The 14 `Valandiniai` columns**, in order: `Vartotojo kodas`, `Objekto nr.`, `Asmens / įmonės kodas`, `Asmens vardas pavardė / įmonės pavadinimas`, `Objekto pavadinimas`, `Objekto tipas`, `Objekto adresas`, `Leistinoji galia, kW`, `Viso skaitiklių`, `Skaitiklio nr.`, `Data, valanda`, `Energijos tipas`, `Suvartojimas`, `Kiekis, kWh`.

**Rows.**

- `Data, valanda` is ISO 8601 with an offset and marks the slot start (`2025-12-04T00:15:00+02:00`).
- The file holds one block per energy type, in the order `P+`, `P-`, `Q+`, `Q-`. `P-` may start later than `P+`: before a solar plant existed there are no rows, not zeros. Zeros are real readings.
- `Suvartojimas` is `Faktinis` (measured) or `Prognozuotas` (an ESO estimate, rare).
- Resolution: a 3-year export is hourly and 1-year exports are 15-minute. An hourly value equals the sum of its four quarters.

**Daylight saving.**

- March: the day has 23 hours (92 quarters), which is correct.
- October: ESO has no row for the first 03:00 local hour (`03:00+03:00`, which is 00:00Z, or its four quarters). Its energy sits in the `03:00+02:00` row, about double, and the day total still equals ESO's daily export.
- Decision (owner, 2026-12-04): the merged row is stored as ESO gives it, a normal reading with the merged value, and there is no reading at 00:00Z. The parser asks nothing about it. The cost engine (E13) therefore sees two hours of energy in one hour, which the owner accepted.

**Allow-list.** Only these survive the browser: `Data, valanda`; `Energijos tipas` (`P+` and `P-` kept); `Suvartojimas`; `Kiekis, kWh`; and `Leistinoji galia, kW`, which goes to the object. Everything else is removed and listed in the removal notice: `Vartotojo kodas`, `Objekto nr.`, `Asmens / įmonės kodas` (a national personal code), the name, `Objekto pavadinimas`, `Objekto tipas`, `Objekto adresas`, `Viso skaitiklių`, `Skaitiklio nr.`, the `Q+` and `Q-` rows (reactive energy) and the file name.

**Fixes and failures.** Lossless fixes (an encoding fallback, a BOM, line endings) are silent and listed in the summary. A file with any row the parser can't safely interpret fails as a whole, grouped by kind. Duplicates follow two rules: an exact duplicate row (same energy type, start, kWh and quality) is a silent fix, and slots whose rows differ are one question with the answers "later" (the default), "earlier" or Cancel.

### Parser (S7.6)

`parseEsoFile(bytes, answers?)` in `frontend/src/features/consumption/parser/` is pure, synchronous and never throws; it takes no file name, because the name is always removed. The page runs it in a Vite module Web Worker (`parse-eso-file-in-worker.ts`), so a large file doesn't freeze the page. It reads a `.csv` or a ZIP with **fflate** (`unzipSync`): the ZIP is found by its magic bytes, must hold exactly one `.csv` entry (directory entries and `__MACOSX/` entries are not counted), and nothing over 128 MiB (input or unpacked) is read.

The result is one of three. `parsed` holds the import body (`series` and `permittedPowerKw`) and a summary. `questions` holds the questions of a file with no error, and the caller parses again with the answer. `failed` holds every error group, with its kind, count, the first 5 line numbers and, for columns, the fixed column names; errors win over questions, and the series checks run only when no row has an error. Results carry no cell value outside the allow-list.

- **Error kinds.** `empty`, `tooLarge`, `badZip`, `zipNotOneCsv`, `unreadableText` (no decoder for the encoding, or any other failure the parser didn't foresee: one `try` around the whole parse keeps "never throws" true), `dailyExport`, `monthlyExport` (both with the guidance to export "Valandiniai"), `notEsoFile`, `missingColumns`, `duplicateColumns`, `malformedRow` (wrong field count or a broken quote), `badEnergyType`, `badTimestamp`, `wrongOffset`, `misalignedTime`, `badQuality`, `badKwh`, `badPermittedPower`, `mixedResolution`, `spanTooLong` and `noReadings`.
- **Fixes.** `encoding` (windows-1257 when the bytes aren't UTF-8, or UTF-16 by its mark), `byteOrderMark` (missing or repeated), `lineEndings` (CR or CRLF), `blankLines` (with a count) and `duplicateRows` (with a count).
- **Header.** Columns are matched by trimmed name, in any order. The monthly export is recognised before the daily one, because `Suminiai` has both marker columns (`Priskaitymo periodas` and `Produkto rūšis`). The four required columns are `Data, valanda`, `Energijos tipas`, `Suvartojimas` and `Kiekis, kWh`; `Leistinoji galia, kW` is optional. A repeated name is `duplicateColumns`; a repeated name outside the known ESO columns (two empty names from a trailing `;`) counts, but its name isn't listed in `columns`.
- **Rows.** `Data, valanda` is `YYYY-MM-DDTHH:mm(:ss)?±HH:MM` with a year from 1 to 9000, and its offset must be Europe/Vilnius's at that instant (`Intl`, never local-time `Date` getters); ESO's October merged row `03:00+02:00` passes. Seconds are 0 and minutes a multiple of 15, and so is the UTC start (`misalignedTime` otherwise; before 1920 the zone's offset isn't a multiple of 15 minutes). `Suvartojimas` is `Faktinis` or `Prognozuotas`. kWh matches `^\d{1,9}(\.\d{1,3})?$` and is kept as integer thousandths, so a comma decimal, an empty value or any sign is `badKwh`; a negative value fails until a real export shows negatives. The `badKwh` group also carries `rows`, the first 5 failing rows as `{ energyType, localTime }` (the file's `Energijos tipas` and `Data, valanda` text, only for rows whose type and timestamp are themselves valid), so the user can find them. `Q+` and `Q-` rows are counted and dropped.
- **Resolution.** A series is 15 minutes if any start is off the hour, otherwise 60. A 15-minute series is mixed (`mixedResolution`, the whole file fails) when two consecutive rows are both on the hour and exactly 60 minutes apart: an hour row with no quarters after it. A gap of whole hours (DST, a missing hour) is at least 75 minutes, so it isn't mixed. A 15-minute file missing exactly the `:15`, `:30` and `:45` of one hour is a known false positive.
- **Span.** The last start plus the resolution is at most 37 calendar months after the first start, counted in UTC with the end of the month clamped like NodaTime's `PlusMonths`, else `spanTooLong`. That also keeps a series at or under 108,576 slots.
- **Output.** `values` runs from the first row to the last with `null` in each gap; `estimated` holds the indexes of the `Prognozuotas` rows; each value is the thousandths divided by 1000.
- **Permitted power** is the value of the row with the latest start that has one; `0` or empty means none. The summary says whether the rows disagreed (`permittedPowerVaried`).

The corpus is in `fixtures/eso/corpus/`, one file per known failure or fix, with a manifest `fixtures/eso/corpus.ts` of the expected result of each file; adding a file and its entry adds a test ([testing.md](../../../frontend/docs/testing.md#parser-corpus)).
