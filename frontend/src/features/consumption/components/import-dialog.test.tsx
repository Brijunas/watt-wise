import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import stubMatchMedia from '@/testing/match-media'
import renderWithProviders from '@/testing/test-utils'
import ImportDialog from './import-dialog'

const text = {
  en: { title: 'A question', confirm: 'Yes', cancel: 'No' },
  lt: { title: 'Klausimas', confirm: 'Taip', cancel: 'Ne' },
} as const

// A circle at 300,100 and 240 px across in a 1024 x 768 window: its centre is 420,220.
const circle = () => {
  const element = document.createElement('div')
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 100, 240, 240))
  return { current: element }
}

describe.each(['en', 'lt'] as const)('ImportDialog in %s', (language) => {
  const t = text[language]
  const renderDialog = (width: number, onConfirm = vi.fn(), onCancel = vi.fn()) => {
    stubMatchMedia({ width })
    renderWithProviders(
      <ImportDialog
        title={t.title}
        confirmLabel={t.confirm}
        cancelLabel={t.cancel}
        circleRef={circle()}
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <p>content</p>
      </ImportDialog>,
      { language },
    )
    const dialog = screen.getByRole('dialog', { name: t.title })
    // The container is the dialog's full-screen layer around the paper.
    const container = dialog.closest<HTMLElement>('[role="presentation"]')
    return { dialog, container }
  }

  it('opens over the circle from 900 px: padding around the paper, no margin, zoom from the circle', () => {
    const { dialog, container } = renderDialog(900)

    expect(container?.style.paddingLeft).toBe('16px')
    expect(container?.style.paddingRight).toBe('200px')
    expect(container?.style.paddingTop).toBe('')
    expect(container?.style.paddingBottom).toBe('')
    expect(container?.style.transformOrigin).toBe('420px 220px')
    // The exact string is pinned in use-circle-anchor.test.ts; jsdom rewrites the calc() terms.
    expect(getComputedStyle(dialog).transform.startsWith('translateY(')).toBe(true)
    expect(getComputedStyle(dialog).margin).toBe('0px')
    expect(dialog.className).not.toContain('MuiDialog-paperFullScreen')
  })

  it('keeps the default centring at 700 px: no anchor, not full screen', () => {
    const { dialog, container } = renderDialog(700)

    expect(container?.style.paddingLeft).toBe('')
    expect(container?.style.paddingTop).toBe('')
    expect(container?.style.transformOrigin).toBe('')
    expect(dialog.className).not.toContain('MuiDialog-paperFullScreen')
  })

  it('is full screen at 360 px with no anchor', () => {
    const { dialog, container } = renderDialog(360)

    expect(dialog.className).toContain('MuiDialog-paperFullScreen')
    expect(container?.style.paddingLeft).toBe('')
  })

  it('calls onConfirm and onCancel from its two buttons', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    renderDialog(900, onConfirm, onCancel)

    await user.click(screen.getByRole('button', { name: t.confirm }))
    await user.click(screen.getByRole('button', { name: t.cancel }))

    expect([onConfirm.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 1])
  })

  it('cancels on Escape but not on a click on the layer around the paper', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const { container } = renderDialog(900, vi.fn(), onCancel)

    await user.click(container ?? document.body)
    expect(onCancel).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
