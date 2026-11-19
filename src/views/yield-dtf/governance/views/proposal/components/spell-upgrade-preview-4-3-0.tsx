import { cn } from '@/lib/utils'
import { Trans, useLingui } from '@lingui/react/macro'
import { useAtomValue } from 'jotai'
import { useResetAtom } from 'jotai/utils'
import { parseDuration } from 'utils'
import { spell4_3_0TradingDelayAtom, spell4_3_0UpgradeAtom } from '../atoms'
import { spell4_3_0TradingDelayErrorAtom } from '../utils/spell-4-3-0'
import { ListChangePreview } from './ItemPreview'
import PreviewBox from './PreviewBox'

interface Props {
  className?: string
}

const SpellUpgradePreview4_3_0 = ({ className }: Props) => {
  const { t } = useLingui()
  const spell = useAtomValue(spell4_3_0UpgradeAtom)
  const tradingDelay = useAtomValue(spell4_3_0TradingDelayAtom)
  const tradingDelayError = useAtomValue(spell4_3_0TradingDelayErrorAtom)
  const resetSpell = useResetAtom(spell4_3_0UpgradeAtom)
  const resetTradingDelay = useResetAtom(spell4_3_0TradingDelayAtom)

  if (spell === 'none') return null

  const handleRevert = () => {
    resetSpell()
    resetTradingDelay()
  }

  return (
    <PreviewBox
      count={1}
      title={t`Casting 4.3.0 upgrade spell`}
      className={cn('border border-border rounded-xl p-6', className)}
    >
      <ListChangePreview
        onRevert={handleRevert}
        isNew={true}
        value={t`Spell`}
        className="mt-4"
      />
      {!tradingDelayError && (
        <div className="mt-4 ml-[26px]">
          <span className="text-legend text-xs block">
            <Trans>New trading delay</Trans>
          </span>
          <span>
            {`${tradingDelay.trim()}s (${parseDuration(Number(tradingDelay))})`}
          </span>
        </div>
      )}
    </PreviewBox>
  )
}

export default SpellUpgradePreview4_3_0
