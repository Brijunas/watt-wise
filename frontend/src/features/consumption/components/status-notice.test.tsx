import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import renderWithProviders from '@/testing/test-utils'
import StatusNotice from './status-notice'

// A sticky notice whose text a button takes away, as a new range does in the readings region.
const Harness = ({ text }: { text: string }) => {
  const [shown, setShown] = useState<string | undefined>(text)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setShown(undefined)
        }}
      >
        Clear
      </button>
      <StatusNotice text={shown} sticky />
    </>
  )
}

const languages = ['en', 'lt'] as const

const text = {
  en: 'Reading 03:00 added.',
  lt: 'Rodmuo 03:00 pridėjimas baigtas.',
}

// The status element's text and the number of Alerts in it: nothing at all when it has no text.
const contentOf = (status: HTMLElement) => [
  status.textContent,
  status.querySelectorAll('.MuiAlert-root').length,
]

const padding = () => document.documentElement.style.scrollPaddingTop

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.style.removeProperty('scroll-padding-top')
})

describe.each(languages)('StatusNotice in %s', (language) => {
  it('keeps role status and shows the text after mount', async () => {
    renderWithProviders(<StatusNotice text={text[language]} />, { language })

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(text[language])
    })
  })

  it('shows an empty status with no text', () => {
    renderWithProviders(<StatusNotice text={undefined} sticky />, { language })

    expect(contentOf(screen.getByRole('status'))).toEqual(['', 0])
  })

  it('sticks under the shell bars: position sticky and a top from the shell inset', () => {
    renderWithProviders(<StatusNotice text={undefined} sticky />, { language })

    // jsdom drops a `top` with var() from the computed style, so the emitted rule is read.
    const css = Array.from(document.querySelectorAll('style'))
      .map((tag) => tag.textContent)
      .join('\n')
    expect([
      getComputedStyle(screen.getByRole('status')).position,
      css.includes('top:var(--ww-shell-inset-top, 0px)'),
    ]).toEqual(['sticky', true])
  })

  it('has no top strip without text, and a page-background strip above the Alert with text', async () => {
    const view = renderWithProviders(<StatusNotice text={undefined} sticky />, { language })
    const without = getComputedStyle(screen.getByRole('status')).paddingTop
    view.unmount()
    renderWithProviders(<StatusNotice text={text[language]} sticky />, { language })
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(text[language])
    })

    expect([without, getComputedStyle(screen.getByRole('status')).paddingTop]).toEqual([
      '0px',
      '8px',
    ])
  })

  it('does not stick when it is not sticky', () => {
    renderWithProviders(<StatusNotice text={undefined} />, { language })

    expect(getComputedStyle(screen.getByRole('status')).position).not.toBe('sticky')
  })

  it('grows the scroll padding by the notice height when it resizes, and stops watching on unmount', async () => {
    const observers: FakeObserver[] = []
    class FakeObserver {
      disconnected = false
      callback: () => void
      observe = vi.fn()
      constructor(callback: () => void) {
        this.callback = callback
        observers.push(this)
      }
      disconnect() {
        this.disconnected = true
      }
    }
    vi.stubGlobal('ResizeObserver', FakeObserver)
    const view = renderWithProviders(<StatusNotice text={text[language]} sticky />, { language })
    await waitFor(() => {
      expect(padding()).toContain('--ww-shell-inset-top')
    })
    const before = padding()

    Object.defineProperty(screen.getByRole('status'), 'offsetHeight', {
      configurable: true,
      value: 48,
    })
    observers[0]?.callback()
    const after = padding()
    view.unmount()

    expect([
      before.endsWith('+ 0px)'),
      after.endsWith('+ 48px)'),
      observers[0]?.disconnected,
    ]).toEqual([true, true, true])
  })

  it('leaves the page scroll padding alone when it is not sticky', async () => {
    document.documentElement.style.scrollPaddingTop = '12px'
    renderWithProviders(<StatusNotice text={text[language]} />, { language })
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(text[language])
    })

    expect(padding()).toBe('12px')
  })

  it('adds the shell inset to the scroll padding while a sticky notice shows', async () => {
    renderWithProviders(<StatusNotice text={text[language]} sticky />, { language })

    await waitFor(() => {
      expect(padding()).toContain('--ww-shell-inset-top')
    })
  })

  it('leaves the scroll padding alone while a sticky notice has no text', () => {
    renderWithProviders(<StatusNotice text={undefined} sticky />, { language })

    expect([padding(), contentOf(screen.getByRole('status'))]).toEqual(['', ['', 0]])
  })

  it('clears the scroll padding when the notice goes away', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Harness text={text[language]} />, { language })
    await waitFor(() => {
      expect(padding()).toContain('--ww-shell-inset-top')
    })

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    await waitFor(() => {
      expect(padding()).toBe('')
    })
  })

  it('clears the scroll padding when the notice unmounts', async () => {
    const view = renderWithProviders(<StatusNotice text={text[language]} sticky />, { language })
    await waitFor(() => {
      expect(padding()).toContain('--ww-shell-inset-top')
    })

    view.unmount()

    expect(padding()).toBe('')
  })
})
