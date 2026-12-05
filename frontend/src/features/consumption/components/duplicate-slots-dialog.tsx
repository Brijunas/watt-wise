import FormControl from '@mui/material/FormControl'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormLabel from '@mui/material/FormLabel'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { EsoAnswers, EsoQuestion } from '../parser/types'
import { formatVilniusSampleTime } from '../utils/format-vilnius-time'
import ImportDialog from './import-dialog'

type Answer = NonNullable<EsoAnswers['duplicateSlots']>

export interface DuplicateSlotsDialogProps {
  question: EsoQuestion
  circleRef: RefObject<HTMLElement | null>
  onContinue: (answer: Answer) => void
  onCancel: () => void
}

// The question about slots the file gives twice with different values: the later row (the
// default) or the earlier one.
const DuplicateSlotsDialog = ({
  question,
  circleRef,
  onContinue,
  onCancel,
}: DuplicateSlotsDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const legendId = useId()
  const [answer, setAnswer] = useState<Answer>('later')
  const kwh = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 3 })
  return (
    <ImportDialog
      title={t('import.duplicate.title')}
      confirmLabel={t('import.duplicate.continue')}
      cancelLabel={t('import.duplicate.cancel')}
      circleRef={circleRef}
      onConfirm={() => {
        onContinue(answer)
      }}
      onCancel={onCancel}
    >
      <Stack spacing={2}>
        <Typography>{t('import.duplicate.body', { count: question.count })}</Typography>
        {/* The choice comes before the examples, so it is in view however many there are. */}
        <FormControl>
          <FormLabel id={legendId}>{t('import.duplicate.legend')}</FormLabel>
          <RadioGroup
            aria-labelledby={legendId}
            value={answer}
            onChange={(_event, value) => {
              setAnswer(value === 'earlier' ? 'earlier' : 'later')
            }}
          >
            <FormControlLabel
              value="later"
              control={<Radio />}
              label={t('import.duplicate.later')}
            />
            <FormControlLabel
              value="earlier"
              control={<Radio />}
              label={t('import.duplicate.earlier')}
            />
          </RadioGroup>
        </FormControl>
        <div>
          <Typography variant="h3" component="h3">
            {t('import.duplicate.samples')}
          </Typography>
          <List dense disablePadding>
            {question.samples.map((sample) => (
              <ListItem key={`${sample.energyType}${sample.startUtc}`} disableGutters>
                {t('import.duplicate.sample', {
                  type: sample.energyType,
                  time: formatVilniusSampleTime(sample.startUtc, i18n.resolvedLanguage),
                  earlier: kwh.format(sample.earlier.kwh),
                  earlierQuality: t(`import.quality.${sample.earlier.quality}`),
                  later: kwh.format(sample.later.kwh),
                  laterQuality: t(`import.quality.${sample.later.quality}`),
                })}
              </ListItem>
            ))}
          </List>
        </div>
      </Stack>
    </ImportDialog>
  )
}

export default DuplicateSlotsDialog
