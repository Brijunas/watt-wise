import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import renderWithProviders from '@/testing/test-utils'
import PageHeading from './page-heading'

describe('PageHeading', () => {
  it('renders an h1 with its text', () => {
    renderWithProviders(<PageHeading>Namas</PageHeading>)

    expect(screen.getByRole('heading', { level: 1, name: 'Namas' })).toBeTruthy()
  })

  it('takes no focus by itself', () => {
    renderWithProviders(<PageHeading>Namas</PageHeading>)

    expect(document.activeElement).toBe(document.body)
  })

  it('takes the focus on mount when asked', () => {
    renderWithProviders(<PageHeading focusOnMount>Namas</PageHeading>)

    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Namas' }))
  })

  it('can be focused by a script but is not a tab stop', () => {
    renderWithProviders(<PageHeading>Namas</PageHeading>)

    expect(screen.getByRole('heading', { level: 1 }).getAttribute('tabindex')).toBe('-1')
  })
})
