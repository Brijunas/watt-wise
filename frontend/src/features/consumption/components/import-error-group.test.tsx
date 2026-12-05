import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import renderWithProviders from '@/testing/test-utils'
import type { EsoErrorKind } from '../parser/types'
import ImportErrorGroup from './import-error-group'

const renderGroup = (
  group: Parameters<typeof ImportErrorGroup>[0]['group'],
  language: 'en' | 'lt',
) =>
  renderWithProviders(
    <ul>
      <ImportErrorGroup group={group} />
    </ul>,
    { language },
  )

// Every kind the parser can report, with the text of each language written out by hand: a kind
// without a locale key shows its key instead and fails here.
const kindTexts: Record<EsoErrorKind, { en: string; lt: string }> = {
  empty: { en: 'The file is empty.', lt: 'Failas tuščias.' },
  tooLarge: { en: 'The file is too large.', lt: 'Failas per didelis.' },
  badZip: {
    en: "The ZIP file can't be opened. It may be damaged.",
    lt: 'ZIP failo atidaryti nepavyksta. Jis gali būti pažeistas.',
  },
  zipNotOneCsv: {
    en: 'The ZIP file must hold exactly one CSV file.',
    lt: 'ZIP faile turi būti tiksliai vienas CSV failas.',
  },
  unreadableText: {
    en: 'The text of the file could not be read.',
    lt: 'Failo teksto perskaityti nepavyko.',
  },
  dailyExport: {
    en: 'This is a daily export (Dieniniai), which has no hourly readings.',
    lt: 'Tai paros eksportas (Dieniniai), kuriame nėra valandinių rodmenų.',
  },
  monthlyExport: {
    en: 'This is a monthly export (Suminiai), which has no hourly readings.',
    lt: 'Tai mėnesio eksportas (Suminiai), kuriame nėra valandinių rodmenų.',
  },
  notEsoFile: {
    en: 'This does not look like an ESO consumption export.',
    lt: 'Tai nepanašu į ESO suvartojimo eksportą.',
  },
  missingColumns: { en: 'Columns are missing.', lt: 'Trūksta stulpelių.' },
  duplicateColumns: {
    en: 'Some columns appear more than once.',
    lt: 'Kai kurie stulpeliai kartojasi.',
  },
  malformedRow: {
    en: 'Some rows have the wrong number of fields or a broken quote.',
    lt: 'Kai kuriose eilutėse neteisingas laukų skaičius arba sugadintos kabutės.',
  },
  badEnergyType: {
    en: 'Some rows have an unknown energy type.',
    lt: 'Kai kuriose eilutėse nežinomas energijos tipas.',
  },
  badTimestamp: {
    en: "Some rows have a date and time that can't be read.",
    lt: 'Kai kuriose eilutėse datos ir laiko perskaityti nepavyksta.',
  },
  wrongOffset: {
    en: "Some rows have a time zone offset that doesn't match Lithuanian time.",
    lt: 'Kai kuriose eilutėse laiko juostos poslinkis neatitinka Lietuvos laiko.',
  },
  misalignedTime: {
    en: "Some rows start at a time that isn't a whole quarter of an hour.",
    lt: 'Kai kurios eilutės prasideda ne pilną ketvirtį valandos.',
  },
  badQuality: {
    en: 'Some rows have an unknown quality value.',
    lt: 'Kai kuriose eilutėse nežinoma kokybės reikšmė.',
  },
  badKwh: {
    en: "Some rows have a kWh value that can't be read.",
    lt: 'Kai kuriose eilutėse kWh reikšmės perskaityti nepavyksta.',
  },
  badPermittedPower: {
    en: "Some rows have a permitted power that can't be read.",
    lt: 'Kai kuriose eilutėse leistinosios galios perskaityti nepavyksta.',
  },
  mixedResolution: {
    en: 'The file mixes hourly and 15-minute readings.',
    lt: 'Faile sumaišyti valandiniai ir 15 minučių rodmenys.',
  },
  spanTooLong: {
    en: 'The file covers more than 37 months.',
    lt: 'Failas apima daugiau nei 37 mėnesius.',
  },
  noReadings: { en: 'The file has no readings.', lt: 'Faile nėra rodmenų.' },
}

const kinds = Object.keys(kindTexts) as EsoErrorKind[]

// Whether the kind is about the file as a whole (its text says it all) or about lines in it.
const wholeFile: Record<EsoErrorKind, boolean> = {
  empty: true,
  tooLarge: true,
  badZip: true,
  zipNotOneCsv: true,
  unreadableText: true,
  dailyExport: true,
  monthlyExport: true,
  notEsoFile: true,
  missingColumns: true,
  duplicateColumns: true,
  noReadings: true,
  malformedRow: false,
  badEnergyType: false,
  badTimestamp: false,
  wrongOffset: false,
  misalignedTime: false,
  badQuality: false,
  badKwh: false,
  badPermittedPower: false,
  mixedResolution: false,
  spanTooLong: false,
}

// "Found n times", by number: Lithuanian 1, 21 and 101 are "one"; 2 and 22 "few"; 10, 11, 12, 20 "other".
const found = {
  en: {
    1: 'Found 1 time.',
    2: 'Found 2 times.',
    10: 'Found 10 times.',
    11: 'Found 11 times.',
    12: 'Found 12 times.',
    20: 'Found 20 times.',
    21: 'Found 21 times.',
    22: 'Found 22 times.',
    101: 'Found 101 times.',
  },
  lt: {
    1: 'Rasta 1 kartą.',
    2: 'Rasta 2 kartus.',
    10: 'Rasta 10 kartų.',
    11: 'Rasta 11 kartų.',
    12: 'Rasta 12 kartų.',
    20: 'Rasta 20 kartų.',
    21: 'Rasta 21 kartą.',
    22: 'Rasta 22 kartus.',
    101: 'Rasta 101 kartą.',
  },
} as const

describe.each(['en', 'lt'] as const)('ImportErrorGroup in %s', (language) => {
  it.each(kinds)('says what %s means', (kind) => {
    renderGroup({ kind, count: 1, lines: [] }, language)

    expect(screen.getByText(kindTexts[kind][language])).toBeTruthy()
  })

  it.each([1, 2, 10, 11, 12, 20, 21, 22, 101] as const)(
    'says how often with the plural form for %i',
    (count) => {
      renderGroup({ kind: 'malformedRow', count, lines: [] }, language)

      expect(screen.getByText(found[language][count])).toBeTruthy()
    },
  )

  it('gives the lines after the count for a line-based kind', () => {
    renderGroup({ kind: 'malformedRow', count: 2, lines: [1, 2] }, language)

    expect(
      screen.getByText(
        language === 'en' ? 'Found 2 times. Lines: 1, 2' : 'Rasta 2 kartus. Eilutės: 1, 2',
      ),
    ).toBeTruthy()
  })

  it.each(kinds)('shows a count and lines only for a line-based kind: %s', (kind) => {
    renderGroup({ kind, count: 3, lines: [1, 2] }, language)

    const expected = wholeFile[kind] ? null : language === 'en' ? 'Found 3 times' : 'Rasta 3 kartus'
    if (expected === null) {
      expect(screen.queryByText(/Found|Rasta/)).toBeNull()
      expect(screen.queryByText(/Lines|Eilutės/)).toBeNull()
    } else {
      expect(screen.getByText(new RegExp(`^${expected}\\.`))).toBeTruthy()
      expect(screen.getByText(/Lines: 1, 2|Eilutės: 1, 2/)).toBeTruthy()
    }
  })

  it('shows only the column names after the text of a column kind', () => {
    renderGroup({ kind: 'missingColumns', count: 1, lines: [1, 2], columns: ['A', 'B'] }, language)

    expect(screen.getByText(language === 'en' ? 'Columns: A, B' : 'Stulpeliai: A, B')).toBeTruthy()
    expect(screen.queryByText(/Found|Rasta|Lines|Eilutės/)).toBeNull()
  })

  it('shows no lines part when a line-based group has no lines', () => {
    renderGroup({ kind: 'malformedRow', count: 1, lines: [] }, language)

    expect(screen.queryByText(/Lines|Eilutės/)).toBeNull()
  })

  it('shows no columns part when columns are an empty list', () => {
    renderGroup({ kind: 'missingColumns', count: 1, lines: [1], columns: [] }, language)

    expect(screen.queryByText(/Columns:|Stulpeliai:/)).toBeNull()
  })

  it('lists the rows of a bad kWh under their heading', () => {
    renderGroup(
      {
        kind: 'badKwh',
        count: 1,
        lines: [3],
        rows: [{ energyType: 'P-', localTime: '2025-01-01 01:00' }],
      },
      language,
    )

    expect(screen.getByText(language === 'en' ? 'Rows:' : 'Eilutės:')).toBeTruthy()
    expect(screen.getByText('P-, 2025-01-01 01:00')).toBeTruthy()
  })

  it('shows no rows heading when the rows are an empty list', () => {
    renderGroup({ kind: 'badKwh', count: 1, lines: [3], rows: [] }, language)

    expect(screen.queryByText(language === 'en' ? 'Rows:' : 'Eilutės:')).toBeNull()
    expect(screen.queryAllByRole('listitem')).toHaveLength(1)
  })
})
