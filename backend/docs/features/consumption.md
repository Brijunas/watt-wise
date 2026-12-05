# Consumption

A consumption object is a place whose electricity use the user tracks (a home, a summer house), and its readings are the energy taken from or returned to the grid in each 15-minute or hourly slot. The readings come from an import of the Mano ESO export or from the user's own edits. This doc is the one place for everything consumption: the model, the endpoints, the conflict rules and the ESO export format with the parser's rules. What the product promises is in [product.md](../../../docs/product.md#consumption-data), the security rules in [security.md](../../../docs/security.md#consumption-import) and the whole-system data decisions in [technical.md](../../../docs/technical.md#data). The stories S7.2 to S7.4 build the backend, S7.6 and S7.7 the browser side ([epics.md](../../../docs/epics.md)).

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
| conflict policy                                           | what an import does with a stored reading that differs from the file: `overwrite` or `fillMissing`               | "merge mode"                                 |

## Where the code lives

The feature's word is `Consumption` in every project ([architecture.md](../architecture.md#folders)): a `Consumption/` folder in Domain, Application, Infrastructure and Api, and the same in the test projects. S7.3 and S7.4 add their types to this list. The browser side lives in the frontend's `consumption` feature ([structure.md](../../../frontend/docs/structure.md#features)); S7.6 decides where the parser sits.

S7.2's types:

- **Domain:** `ConsumptionObject` (`Create`, `Update`, `NormalizeName`).
- **Application:** `ListConsumptionObjectsQuery`, `CreateConsumptionObjectCommand`, `UpdateConsumptionObjectCommand` and `DeleteConsumptionObjectCommand` with their handlers, a validator for the create and the update, `ConsumptionObjectSummary`, `ConsumptionErrors`, the ports `IConsumptionObjectRepository` and `IConsumptionQueries`, and `UniqueConflictException` (beside `ConcurrencyConflictException`).
- **Infrastructure:** `ConsumptionObjectConfiguration`, `ConsumptionObjectRepository` and `ConsumptionQueries`; `UnitOfWork` turns a PostgreSQL unique violation into `UniqueConflictException`.
- **Api:** `ConsumptionEndpointModule` with `CreateConsumptionObjectRequest`, `UpdateConsumptionObjectRequest` and `ConsumptionObjectResponse`.

## Model

- **`ConsumptionObject`**: id, account id, name, normalized name and permitted power (kW, plain `numeric` with no precision, nullable). Another aggregate of the account; deleting the account or the object deletes its readings. The table `app.consumption_objects` has a foreign key to the account with cascade delete and a unique index on account id and normalized name.
- **`Reading`**: object id, energy type, UTC start (`timestamptz`), duration (15 or 60 minutes), kWh (`numeric(12,3)`), source and quality. The key is object, energy type and UTC start, and readings of one object and energy type never overlap: an hour is never stored at two resolutions.
- Readings are stored at the resolution they arrive in, never summed or split. Time is UTC in storage; Europe/Vilnius days exist only at the edges (range dates in S7.4, the ESO file's offsets).
- The objects' table is in the regenerated `Initial` migration; S7.3 adds the readings' ([architecture.md](../architecture.md#persistence)).

## Bounds and names

- kWh is at least 0 with at most 3 decimals and has no maximum; it fits `numeric(12,3)`.
- One import spans at most 37 months. A start is aligned to its resolution (a quarter hour or an hour).
- The name is trimmed, 1 to 60 characters, and unique per account ignoring case. The 60 counts UTF-16 code units (C#'s string length, the same as a JavaScript string's `length`, so the frontend's `maxLength` agrees); PostgreSQL's `varchar(60)` counts code points, so a valid name always fits. Uniqueness is on the **normalized name**: the trimmed name in NFKC form, lowercased invariantly, computed in .NET (`ConsumptionObject.NormalizeName`) so it doesn't depend on the database's locale. The column has no length limit, because NFKC can lengthen a name. A create or rename onto a taken name answers `Consumption.NameTaken`; a race between two requests is caught by the unique index and answers the same. A rename that only changes the case of the object's own name succeeds.
- Permitted power is greater than 0 with at most 3 decimals (by value: `1.500` is fine), or empty (`null`). It is stored as an unbounded `numeric`, so a large value is valid and never a 500.
- `permittedPowerKw` is read with strict number handling: a quoted number (`"5"`) is a 400, and the OpenAPI schema says `number`, not `number | string`. This is an attribute on the request properties, not a change to the Api's JSON settings. The same attribute on the response record changes nothing on output; it is there only so the OpenAPI schema says `number`.
- Validation messages never repeat the submitted value ([security.md](../../../docs/security.md)).

## Endpoints

All under `/api/v1` and signed-in only. This lists paths and verbs; S7.2 filled in the objects below, S7.3 and S7.4 add the rest under `Consumption.*` ([error-handling.md](../error-handling.md#the-contract-clients-see)).

| Path                                 | Verbs                          | What                                                                            |
| ------------------------------------ | ------------------------------ | ------------------------------------------------------------------------------- |
| `/consumption-objects`               | `GET`, `POST`                  | List the account's objects; create one (name, optional permitted power)         |
| `/consumption-objects/{id}`          | `PUT`, `DELETE`                | Rename and set the permitted power; delete the object with its readings         |
| `/consumption-objects/{id}/imports`  | `POST`                         | Import series, with `dryRun` and a conflict policy                              |
| `/consumption-objects/{id}/readings` | `GET`, `POST`, `PUT`, `DELETE` | List a range of one energy type; add one; edit one's kWh; delete one or a range |

- A validation failure is a 400 ProblemDetails, an anonymous request is 401, and an unknown object or reading, or another account's, is 404, the same answer as for sessions ([accounts.md](accounts.md#sessions-and-devices)).
- **Codes:** `Consumption.ObjectNotFound` (404, unknown and another account's alike) and `Consumption.NameTaken` (409).
- **Objects** (S7.2). Bodies are `{name, permittedPowerKw}` (`permittedPowerKw` a number or `null`); the response is `{id, name, permittedPowerKw}`.

| Call                               | Success                                                                                                                                                            | Errors             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| `GET /consumption-objects`         | 200, an array in creation order, to the millisecond (by id, a version 7 GUID with no counter, so objects created in the same millisecond may list in either order) | 401                |
| `POST /consumption-objects`        | 201 with the object and no `Location` (there is no `GET` by id)                                                                                                    | 400, 401, 409      |
| `PUT /consumption-objects/{id}`    | 200 with the object; a full replace, `null` clears the permitted power                                                                                             | 400, 401, 404, 409 |
| `DELETE /consumption-objects/{id}` | 204; deletes the object and, once S7.3 adds them, its readings                                                                                                     | 401, 404           |

- Deleting an account deletes its objects through the foreign key's cascade.
- **Import request:** one series per energy type, `{energyType, resolutionMinutes, startUtc, values[], estimated[]}`, where `values` holds kWh (null for a missing slot) and `estimated` the indexes of the estimated slots; plus `permittedPowerKw?`, `conflictPolicy` and `dryRun`. The JSON settings are strict ([security.md](../../../docs/security.md#consumption-import)).
- **`dryRun` response:** counts of new, identical and differing readings, how many differing ones are manual edits, up to 5 samples (stored against file) and the permitted power change. A commit answers with the same counts of what it wrote.

## Conflict rules

- A dry run counts and writes nothing. The commit recomputes everything and applies the policy in one transaction; a failure part-way through rolls it back.
- **Identical readings** (equal kWh at 3 decimals; for mixed resolutions the sum of the quarters) are never asked about and never rewritten.
- **Differing readings** follow the policy. `overwrite` replaces the stored value and is the UI's default; `fillMissing` keeps stored readings and writes only the slots with none. An overwritten reading takes the file's source and quality.
- **Finer always wins.** Incoming 15-minute readings replace a stored hour whose sum equals theirs without asking; if the sums differ, the policy decides. Incoming hourly readings over stored quarters are compared with the quarters' sum: when equal the stored quarters stay (finer wins), when different the policy decides (`overwrite` replaces the quarters with the hour).
- **Permitted power** is filled when the object has none, updated when the file differs, and the summary reports it either way. The user can edit it at any time.

## ESO export format and parser rules

Nothing public documents the Mano ESO export; this section records what the owner's real exports showed. The raw exports never enter git; the anonymised fixtures are in `frontend/src/features/consumption/fixtures/eso/` (S7.6 may move them).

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

**Fixes and failures.** Lossless fixes (an encoding fallback, a BOM, line endings) are silent and listed in the summary. A file with any row the parser can't safely interpret fails as a whole, grouped by kind ([epics.md](../../../docs/epics.md)).

**Open until S7.6.** The Web Worker question and the ZIP library; S7.6 records the library here.
