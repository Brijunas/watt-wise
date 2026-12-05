import { fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import renderWithProviders from '@/testing/test-utils'
import ImportProgressCircle from './import-progress-circle'

const renderCircle = (
  props: Partial<Parameters<typeof ImportProgressCircle>[0]> = {},
  language: 'en' | 'lt' = 'en',
) =>
  renderWithProviders(
    <main>
      <ImportProgressCircle
        completed={0}
        valueText="Not started"
        name="Import progress"
        done={false}
        reducedMotion={false}
        circleRef={createRef<HTMLDivElement>()}
        onDropFiles={vi.fn()}
        {...props}
      >
        <p>centre</p>
      </ImportProgressCircle>
    </main>,
    { language },
  )

const arc = () => document.querySelectorAll('svg circle')[1]

describe.each(['en', 'lt'] as const)('ImportProgressCircle in %s', (language) => {
  it('is a progressbar from 0 to 4 with the given name, value and text, and can take the focus', () => {
    renderCircle({ completed: 2, valueText: 'Step 3 of 4: Comparing' }, language)

    const circle = screen.getByRole('progressbar', { name: 'Import progress' })

    expect(circle.getAttribute('aria-valuemin')).toBe('0')
    expect(circle.getAttribute('aria-valuemax')).toBe('4')
    expect(circle.getAttribute('aria-valuenow')).toBe('2')
    expect(circle.getAttribute('aria-valuetext')).toBe('Step 3 of 4: Comparing')
    expect(circle.getAttribute('tabindex')).toBe('-1')
  })

  it.each([
    [0, 716.28],
    [1, 537.21],
    [2, 358.14],
    [3, 179.07],
    [4, 0],
  ])(
    "fills the ring clockwise from 12 o'clock: %i steps leave an offset of %f",
    (completed, offset) => {
      renderCircle({ completed }, language)

      expect(Number(arc()?.getAttribute('stroke-dasharray'))).toBeCloseTo(716.28, 1)
      expect(Number(arc()?.getAttribute('stroke-dashoffset'))).toBeCloseTo(offset, 1)
      expect(arc()?.getAttribute('transform')).toBe('rotate(-90 120 120)')
    },
  )

  it('draws a 240 unit box with both circles centred in it at radius 114', () => {
    renderCircle({}, language)

    expect(document.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 240 240')
    const circles = Array.from(document.querySelectorAll('svg circle'))
    expect(
      circles.map((circle) => [
        circle.getAttribute('cx'),
        circle.getAttribute('cy'),
        circle.getAttribute('r'),
      ]),
    ).toEqual([
      ['120', '120', '114'],
      ['120', '120', '114'],
    ])
  })

  it('draws no check mark until it is done', () => {
    renderCircle({ completed: 3 }, language)

    expect(document.querySelector('svg path')).toBeNull()
  })

  it('draws the check mark when done', () => {
    renderCircle({ completed: 4, done: true }, language)

    expect(document.querySelector('svg path')?.getAttribute('d')).toBe('M82 126 L108 152 L160 92')
  })

  it('hands the dropped files to onDropFiles and keeps the browser from opening them', () => {
    const onDropFiles = vi.fn()
    renderCircle({ onDropFiles }, language)
    const file = new File(['x'], 'a.csv')
    const circle = screen.getByRole('progressbar', { name: 'Import progress' })

    const notPrevented = fireEvent.drop(circle, { dataTransfer: { files: [file] } })

    expect(notPrevented).toBe(false)
    expect(onDropFiles).toHaveBeenCalledWith([file])
  })

  it('accepts a drag over it', () => {
    renderCircle({}, language)

    expect(fireEvent.dragOver(screen.getByRole('progressbar', { name: 'Import progress' }))).toBe(
      false,
    )
  })

  it.each([
    ['idle', {}],
    ['running', { completed: 1, valueText: 'Step 2 of 4: Checking the data' }],
    ['done', { completed: 4, done: true, valueText: 'Import complete' }],
    ['done with reduced motion', { completed: 4, done: true, reducedMotion: true }],
  ])('has no accessibility violations when %s', async (_name, props) => {
    renderCircle(props, language)

    expect((await axe(document.body)).violations).toEqual([])
  })
})
