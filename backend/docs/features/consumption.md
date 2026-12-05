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

The feature's word is `Consumption` in every project ([architecture.md](../architecture.md#folders)): a `Consumption/` folder in Domain, Application, Infrastructure and Api, and the same in the test projects. S7.4 adds its types to this list. The browser side lives in the frontend's `consumption` feature ([structure.md](../../../frontend/docs/structure.md#features)); S7.6 decides where the parser sits.

S7.2's types:

- **Domain:** `ConsumptionObject` (`Create`, `Update`, `NormalizeName`).
- **Application:** `ListConsumptionObjectsQuery`, `CreateConsumptionObjectCommand`, `UpdateConsumptionObjectCommand` and `DeleteConsumptionObjectCommand` with their handlers, a validator for the create and the update, `ConsumptionObjectSummary`, `ConsumptionErrors`, the ports `IConsumptionObjectRepository` and `IConsumptionQueries`, and `UniqueConflictException` (beside `ConcurrencyConflictException`).
- **Infrastructure:** `ConsumptionObjectConfiguration`, `ConsumptionObjectRepository` and `ConsumptionQueries`; `UnitOfWork` turns a PostgreSQL unique violation into `UniqueConflictException`.
- **Api:** `ConsumptionEndpointModule` with `CreateConsumptionObjectRequest`, `UpdateConsumptionObjectRequest` and `ConsumptionObjectResponse`.

S7.3's types:

- **Domain:** `Reading` (`Create`), the enums `EnergyType` (with `EnergyTypeCodes` for `P+` and `P-`), `ReadingSource`, `ReadingQuality` and `ConflictPolicy`, `ImportSeries` (`SlotStart`, the one place an index becomes a UTC instant), `ImportBounds`, and the pure `ReadingImportPlanner` that returns an `ImportPlan` with its `ImportSample`s; `ConsumptionObject.SetPermittedPower`.
- **Application:** `ImportReadingsCommand` with `ImportReadingsCommandHandler`, `ImportReadingsCommandValidator` and `ImportSeriesValidator`, `ImportSummary`, `PermittedPowerChange`, the port `IReadingRepository` and `IConsumptionObjectRepository.GetForUpdateAsync`.
- **Infrastructure:** `ReadingConfiguration`, `ReadingColumnText` (the text of the enum columns, shared by EF and the bulk insert), `ReadingRepository` (a parameterized delete and a binary `COPY` on the transaction's connection) and the `FOR UPDATE` read of `ConsumptionObjectRepository`.
- **Api:** the import endpoint in `ConsumptionEndpointModule`, `ImportReadingsRequest`, `ImportSeriesRequest`, `ImportReadingsResponse`, `ImportSampleResponse`, `PermittedPowerChangeResponse`, the `Json/` folder (`ImportJsonOptions`, the converters of the energy type, the conflict policy, the source, UTC times and the capped arrays) and a schema transformer in `OpenApi/` that gives those enums their values.

## Model

- **`ConsumptionObject`**: id, account id, name, normalized name and permitted power (kW, plain `numeric` with no precision, nullable). Another aggregate of the account; deleting the account or the object deletes its readings. The table `app.consumption_objects` has a foreign key to the account with cascade delete and a unique index on account id and normalized name.
- **`Reading`**: object id, energy type, UTC start (`timestamptz`), duration (15 or 60 minutes), kWh (`numeric(12,3)`), source and quality. The key is object, energy type and UTC start, and readings of one object and energy type never overlap: an hour is never stored at two resolutions.
- **The table `app.readings`:** columns `object_id`, `energy_type` (text `P+` or `P-`), `start_utc`, `duration_minutes` (`smallint`), `kwh`, `source` (`imported` or `manual`) and `quality` (`measured` or `estimated`), primary key (`object_id`, `energy_type`, `start_utc`). Its foreign key to `consumption_objects` cascades on delete, so deleting an object or the account deletes its readings. Check constraints: the duration is 15 or 60, the start is a whole multiple of the duration since the epoch, kWh is at least 0, and the energy type, source and quality are among their stored values.
- **No overlap is kept in code.** An hour and its quarters have different keys, so the key can't stop them overlapping, and an exclusion constraint would need the `btree_gist` extension (a privilege and bootstrap change). Instead every write of readings runs in a transaction that first locks the object's row (`SELECT … FOR UPDATE`), and plans against the readings read after the lock. Two imports of one object run one after the other, and an update or delete of the object waits for the import.
- Readings are stored at the resolution they arrive in, never summed or split. Time is UTC in storage; Europe/Vilnius days exist only at the edges (range dates in S7.4, the ESO file's offsets).
- Both tables are in the regenerated `Initial` migration ([architecture.md](../architecture.md#persistence)).

## Bounds and names

- kWh is at least 0 with at most 3 decimals (by value) and at most 999999999.999, the bound of `numeric(12,3)`.
- One import spans at most 37 months. A start is aligned to its resolution (a quarter hour or an hour).
- The name is trimmed, 1 to 60 characters, and unique per account ignoring case. The 60 counts UTF-16 code units (C#'s string length, the same as a JavaScript string's `length`, so the frontend's `maxLength` agrees); PostgreSQL's `varchar(60)` counts code points, so a valid name always fits. Uniqueness is on the **normalized name**: the trimmed name in NFKC form, lowercased invariantly, computed in .NET (`ConsumptionObject.NormalizeName`) so it doesn't depend on the database's locale. The column has no length limit, because NFKC can lengthen a name. A create or rename onto a taken name answers `Consumption.NameTaken`; a race between two requests is caught by the unique index and answers the same. A rename that only changes the case of the object's own name succeeds.
- Permitted power is greater than 0 with at most 3 decimals (by value: `1.500` is fine), or empty (`null`). It is stored as an unbounded `numeric`, so a large value is valid and never a 500.
- `permittedPowerKw` is read with strict number handling: a quoted number (`"5"`) is a 400, and the OpenAPI schema says `number`, not `number | string`. This is an attribute on the request properties, not a change to the Api's JSON settings. The same attribute on the response record changes nothing on output; it is there only so the OpenAPI schema says `number`.
- Validation messages never repeat the submitted value ([security.md](../../../docs/security.md)).

## Endpoints

All under `/api/v1` and signed-in only. This lists paths and verbs; S7.2 filled in the objects and S7.3 the import below, S7.4 adds the rest under `Consumption.*` ([error-handling.md](../error-handling.md#the-contract-clients-see)).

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
| `DELETE /consumption-objects/{id}` | 204; deletes the object and its readings (the foreign key's cascade)                                                                                               | 401, 404           |

- Deleting an account deletes its objects through the foreign key's cascade.
  **Import** (S7.3), `POST /consumption-objects/{id}/imports`. The handler reads the body itself under the strict JSON settings of [security.md](../../../docs/security.md#consumption-import); a body those reject (or `null`) is a 400 `General.BadRequest` with a fixed detail, a non-JSON content type is a 415, and a rule below that the validator checks is a 400 `Validation.Failed` with one message per field (`series[0].values`), never one per element and never repeating a value.

```json
{
  "series": [
    {
      "energyType": "P+",
      "resolutionMinutes": 15,
      "startUtc": "2026-01-01T22:00:00Z",
      "values": [0.123, null],
      "estimated": [0]
    }
  ],
  "permittedPowerKw": 7.5,
  "conflictPolicy": "overwrite",
  "dryRun": true
}
```

- **Required:** every member except `permittedPowerKw` (a number; `null` or missing leaves the object's power alone).
- **`series`:** one or two, with distinct `energyType` (`"P+"` or `"P-"`). `resolutionMinutes` is 15 or 60.
- **`startUtc`:** written in UTC (`Z` or `+00:00`) and aligned to the resolution. It is the first slot's start; slot `i` starts at `startUtc + i × resolution`, the only time conversion the server makes. The Vilnius-to-UTC conversion, DST days included, is the browser's.
- **`values`:** at least one, not all `null`, each at least 0, at most 3 decimals and at most 999999999.999. A `null` is a slot with no reading. The span (`values.length × resolution`) ends within 37 calendar months of `startUtc`, counted in UTC.
- **`estimated`:** strictly ascending indexes into `values`, each of a slot that is not `null`; those readings get the quality `estimated`, the others `measured`.
- **`conflictPolicy`:** `"overwrite"` or `"fillMissing"`.
- **Response** (200, dry run and commit alike):

```json
{
  "dryRun": true,
  "newReadings": 0,
  "identicalReadings": 0,
  "differingReadings": 0,
  "differingManualReadings": 0,
  "writtenReadings": 0,
  "samples": [
    {
      "energyType": "P+",
      "startUtc": "…",
      "resolutionMinutes": 15,
      "storedKwh": 1.5,
      "fileKwh": 2,
      "storedSource": "manual"
    }
  ],
  "permittedPowerChange": { "fromKw": null, "toKw": 7.5 }
}
```

- **Counts** are in file readings: the slots of `values` that are not `null`. `writtenReadings` is what was written; in a dry run, what the commit would write under the chosen policy. `permittedPowerChange` is `null` when the power stays.
- **Formats:** a sample's `startUtc` is ISO 8601 with `+00:00`, and every kWh comes back as a JSON number; a stored value keeps the column's scale (`2.000`, which a JSON reader sees as `2`).
- **Errors:** 400, 401, 404 (`Consumption.ObjectNotFound`, unknown and another account's alike) and 415.

## Conflict rules

- A dry run counts and writes nothing. The commit recomputes everything and applies the policy in one transaction; a failure part-way through rolls it back. A dry run is a snapshot read without a lock, so the commit's counts may differ if the readings changed in between.
- **Identical readings** (equal kWh by value; for mixed resolutions the sum of the quarters) are never asked about and never rewritten.
- **Differing readings** follow the policy. `overwrite` replaces the stored value and is the UI's default; `fillMissing` keeps stored readings and writes only the slots with none. An overwritten reading takes the file's source (`imported`) and quality.
- **Finer always wins** when an hour and its quarters carry the same energy; the rules for mixed resolutions are below.
- **Permitted power** is filled when the object has none and updated when the file's value differs, under either policy (the policy is about readings). The summary reports the change, and the user can edit the power at any time.

How the planner counts ([`ReadingImportPlanner`](#where-the-code-lives), per series):

- **Counts are in file readings**, the non-null slots. A `null` slot counts as nothing, and a stored reading in a `null` slot stays, except as the next rule says for a stored hour.
- **Same resolution:** equal kWh is identical and not written; a different kWh is differing and the policy decides; an empty slot is new and written.
- **File quarters over a stored hour** (also an hour a series only partly covers, at its edge): the hour is compared with the sum of the file's non-null quarters in it. Equal sums: finer wins whatever the policy, the hour is replaced by the quarters, which count as identical and are written; a stored `manual` hour is replaced by `imported` quarters and is not counted as a manual edit, since the energy is unchanged. Different sums: each quarter counts as differing; `overwrite` swaps the hour for the quarters, `fillMissing` keeps the hour. A stored hour that the file's quarters cover only in part (some quarters `null`, or the series ending inside the hour) is compared with the sum of the file's non-null quarters and, when replaced (an equal sum, or `overwrite` on a different one), is replaced as a whole by those quarters.
- **A file hour over stored quarters** (1 to 4 present): compared with the sum of the quarters present. Equal: identical, the quarters stay and nothing is written. Different: the hour counts as 1 differing; `overwrite` deletes the quarters and writes the hour, `fillMissing` keeps them.
- **Manual edits:** a differing group counts in `differingManualReadings` (by the same units as `differingReadings`) when any stored reading in it has the source `manual`. An identical group is never counted, whatever its source.
- **Samples:** the first 5 differing groups in time order, `P+` before `P-`. A group of mixed resolutions is shown at the hour, with the stored sum or hour against the file's sum or hour. `storedSource` is `manual` when any stored reading of the group is.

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
