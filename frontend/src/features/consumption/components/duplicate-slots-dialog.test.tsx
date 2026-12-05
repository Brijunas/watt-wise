import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import stubMatchMedia from '@/testing/match-media'
import renderWithProviders from '@/testing/test-utils'
import { duplicateQuestion } from '../parser/testing/import-fixtures'
import type { EsoQuestion } from '../parser/types'
import DuplicateSlotsDialog from './duplicate-slots-dialog'

const text = {
  en: {
    title: 'Some readings appear twice',
    group: 'Reading to use',
    examples: 'Examples',
    earlier: 'The earlier row',
    later: 'The later row',
    continue: 'Continue',
    cancel: 'Cancel',
    rounded: /earlier row 1\.235 kWh \(measured\), later row 2\.346 kWh \(estimated\)$/,
    body1: '1 time slot has two different readings in the file. Which one should be used?',
  },
  lt: {
    title: 'Kai kurie rodmenys kartojasi',
    group: 'Naudotinas rodmuo',
    examples: 'Pavyzdžiai',
    earlier: 'Ankstesnė eilutė',
    later: 'Vėlesnė eilutė',
    continue: 'Tęsti',
    cancel: 'Atšaukti',
    rounded: /ankstesnė eilutė 1,235 kWh \(išmatuotas\), vėlesnė eilutė 2,346 kWh \(įvertintas\)$/,
    body1: '1 laiko tarpas faile turi du skirtingus rodmenis. Kurį naudoti?',
  },
} as const

const rounding: EsoQuestion = {
  ...duplicateQuestion,
  count: 1,
  samples: [
    {
      energyType: 'P-',
      startUtc: '2025-01-01T00:00:00Z',
      earlier: { kwh: 1.23456, quality: 'measured', line: 2 },
      later: { kwh: 2.34567, quality: 'estimated', line: 3 },
    },
  ],
}

describe.each(['en', 'lt'] as const)('DuplicateSlotsDialog in %s', (language) => {
  const t = text[language]
  const renderDialog = (question: EsoQuestion, onContinue = vi.fn(), onCancel = vi.fn()) => {
    stubMatchMedia({ width: 900 })
    renderWithProviders(
      <DuplicateSlotsDialog
        question={question}
        circleRef={{ current: null }}
        onContinue={onContinue}
        onCancel={onCancel}
      />,
      { language },
    )
    return screen.getByRole('dialog', { name: t.title })
  }

  it('names the group of choices for assistive technology', () => {
    const dialog = renderDialog(duplicateQuestion)

    const group = within(dialog).getByRole('radiogroup', { name: t.group })

    expect(within(group).getAllByRole('radio')).toHaveLength(2)
  })

  it('puts the choice before the examples', () => {
    const dialog = renderDialog(duplicateQuestion)

    const group = within(dialog).getByRole('radiogroup', { name: t.group })
    const examples = within(dialog).getByRole('heading', { level: 3, name: t.examples })

    expect(group.compareDocumentPosition(examples) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('says the count with the singular form for one slot', () => {
    const dialog = renderDialog(rounding)

    expect(within(dialog).getByText(t.body1)).toBeTruthy()
  })

  it('shows a kWh value with at most 3 decimals', () => {
    const dialog = renderDialog(rounding)

    expect(within(dialog).getByText(t.rounded)).toBeTruthy()
  })

  it('hands the chosen answer to onContinue and calls onCancel on Cancel', async () => {
    const user = userEvent.setup()
    const onContinue = vi.fn()
    const onCancel = vi.fn()
    const dialog = renderDialog(duplicateQuestion, onContinue, onCancel)

    await user.click(within(dialog).getByRole('radio', { name: t.earlier }))
    await user.click(within(dialog).getByRole('button', { name: t.continue }))
    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    expect(onContinue.mock.calls).toEqual([['earlier']])
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
