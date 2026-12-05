import type { ThemeOptions } from '@mui/material/styles'

// A dialog is a card on a backdrop: the card's surface, border, radius and shadow, with no elevation
// overlay (the flat grey MUI draws in dark mode). The full-screen variant, used under 600px, fills
// the screen, so it has no border, radius or shadow.
export const dialogTheme: ThemeOptions['components'] = {
  MuiDialog: {
    styleOverrides: {
      paper: ({ theme }) => ({
        backgroundColor: theme.vars.palette.background.paper,
        backgroundImage: 'none',
        border: `1px solid ${theme.vars.palette.divider}`,
        borderRadius: theme.vars.shape.radius.card,
        boxShadow: theme.vars.glow.haloOff,
        variants: [
          {
            props: { fullScreen: true },
            style: { border: 'none', borderRadius: 0, boxShadow: 'none' },
          },
        ],
        '@media (forced-colors: active)': {
          boxShadow: 'none',
        },
      }),
    },
  },
}
