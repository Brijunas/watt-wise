import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import applyFieldErrors from './apply-field-errors'

const validation = (errors: Record<string, unknown>) => ({
  status: 400,
  data: { code: 'Validation.Failed', errors },
})

describe('applyFieldErrors', () => {
  it('marks a field with the invalid message and focuses it', () => {
    const setError = vi.fn()

    const marked = applyFieldErrors(validation({ name: ['Bad'] }), ['name', 'power'], setError)

    expect(marked).toBe(true)
    expect(setError.mock.calls).toEqual([['name', { message: 'invalid' }, { shouldFocus: true }]])
  })

  it('focuses only the first marked field, in the order of the form fields', () => {
    const setError = vi.fn()

    applyFieldErrors(validation({ power: ['Bad'], name: ['Bad'] }), ['name', 'power'], setError)

    expect(setError.mock.calls).toEqual([
      ['name', { message: 'invalid' }, { shouldFocus: true }],
      ['power', { message: 'invalid' }, { shouldFocus: false }],
    ])
  })

  it('focuses the second field when only it is marked', () => {
    const setError = vi.fn()

    applyFieldErrors(validation({ power: ['Bad'] }), ['name', 'power'], setError)

    expect(setError.mock.calls).toEqual([['power', { message: 'invalid' }, { shouldFocus: true }]])
  })

  it('ignores a field the form does not have and reports nothing marked', () => {
    const setError = vi.fn()

    const marked = applyFieldErrors(validation({ other: ['Bad'] }), ['name'], setError)

    expect(marked).toBe(false)
    expect(setError).not.toHaveBeenCalled()
  })

  it.each([
    [
      'another code',
      { status: 409, data: { code: 'Consumption.NameTaken', errors: { name: ['x'] } } },
    ],
    ['a network error', { status: 'FETCH_ERROR', error: 'x' }],
    ['no error', undefined],
  ])('does nothing for %s', (_name, error) => {
    const setError = vi.fn()

    expect(applyFieldErrors(error, ['name'], setError)).toBe(false)
    expect(setError).not.toHaveBeenCalled()
  })

  it('moves the real focus to the first marked input', async () => {
    const Form = () => {
      const { register, setError } = useForm<{ name: string; power: string }>()
      return (
        <form>
          <input aria-label="Name" {...register('name')} />
          <input aria-label="Power" {...register('power')} />
          <button
            type="button"
            onClick={() => {
              applyFieldErrors(
                validation({ name: ['x'], power: ['y'] }),
                ['name', 'power'],
                setError,
              )
            }}
          >
            Apply
          </button>
        </form>
      )
    }
    render(<Form />)

    await userEvent.setup().click(screen.getByRole('button', { name: 'Apply' }))

    expect(document.activeElement).toBe(screen.getByLabelText('Name'))
  })
})
