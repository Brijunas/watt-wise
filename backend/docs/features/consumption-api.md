# Consumption endpoints

The endpoints of consumption objects, the import and the readings. The words are the Vocabulary of [consumption.md](consumption.md#vocabulary); the model, the bounds and the conflict rules are there too.

## Endpoints

All under `/api/v1` and signed-in only. S7.2 filled in the objects, S7.3 the import and S7.4 the readings, under `Consumption.*` ([error-handling.md](../error-handling.md#the-contract-clients-see)).

| Path                                       | Verbs                          | What                                                                    |
| ------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------- |
| `/consumption-objects`                     | `GET`, `POST`                  | List the account's objects; create one (name, optional permitted power) |
| `/consumption-objects/{id}`                | `PUT`, `DELETE`                | Rename and set the permitted power; delete the object with its readings |
| `/consumption-objects/{id}/imports`        | `POST`                         | Import series, with `dryRun` and a conflict policy                      |
| `/consumption-objects/{id}/readings`       | `GET`, `POST`, `PUT`, `DELETE` | List a range of one energy type; add one; edit one's kWh; delete one    |
| `/consumption-objects/{id}/readings/range` | `DELETE`                       | Delete every reading of one energy type in a range                      |

- A validation failure is a 400 ProblemDetails, an anonymous request is 401, and an unknown object or reading, or another account's, is 404, the same answer as for sessions ([accounts.md](accounts.md#sessions-and-devices)).
- **Codes:** `Consumption.ObjectNotFound` (404, unknown and another account's alike), `Consumption.ReadingNotFound` (404) and `Consumption.NameTaken` (409).

## Objects

S7.2. Bodies are `{name, permittedPowerKw}` (`permittedPowerKw` a number or `null`); the response is `{id, name, permittedPowerKw}`.

| Call                               | Success                                                                                                                                                            | Errors             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| `GET /consumption-objects`         | 200, an array in creation order, to the millisecond (by id, a version 7 GUID with no counter, so objects created in the same millisecond may list in either order) | 401                |
| `POST /consumption-objects`        | 201 with the object and no `Location` (there is no `GET` by id)                                                                                                    | 400, 401, 409      |
| `PUT /consumption-objects/{id}`    | 200 with the object; a full replace, `null` clears the permitted power                                                                                             | 400, 401, 404, 409 |
| `DELETE /consumption-objects/{id}` | 204; deletes the object and its readings (the foreign key's cascade)                                                                                               | 401, 404           |

Deleting an account deletes its objects through the foreign key's cascade.

- **No creation time is stored.** The object has no `created_at` column, so the list's creation order is the id's: exact only to the millisecond of the version 7 GUID.
- **A race with a delete is a 404.** An update, or a second delete, that loses to a delete of the same object (the save finds no row, `ConcurrencyConflictException`) answers `Consumption.ObjectNotFound`, like an object that never existed. The readings' writes lock the object's row first, so one that waits for the delete finds no object and answers the same.

## Import

S7.3, `POST /consumption-objects/{id}/imports`. The handler reads the body itself under the strict JSON settings of [security.md](../../../docs/security.md#consumption-import); a body those reject (or `null`) is a 400 `General.BadRequest` with a fixed detail, a non-JSON content type is a 415, and a rule below that the validator checks is a 400 `Validation.Failed` with one message per field (`series[0].values`), never one per element and never repeating a value.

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
- **`series`:** one or two, with distinct `energyType` (`"P+"` or `"P-"`). `resolutionMinutes` is 15 or 60. A `null` element of `series` is a 400 `General.BadRequest` (the endpoint checks for it, since the strict settings don't reject null elements of a list); so is a `null` in `estimated`. Only `values` may hold `null`, as a slot with no reading. The browser's parser never builds either, so the page has no warning for them.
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

## Readings

S7.4, `/consumption-objects/{id}/readings`. `energyType` is `P+` or `P-`; in a query string it is URL-encoded (`P%2B`), since a bare `+` decodes to a space. Times sent are UTC (`Z`, or `+00:00` encoded); times returned are ISO 8601 with `+00:00` and every kWh a JSON number. The add and edit bodies are read with the import's strict settings ([security.md](../../../docs/security.md#consumption-import)).

- **Range:** `from` and `to` are dates (`2026-10-25`), Europe/Vilnius days, both included, in the years 1 to 9000. The server takes the start of `from` and the start of the day after `to` in Vilnius and converts them to UTC; a reading belongs to the range when its start is in it. A DST day has 23 or 25 hours. `from` is not after `to`, and the day after `to` is at most 37 months after `from`.
- **`GET`** lists one energy type over a range, oldest first, at most 1000 readings a page: `{readings: [{startUtc, resolutionMinutes, kwh, source, quality}], nextCursor, totalReadings, firstStartUtc, lastStartUtc}`. `nextCursor` is opaque (the last reading's UTC start with `Z`); send it back as `cursor` with the same range for the next page; it is `null` on the last page. `totalReadings` counts the whole range (it and the extent are read beside the page, not in one snapshot, so a concurrent write can make them disagree for a moment). `firstStartUtc` and `lastStartUtc` are the earliest and latest stored starts of the energy type over all time (`null` when there are none), so the readings page (S7.8) can open on the last Vilnius day holding a reading, since ESO data lags and today is usually empty, and knows where to stop loading.
- **`POST`** adds one: `{energyType, startUtc, resolutionMinutes, kwh, conflictPolicy}`, with the start aligned to the resolution (15 or 60), from year 1 and before the end of year 9000 (Vilnius), so every stored reading is listable. The reading is `manual` and `measured`. With no stored reading overlapping the slot it answers 201 `{outcome: "added", reading}`. When one overlaps (the same slot, an hour around a quarter or quarters inside an hour): `overwrite` deletes all of them and writes the new reading, 200 `{outcome: "replaced", reading}`, even when the kWh is equal (the source becomes `manual`); `fillMissing` writes nothing, 200 `{outcome: "unchanged", reading: null}`. The UI's default is `overwrite`.
- **`PUT`** edits one's kWh: `{energyType, startUtc, kwh}`, the reading starting exactly there (a start that isn't a whole quarter hour is a 404 `Consumption.ReadingNotFound`, as for the single delete). It becomes `manual` and `measured` and keeps its resolution; 200 with the reading.
- **`DELETE ?energyType&startUtc`** deletes the reading starting exactly there, 204. **`DELETE /readings/range?energyType&from&to`** deletes every reading of the energy type in the range, 200 `{deletedReadings}` (0 when none).
- **Query values** are bound as text and checked by the validators, so a bad `energyType`, date, time or cursor is a field message in a 400 `Validation.Failed`, never the framework's bare 400. A time with a decoded space (an unencoded `+00:00`) or another offset is a 400 on that field. A `cursor` that doesn't parse or lies outside the range is a 400 on `cursor`.
- Every write locks the object's row like the import, so writes, imports and the object's delete run one after another. The list reads after checking the object's owner, without the lock.
- **Errors:** 400 (`Validation.Failed`, one message per field, never the value; a body the strict settings reject is `General.BadRequest`), 401, 404 (`Consumption.ObjectNotFound`; `Consumption.ReadingNotFound` for an edit or single delete with no reading at that start, unknown and another account's alike), 415 for a non-JSON add or edit body.
