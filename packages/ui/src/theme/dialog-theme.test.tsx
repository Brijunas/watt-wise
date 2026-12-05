import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import {
  at,
  colorModes,
  cssFor,
  renderThemed,
  resetThemeState,
  rootStyle,
  variantStyle,
} from '../testing/theme-test-utils'

// The rendered text is a fixture, not translated UI, so these run language-neutral like
// card-theme.test.tsx.
afterEach(resetThemeState)

const forcedColors = '@media (forced-colors: active)'

const renderDialog = (fullScreen: boolean, mode: 'light' | 'dark') =>
  renderThemed(
    <Dialog open fullScreen={fullScreen} aria-labelledby="title" aria-describedby="text">
      <DialogTitle id="title">Delete</DialogTitle>
      <DialogContent>
        <DialogContentText id="text">Its readings are deleted too.</DialogContentText>
      </DialogContent>
      <DialogActions>
        <button type="button">Cancel</button>
      </DialogActions>
    </Dialog>,
    mode,
  )

describe('dialog theme', () => {
  describe.each(colorModes)('in %s mode', (mode) => {
    it('draws the paper as a card: surface, no overlay image, border, radius and shadow', () => {
      renderDialog(false, mode)

      const css = cssFor(screen.getByRole('dialog'))
      expect(css).toContain('background-color:var(--mui-palette-background-paper);')
      expect(css).toContain('background-image:none;')
      expect(css).toContain('border:1px solid var(--mui-palette-divider);')
      expect(css).toMatch(/border-radius:var\(--mui-shape-radius-card[,)]/)
      expect(css).toMatch(/box-shadow:var\(--mui-glow-haloOff[,)]/)
    })

    it('draws the full-screen paper without border, radius and shadow', () => {
      renderDialog(true, mode)

      const css = cssFor(screen.getByRole('dialog'))
      expect(css).toContain('background-color:var(--mui-palette-background-paper);')
      expect(css).toContain('background-image:none;')
      expect(css).toContain('border:none;')
      expect(css).toContain('border-radius:0;')
      expect(css).toContain('box-shadow:none;')
    })

    it('has no accessibility violations for an open dialog', async () => {
      renderDialog(false, mode)

      expect((await axe(screen.getByRole('dialog'))).violations).toEqual([])
    })

    it('has no accessibility violations for an open full-screen dialog', async () => {
      renderDialog(true, mode)

      expect((await axe(screen.getByRole('dialog'))).violations).toEqual([])
    })
  })

  it('takes the shadow off under forced colours', () => {
    expect(at(rootStyle('MuiDialog', 'paper'), forcedColors)).toEqual({ boxShadow: 'none' })
  })

  it('emits the forced-colours shadow reset', () => {
    renderDialog(false, 'light')

    expect(cssFor(screen.getByRole('dialog'), '(forced-colors: active)')).toContain(
      'box-shadow:none;',
    )
  })

  it('removes the border, the radius and the shadow only for the full-screen variant', () => {
    expect(variantStyle(rootStyle('MuiDialog', 'paper'), { fullScreen: true })).toEqual({
      border: 'none',
      borderRadius: 0,
      boxShadow: 'none',
    })
  })

  it('gives the 20px card radius to the paper', () => {
    expect(rootStyle('MuiDialog', 'paper').borderRadius).toBe('var(--mui-shape-radius-card, 20px)')
  })
})
