import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { EsoErrorGroup, EsoErrorKind } from '../../src/features/consumption/parser/types.ts'
import { t } from './texts.ts'

// The kinds about the file as a whole: the screen shows their text alone, without a count or lines.
const wholeFileKinds = new Set<EsoErrorKind>([
  'empty',
  'tooLarge',
  'badZip',
  'zipNotOneCsv',
  'unreadableText',
  'dailyExport',
  'monthlyExport',
  'notEsoFile',
  'missingColumns',
  'duplicateColumns',
  'noReadings',
])

const numbers = new Intl.NumberFormat('en-US')

/**
 * Every error group of the manifest shows on the error panel: its kind's text, and unless the kind
 * is about the whole file, how often it was found and the lines; the columns and the rows it pins.
 * The count, lines and columns share one element, matched whole, so "Lines: 2, 3" can't pass on
 * "Lines: 2, 3, 4" nor "Found 2 times." on "Found 20 times.".
 */
const expectErrorGroups = async (page: Page, groups: EsoErrorGroup[]) => {
  for (const group of groups) {
    const item = page
      .getByRole('listitem')
      .filter({ hasText: t(`import.error.kind.${group.kind}`) })
    await expect(item).toBeVisible()

    const details: string[] = []
    if (!wholeFileKinds.has(group.kind)) {
      details.push(t('import.error.found', { count: group.count }))
      if (group.lines.length > 0) {
        const lines = group.lines.map((line) => numbers.format(line)).join(', ')
        details.push(t('import.error.lines', { lines }))
      }
    }
    if (group.columns !== undefined && group.columns.length > 0) {
      details.push(t('import.error.columns', { columns: group.columns.join(', ') }))
    }
    if (details.length > 0) {
      await expect(item.getByText(details.join(' '), { exact: true })).toBeVisible()
    }

    for (const row of group.rows ?? []) {
      await expect(
        item.getByText(t('import.error.row', { type: row.energyType, time: row.localTime }), {
          exact: true,
        }),
      ).toBeVisible()
    }
  }
}

export default expectErrorGroups
