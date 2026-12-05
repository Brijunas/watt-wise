import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PermittedPowerChangeResponse } from '@wattwise/api-client'
import renderWithProviders from '@/testing/test-utils'
import usePowerChangeText from './use-power-change-text'

const Text = ({ change, done }: { change: PermittedPowerChangeResponse; done: boolean }) => {
  const text = usePowerChangeText(done)
  return <p>{text(change)}</p>
}

const cases: Record<'en' | 'lt', [string, PermittedPowerChangeResponse, boolean, string][]> = {
  en: [
    [
      'a change before the import',
      { fromKw: 7.5, toKw: 11 },
      false,
      'Permitted power changes from 7.5 kW to 11 kW.',
    ],
    [
      'a change after the import',
      { fromKw: 7.5, toKw: 11 },
      true,
      'Permitted power changed from 7.5 kW to 11 kW.',
    ],
    [
      'a first value before the import',
      { fromKw: null, toKw: 11 },
      false,
      'Permitted power is set to 11 kW.',
    ],
    [
      'a first value after the import',
      { fromKw: null, toKw: 11 },
      true,
      'Permitted power was set to 11 kW.',
    ],
  ],
  lt: [
    [
      'a change before the import',
      { fromKw: 7.5, toKw: 11 },
      false,
      'Leistinoji galia keisis iš 7,5 kW į 11 kW.',
    ],
    [
      'a change after the import',
      { fromKw: 7.5, toKw: 11 },
      true,
      'Leistinoji galia pakeista iš 7,5 kW į 11 kW.',
    ],
    [
      'a first value before the import',
      { fromKw: null, toKw: 11 },
      false,
      'Leistinoji galia bus nustatyta: 11 kW.',
    ],
    [
      'a first value after the import',
      { fromKw: null, toKw: 11 },
      true,
      'Leistinoji galia nustatyta: 11 kW.',
    ],
  ],
}

describe.each(['en', 'lt'] as const)('usePowerChangeText in %s', (language) => {
  it.each(cases[language])('words %s', (_name, change, done, expected) => {
    renderWithProviders(<Text change={change} done={done} />, { language })

    expect(screen.getByText(expected)).toBeTruthy()
  })

  it('is in the present tense by default', () => {
    const Default = () => {
      const text = usePowerChangeText()
      return <p>{text({ fromKw: null, toKw: 11 })}</p>
    }
    renderWithProviders(<Default />, { language })

    expect(
      screen.getByText(
        language === 'en'
          ? 'Permitted power is set to 11 kW.'
          : 'Leistinoji galia bus nustatyta: 11 kW.',
      ),
    ).toBeTruthy()
  })
})
