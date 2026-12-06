import { formControlLabelClasses } from '@mui/material/FormControlLabel'
import { buttonBaseClasses } from '@mui/material/ButtonBase'
import { radioClasses } from '@mui/material/Radio'
import { radioGroupClasses } from '@mui/material/RadioGroup'
import type { ThemeOptions } from '@mui/material/styles'

const hoverQuery = '@media (hover: hover) and (pointer: fine)'

// The segmented choice: a `RadioGroup row` as a group of pills. The variant sits on MuiFormGroup
// because MUI's RadioGroup is not a styled component (it renders FormGroup and reads only
// `defaultProps` of MuiRadioGroup), and `&.MuiRadioGroup-root` leaves a checkbox FormGroup row
// alone. Each pill is a FormControlLabel; the radio is stretched over it and made transparent, so
// the input stays focusable and clickable. The checked pill is filled; a vertical RadioGroup stays
// a plain radio list.
export const formGroupTheme: ThemeOptions['components'] = {
  MuiFormGroup: {
    styleOverrides: {
      root: ({ theme }) => ({
        variants: [
          {
            props: { row: true },
            style: {
              [`&.${radioGroupClasses.root}`]: {
                // The track takes the width it is given, up to 32rem, and the pills split it equally
                // (`flex: 1 1 0`). A content-sized track would split the sum of the labels' widths
                // instead, so a long label wrapped with room to spare. The pills shrink first, their
                // labels wrapping inside them: a pill's least width is its `min-width: auto`, the
                // longest word of its label, so the pills go onto their own full-width rows only when
                // a single word can't fit (320px at 200% text). It expects a stretched (full-width)
                // FormControl parent: in a shrink-to-fit parent `width: 100%` falls back to the content
                // width and the equal split wraps long labels again.
                display: 'flex',
                width: '100%',
                maxWidth: '32rem',
                flexWrap: 'wrap',
                gap: theme.spacing(0.5),
                padding: theme.spacing(0.5),
                backgroundColor: theme.vars.palette.surface2,
                // Concentric with the pills (their radius plus the track's padding): a full round
                // for one row, and a rounded track with no oval or sticking-out corner for two.
                borderRadius: `calc(${theme.spacing(5.5)} / 2 + ${theme.spacing(0.5)})`,
                [`& .${formControlLabelClasses.root}`]: {
                  position: 'relative',
                  flex: '1 1 0',
                  justifyContent: 'center',
                  minHeight: theme.spacing(5.5),
                  margin: 0,
                  padding: theme.spacing(0, 2),
                  borderRadius: `calc(${theme.spacing(5.5)} / 2)`,
                  color: theme.vars.palette.text.secondary,
                  // A wrapped label is centred like a one-line one (the label inherits `start`).
                  [`& .${formControlLabelClasses.label}`]: { fontWeight: 700, textAlign: 'center' },
                  [`& .${radioClasses.root}`]: {
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    padding: 0,
                    opacity: 0,
                  },
                  [hoverQuery]: {
                    [`&:hover:not(:has(.${radioClasses.checked}))`]: {
                      backgroundColor: `rgba(${theme.vars.palette.primary.mainChannel} / 0.12)`,
                    },
                  },
                  [`&:has(.${radioClasses.checked})`]: {
                    backgroundColor: theme.vars.palette.primary.main,
                    color: theme.vars.palette.primary.contrastText,
                  },
                  [`&:has(.${radioClasses.root}.${buttonBaseClasses.focusVisible})`]: {
                    outline: `2px solid ${theme.vars.palette.primary.main}`,
                    outlineOffset: 3,
                  },
                },
                '@media (forced-colors: active)': {
                  border: '1px solid ButtonBorder',
                  [`& .${formControlLabelClasses.root}:has(.${radioClasses.checked})`]: {
                    forcedColorAdjust: 'none',
                    backgroundColor: 'Highlight',
                    color: 'HighlightText',
                  },
                },
              },
            },
          },
        ],
      }),
    },
  },
}
