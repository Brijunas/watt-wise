# Mano ESO export fixtures

Synthetic, anonymised samples of the CSV exports from ESO's Mano ESO portal, for the browser parser's tests. The format is described in [consumption.md](../../../../../../backend/docs/features/consumption.md).

The values are generated, not copied from a real export. The identity fields are placeholders: all-zero codes, `Vardenis Pavardenis`, `Pavyzdžio g. 1, 00000 Vilnius` and `GYVENAMASIS NAMAS`. The real exports are never committed.

Every file starts with a UTF-8 BOM, uses `;` as the delimiter, LF line endings and a final newline.

The bad-file corpus (one file per known failure or fix) is in `corpus/`, with its expected results in `corpus.ts`; see [testing.md](../../../../../docs/testing.md#parser-corpus).

| File                                                 | Covers                                                                                                                                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `valandiniai-hourly-dst.csv`                         | Hourly P+ and P- for 2025-03-29..30 and 2025-10-25..26. 23 rows on the spring day (`02:00+02:00`, then `04:00+03:00`), 24 on the autumn day with no row for the first 03:00 and a doubled `03:00+02:00` value. |
| `valandiniai-15min-dst.csv`                          | 15-minute P+ and P- for 2025-03-30 (92 rows) and 2025-10-26 (96 rows, quarters `03:00..03:45+03:00` missing, the four `03:xx+02:00` quarters doubled).                                                         |
| `valandiniai-hourly-pplus-only.csv`                  | Hourly P+ only, two winter days: a household without solar.                                                                                                                                                    |
| `valandiniai-hourly-estimated.csv`                   | Hourly P+ and P- for one day, three P+ rows marked `Prognozuotas` (ESO's estimate).                                                                                                                            |
| `valandiniai-15min-reactive.csv`                     | 15-minute P+, P-, Q+ and Q- for one summer day (`+03:00`).                                                                                                                                                     |
| `dieniniai.csv`                                      | Daily export (unquoted header): P+ with `DD` and `NK` zones and P- with `VK`, four days.                                                                                                                       |
| `suminiai.csv`                                       | Monthly export: P+ and P- for three months, rows with 13 fields under a 12-field header.                                                                                                                       |
| `EE_suvartojimo_duomenys[2025-03-29-2025-10-26].zip` | The hourly DST file in a ZIP, named as the portal names its download.                                                                                                                                          |
